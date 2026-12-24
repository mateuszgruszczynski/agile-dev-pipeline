// Mod half of agile-dev's Bash permission auto-approval.
//
// permission-gate.sh (wired via the "hooks" key in hooks.json, next to this
// file) still runs first, still works for Manual-mode-style prompting, and
// is still the only protection on a pre-mods Claude Code version. But its
// "allow" decision is not documented to skip auto mode's background
// classifier review — only an explicit permission rule or a mod's
// `tool.check` handler is (code.claude.com/docs/en/permissions.md#extend-permissions-with-hooks).
// `tool.check` fires one step later in the chain, after permission rules and
// settings hooks have already decided, and an explicit allow returned here
// DOES skip the classifier. This file re-decides the same guards.json policy
// at that point. See:
// https://code.claude.com/docs/en/plugins/mods/events.md#approve-or-refuse-a-tool-call-before-the-user-is-asked
//
// Design rule — read this before changing anything below: this file must
// never loosen an inherited "deny". It only (a) independently re-applies
// guards.json's deny patterns as a second, redundant safety net, and
// (b) upgrades an inherited "ask" to "allow" for commands the bash policy
// below can vouch for. It never touches an inherited "allow" or "deny"
// otherwise.
//
// Auto-approval is a convenience layer, not a sandbox: an approved tool runs
// with the user's own permissions.
//
// Requires Claude Code v2.1.287+ (mods). On an older version this module
// simply never loads — permission-gate.sh alone still applies, same as
// before this file existed.
//
// Scope note: there is no Write/Edit equivalent of this file. Auto mode
// already auto-approves file edits inside the working directory at an
// earlier step than the classifier (see "Read-only actions and file edits
// in your working directory are auto-approved" in permission-modes.md's
// decision order), so write-guard.sh's allow side needs no mod. Its deny
// side (blocking credential-looking files) is already enforced by the
// settings-hook deny-first precedence, independent of classifier review.
// Porting it here would duplicate logic that already works.

// BEGIN bash-policy — a line-for-line port of hooks/bash_policy.py. Pure
// functions only (no `$`): hooks/tests/run_tests.py lifts this block out and
// checks it against the same cases as the Python. Change the two together.
const KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'fi', 'do', 'done', 'while', 'until', '!', '{', '}'])
const SHELLS = new Set(['bash', 'sh', 'zsh'])
const LOOP_HEADERS = new Set(['for', 'select'])
const DEVICE_PATHS = ['/dev/null', '/dev/stdout', '/dev/stderr', '/dev/tty', '/dev/fd']
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/
const REDIRECTION = /^(\d*|&)(>>|>\||>|<)(.*)$/

function matchingParen(text, i) {
  let depth = 1
  let sq = false
  let dq = false
  const n = text.length
  while (i < n) {
    const c = text[i]
    if (sq) {
      if (c === "'") sq = false
    } else if (dq) {
      if (c === '\\') i++
      else if (c === '"') dq = false
    } else if (c === '\\') i++
    else if (c === "'") sq = true
    else if (c === '"') dq = true
    else if (c === '(') depth++
    else if (c === ')') {
      depth--
      if (depth === 0) return i
    }
    i++
  }
  return -1
}

function matchingBacktick(text, i) {
  const n = text.length
  while (i < n) {
    if (text[i] === '\\') {
      i += 2
      continue
    }
    if (text[i] === '`') return i
    i++
  }
  return -1
}

function splitCommands(text) {
  const segs = []
  let cur = []
  let heredocs = []
  let sq = false
  let dq = false
  let i = 0
  const n = text.length
  const flush = () => {
    const s = cur.join('').trim()
    if (s) segs.push(s)
    cur = []
  }
  const last = () => (cur.length ? cur[cur.length - 1].slice(-1) : '')
  while (i < n) {
    const c = text[i]
    if (sq) {
      cur.push(c)
      if (c === "'") sq = false
      i++
      continue
    }
    if (c === '\\' && i + 1 < n) {
      if (text[i + 1] === '\n') {
        i += 2
        continue
      }
      cur.push(text.slice(i, i + 2))
      i += 2
      continue
    }
    if (c === '$' && text.startsWith('$((', i)) {
      const j = matchingParen(text, i + 2)
      if (j < 0) return null
      cur.push('0')
      i = j + 1
      continue
    }
    if ((c === '$' && i + 1 < n && text[i + 1] === '(') ||
        (!dq && (c === '<' || c === '>') && i + 1 < n && text[i + 1] === '(')) {
      const j = matchingParen(text, i + 2)
      if (j < 0) return null
      const inner = splitCommands(text.slice(i + 2, j))
      if (inner === null) return null
      segs.push(...inner)
      cur.push('__SUB__')
      i = j + 1
      continue
    }
    if (c === '`') {
      const j = matchingBacktick(text, i + 1)
      if (j < 0) return null
      const inner = splitCommands(text.slice(i + 1, j))
      if (inner === null) return null
      segs.push(...inner)
      cur.push('__SUB__')
      i = j + 1
      continue
    }
    if (dq) {
      cur.push(c)
      if (c === '"') dq = false
      i++
      continue
    }
    if (c === "'") {
      sq = true
      cur.push(c)
      i++
      continue
    }
    if (c === '"') {
      dq = true
      cur.push(c)
      i++
      continue
    }
    if (c === '#' && (!cur.length || last() === ' ' || last() === '\t')) {
      const j = text.indexOf('\n', i)
      i = j < 0 ? n : j
      continue
    }
    if (text.startsWith('<<<', i)) { // here-string: data, not a heredoc
      cur.push('<<<')
      i += 3
      continue
    }
    if (text.startsWith('<<', i)) {
      let k = i + 2
      let strip = false
      if (k < n && text[k] === '-') {
        strip = true
        k++
      }
      while (k < n && (text[k] === ' ' || text[k] === '\t')) k++
      const m = /^(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/.exec(text.slice(k))
      if (m) {
        heredocs.push([m[2], strip])
        cur.push(' <<HEREDOC ')
        i = k + m[0].length
        continue
      }
      cur.push('<<')
      i += 2
      continue
    }
    if (c === '\n') {
      flush()
      i++
      for (const [delim, strip] of heredocs) {
        while (i < n) {
          const j = text.indexOf('\n', i)
          const line = j < 0 ? text.slice(i) : text.slice(i, j)
          i = j < 0 ? n : j + 1
          if ((strip ? line.replace(/^\t+/, '') : line) === delim) break
        }
      }
      heredocs = []
      continue
    }
    if (c === ';') {
      flush()
      i++
      continue
    }
    if (c === '|') {
      flush()
      i += (text.startsWith('||', i) || text.startsWith('|&', i)) ? 2 : 1
      continue
    }
    if (c === '&') {
      if (text.startsWith('&&', i)) {
        flush()
        i += 2
        continue
      }
      const prev = last()
      if (prev === '<' || prev === '>' || text.startsWith('&>', i)) {
        cur.push(c)
        i++
        continue
      }
      flush()
      i++
      continue
    }
    cur.push(c)
    i++
  }
  if (sq || dq) return null
  flush()
  return segs
}

function tokenize(seg) {
  const toks = []
  let cur = null
  let sq = false
  let dq = false
  let i = 0
  const n = seg.length
  while (i < n) {
    const c = seg[i]
    if (sq) {
      if (c === "'") sq = false
      else cur += c
      i++
      continue
    }
    if (dq) {
      if (c === '"') {
        dq = false
        i++
        continue
      }
      if (c === '\\' && i + 1 < n && '"\\$`'.includes(seg[i + 1])) {
        cur += seg[i + 1]
        i += 2
        continue
      }
      cur += c
      i++
      continue
    }
    if (c === ' ' || c === '\t' || c === '\n') {
      if (cur !== null) {
        toks.push(cur)
        cur = null
      }
      i++
      continue
    }
    if (cur === null) cur = ''
    if (c === "'") sq = true
    else if (c === '"') dq = true
    else if (c === '\\' && i + 1 < n) {
      cur += seg[i + 1]
      i++
    } else cur += c
    i++
  }
  if (cur !== null) toks.push(cur)
  return toks
}

function pullRedirections(toks) {
  const args = []
  const writes = []
  const reads = []
  let i = 0
  while (i < toks.length) {
    const t = toks[i]
    if (t.startsWith('<<')) {
      i += (t === '<<' || t === '<<-' || t === '<<<') ? 2 : 1
      continue
    }
    const m = REDIRECTION.exec(t)
    if (m) {
      let target = m[3]
      if (target === '') {
        target = i + 1 < toks.length ? toks[i + 1] : ''
        i++
      }
      i++
      if (target.startsWith('&') || target === '-') continue
      if (m[2] === '<') reads.push(target)
      else writes.push(target)
      continue
    }
    args.push(t)
    i++
  }
  return [args, writes, reads]
}

function normalizePath(p) {
  const parts = []
  for (const s of p.split('/')) {
    if (s === '' || s === '.') continue
    if (s === '..') {
      if (parts.length) parts.pop()
      continue
    }
    parts.push(s)
  }
  return '/' + parts.join('/')
}

function expandPath(p, ctx) {
  if (p.startsWith('~')) {
    if (p !== '~' && !p.startsWith('~/')) return null
    if (!ctx.home) return null
    p = ctx.home + p.slice(1)
  }
  for (const [name, val] of Object.entries(ctx.vars)) {
    const pattern = '\\$\\{' + name + '\\}|\\$' + name + '(?![A-Za-z0-9_])'
    if (new RegExp(pattern).test(p)) {
      if (val === null) return null
      p = p.replace(new RegExp(pattern, 'g'), () => val)
    }
  }
  for (const [name, val] of [['${HOME}', ctx.home], ['$HOME', ctx.home], ['${PWD}', ctx.cwd], ['$PWD', ctx.cwd]]) {
    if (p.includes(name)) {
      if (!val) return null
      p = p.split(name).join(val)
    }
  }
  if (p.includes('$') || p.includes('`') || p.includes('__SUB__')) return null
  return p
}

function resolvePath(p, ctx, cutGlob = false) {
  let q = expandPath(p, ctx)
  if (q === null) return null
  if (cutGlob) {
    for (let k = 0; k < q.length; k++) {
      if (q[k] === '*' || q[k] === '?' || q[k] === '[') {
        q = q.slice(0, k)
        break
      }
    }
  }
  if (!q.startsWith('/')) {
    if (!ctx.cwd) return null
    q = ctx.cwd + '/' + q
  }
  return normalizePath(q)
}

function under(q, roots) {
  for (const root of roots) {
    const r = normalizePath(root)
    if (q === r || q.startsWith(r.replace(/\/+$/, '') + '/')) return true
  }
  return false
}

function insidePath(p, ctx) {
  if (p === '' || p === '-' || p === '{}') return true
  const q = resolvePath(p, ctx, true)
  return q !== null && under(q, ctx.roots)
}

function insideProject(p, ctx) {
  const q = resolvePath(p, ctx)
  return q !== null && under(q, [ctx.root])
}

function runnableScript(p, ctx) {
  const q = resolvePath(p, ctx)
  if (q === null) return false
  return under(q, [ctx.root]) || ctx.scriptRoots.some((r) => q.startsWith(normalizePath(r)))
}

function remember(assigns, ctx) {
  for (const a of assigns) {
    const eq = a.indexOf('=')
    ctx.vars[a.slice(0, eq)] = expandPath(a.slice(eq + 1), ctx)
  }
}

function shellScript(args) {
  let k = 0
  while (k < args.length) {
    const t = args[k]
    if (!t.startsWith('--') && t.startsWith('-') && t.slice(1).includes('c')) return null
    if (t === '-o' || t === '+o' || t === '-O' || t === '+O') {
      k += 2
      continue
    }
    if (t.startsWith('-') || t.startsWith('+')) {
      k++
      continue
    }
    return t
  }
  return null
}

function isSecret(tok, ctx, patterns) {
  let t = tok
  if (t.includes('=@')) t = t.split('=@').slice(1).join('=@')
  else if (t.startsWith('@')) t = t.slice(1)
  const q = expandPath(t, ctx)
  if (q !== null) t = q
  return patterns.some((re) => re.test(t))
}

function positionals(args) {
  const out = []
  let optsDone = false
  for (const t of args) {
    if (!optsDone && t === '--') {
      optsDone = true
      continue
    }
    if (!optsDone && t.startsWith('-') && t !== '-') continue
    out.push(t)
  }
  return out
}

function sedInPlace(args) {
  return args.some((t) => t === '--in-place' || t.startsWith('--in-place=') ||
    (!t.startsWith('--') && /^-[A-Za-z]*i/.test(t)))
}

function sedFiles(args) {
  const valueOpts = new Set(['-e', '-f', '--expression', '--file', '-l'])
  const hasScriptOpt = args.some((t) => t === '-e' || t === '-f' || t === '--expression' || t === '--file' ||
    t.startsWith('--expression=') || t.startsWith('--file='))
  const pos = []
  let k = 0
  while (k < args.length) {
    const t = args[k]
    if (valueOpts.has(t)) {
      k += 2
      continue
    }
    if (t.startsWith('-') || t === '') {
      k++
      continue
    }
    pos.push(t)
    k++
  }
  return hasScriptOpt ? pos : pos.slice(1)
}

function networkOk(base, args, ctx) {
  for (let k = 0; k < args.length; k++) {
    const t = args[k]
    const nxt = k + 1 < args.length ? args[k + 1] : ''
    if (base === 'curl') {
      if (t === '-T' || t === '--upload-file' || t.startsWith('--upload-file=')) return false
      if (!t.startsWith('--') && /^-[A-Za-z]*T/.test(t)) return false
      if (['-d', '--data', '--data-binary', '--data-ascii', '--json'].includes(t) && nxt.startsWith('@')) return false
      if (t === '--data-urlencode' && nxt.includes('@')) return false
      if ((t === '-F' || t === '--form') && (nxt.includes('=@') || nxt.includes('=<'))) return false
      for (const o of ['--data=', '--data-binary=', '--data-ascii=', '--json=']) {
        if (t.startsWith(o + '@')) return false
      }
      if (t.startsWith('--data-urlencode=') && t.includes('@')) return false
      if (t.startsWith('-d@')) return false
      if (((t.startsWith('-F') && t.length > 2) || t.startsWith('--form=')) && (t.includes('=@') || t.includes('=<'))) return false
      if ((t === '-o' || t === '--output') && !insidePath(nxt, ctx)) return false
      if (t.startsWith('--output=') && !insidePath(t.slice('--output='.length), ctx)) return false
      if (!t.startsWith('--') && /^-o.+/.test(t) && !insidePath(t.slice(2), ctx)) return false
    } else {
      if (t === '--post-file' || t === '--body-file' || t.startsWith('--post-file=') || t.startsWith('--body-file=')) return false
      if (['-O', '--output-document', '-P', '--directory-prefix'].includes(t) && !insidePath(nxt, ctx)) return false
      for (const o of ['--output-document=', '--directory-prefix=']) {
        if (t.startsWith(o) && !insidePath(t.slice(o.length), ctx)) return false
      }
    }
  }
  return true
}

function dockerOk(args, ctx) {
  for (let k = 0; k < args.length; k++) {
    const t = args[k]
    const nxt = k + 1 < args.length ? args[k + 1] : ''
    if (t === '--privileged' || t.startsWith('--privileged=')) return false
    if (['--pid', '--ipc', '--uts', '--userns'].includes(t) && nxt === 'host') return false
    if (/^--(pid|ipc|uts|userns)=host$/.test(t)) return false
    if (t === '--cap-add' || t === '--device' || t.startsWith('--cap-add=') || t.startsWith('--device=')) return false
    let vol = null
    if (t === '-v' || t === '--volume') vol = nxt
    else if (t.startsWith('--volume=')) vol = t.slice('--volume='.length)
    else if (t.startsWith('-v') && t.length > 2 && !t.startsWith('--')) vol = t.slice(2)
    if (vol !== null) {
      const host = vol.split(':')[0]
      if (/^[/~.$]/.test(host) && !insidePath(host, ctx)) return false
    }
    const mnt = t === '--mount' ? nxt : (t.startsWith('--mount=') ? t.slice('--mount='.length) : null)
    if (mnt !== null) {
      for (const part of mnt.split(',')) {
        const eq = part.indexOf('=')
        const key = eq < 0 ? part : part.slice(0, eq)
        const val = eq < 0 ? '' : part.slice(eq + 1)
        if ((key === 'source' || key === 'src') && /^[/~.$]/.test(val) && !insidePath(val, ctx)) return false
      }
    }
  }
  return true
}

function archiveOk(base, args, ctx) {
  for (let k = 0; k < args.length; k++) {
    const t = args[k]
    const nxt = k + 1 < args.length ? args[k + 1] : ''
    if (base === 'tar') {
      if (['-C', '--directory', '-f', '--file'].includes(t) && !insidePath(nxt, ctx)) return false
      for (const o of ['--directory=', '--file=']) {
        if (t.startsWith(o) && !insidePath(t.slice(o.length), ctx)) return false
      }
      if (!t.startsWith('--') && /^-[A-Za-z]+f$/.test(t) && !insidePath(nxt, ctx)) return false
    } else if (t === '-d' && !insidePath(nxt, ctx)) return false
  }
  return true
}

function checkSegment(toksIn, ctx, g, fromXargs = false) {
  let i = 0
  const assigns = []
  while (i < toksIn.length && (KEYWORDS.has(toksIn[i]) || ASSIGNMENT.test(toksIn[i]))) {
    if (ASSIGNMENT.test(toksIn[i])) {
      if (g.envNever.has(toksIn[i].split('=')[0])) return false
      assigns.push(toksIn[i])
    }
    i++
  }
  const toks = toksIn.slice(i)
  if (!toks.length) {
    remember(assigns, ctx)
    return true
  }
  const tool = toks[0]
  const base = tool.split('/').pop()
  if (LOOP_HEADERS.has(tool)) return true
  if (tool === 'export') {
    const names = toks.slice(1).filter((t) => !t.startsWith('-'))
    if (names.some((t) => g.envNever.has(t.split('=')[0]))) return false
    remember(names.filter((t) => ASSIGNMENT.test(t)), ctx)
    return true
  }
  if (tool === 'cd' || tool === 'pushd') {
    const found = toks.slice(1).find((t) => !t.startsWith('-') || t === '-')
    const target = found === undefined ? '~' : found
    if (target === '-') {
      ctx.cwd = null
      return true
    }
    const q = resolvePath(target, ctx)
    if (q === null || !under(q, ctx.roots)) return false
    ctx.cwd = q
    return true
  }
  if (tool === 'popd') {
    ctx.cwd = null
    return true
  }
  // Scripts inside the project, or in Claude's own temp folder, run with the
  // same trust as `npm run` or inline `python3 -` code.
  let script = null
  if (SHELLS.has(base)) {
    script = shellScript(toks.slice(1))
    if (script === null || !runnableScript(script, ctx)) return false
  } else if (tool.includes('/') && runnableScript(tool, ctx)) {
    script = tool
  }
  if (script === null && !g.allow.has(tool) && !g.allow.has(base)) return false
  const [args, writes, reads] = pullRedirections(toks.slice(1))
  for (const w of writes) if (!insidePath(w, ctx)) return false
  for (const t of [...args, ...reads, ...writes]) if (isSecret(t, ctx, g.secretPaths)) return false
  if (script !== null) return true

  if (Object.prototype.hasOwnProperty.call(g.wrappers, base)) {
    const spec = g.wrappers[base]
    const refuse = spec.refuse_options || []
    let j = 0
    while (j < args.length) {
      const t = args[j]
      if (refuse.includes(t) || refuse.some((o) => o.startsWith('--') && t.startsWith(o + '='))) return false
      if (base === 'env' && ASSIGNMENT.test(t)) {
        if (g.envNever.has(t.split('=')[0])) return false
        j++
        continue
      }
      if (t.startsWith('-') && t !== '-') {
        j += (spec.value_options || []).includes(t) ? 2 : 1
        continue
      }
      break
    }
    j += spec.skip_positional || 0
    const rest = args.slice(j)
    if (!rest.length) return true
    return checkSegment(rest, ctx, g, fromXargs || base === 'xargs')
  }

  if (fromXargs && (Object.prototype.hasOwnProperty.call(g.pathTools, base) || (base === 'sed' && sedInPlace(args)))) return false

  if (base === 'git') {
    let j = 0
    while (j < args.length) {
      const t = args[j]
      if (t === '-c' || t.startsWith('--config-env')) return false
      if (t === '-C' || t === '--git-dir' || t === '--work-tree') {
        if (j + 1 >= args.length || !insidePath(args[j + 1], ctx)) return false
        j += 2
        continue
      }
      if (t.startsWith('--git-dir=') || t.startsWith('--work-tree=')) {
        if (!insidePath(t.slice(t.indexOf('=') + 1), ctx)) return false
        j++
        continue
      }
      if (t === '--namespace') {
        j += 2
        continue
      }
      if (t.startsWith('-')) {
        j++
        continue
      }
      break
    }
    const sub = j < args.length ? args[j] : ''
    const rest = args.slice(j + 1)
    if (sub === 'push' || sub === 'filter-branch') return false
    if ((sub === 'submodule' && rest.includes('foreach')) || (sub === 'bisect' && rest.includes('run'))) return false
    return true
  }

  if (base === 'find') {
    const roots = []
    let k = 0
    while (k < args.length && !(args[k].startsWith('-') || ['(', '!', ')'].includes(args[k]))) {
      roots.push(args[k])
      k++
    }
    if (args.some((t) => ['-delete', '-exec', '-execdir', '-ok', '-okdir', '-fprint', '-fprintf', '-fls'].includes(t))) {
      for (const r of (roots.length ? roots : ['.'])) if (!insidePath(r, ctx)) return false
    }
    k = 0
    while (k < args.length) {
      if (['-exec', '-execdir', '-ok', '-okdir'].includes(args[k])) {
        const sub = []
        k++
        while (k < args.length && args[k] !== ';' && args[k] !== '+') {
          sub.push(args[k])
          k++
        }
        if (!sub.length || !checkSegment(sub, ctx, g, fromXargs)) return false
      }
      k++
    }
    return true
  }

  if (base === 'curl' || base === 'wget') return networkOk(base, args, ctx)
  if (base === 'docker' || base === 'docker-compose') return dockerOk(args, ctx)
  if (base === 'tar' || base === 'unzip') return archiveOk(base, args, ctx)
  if (base === 'sed') {
    if (sedInPlace(args)) return sedFiles(args).every((f) => insidePath(f, ctx))
    return true
  }

  if (Object.prototype.hasOwnProperty.call(g.pathTools, base)) {
    const mode = g.pathTools[base]
    for (let k = 0; k < args.length; k++) {
      const t = args[k]
      if ((t === '-t' || t === '--target-directory') && !insidePath(k + 1 < args.length ? args[k + 1] : '', ctx)) return false
      if (t.startsWith('--target-directory=') && !insidePath(t.slice(t.indexOf('=') + 1), ctx)) return false
    }
    let pos = positionals(args)
    if (mode === 'skip_first') pos = pos.slice(1)
    else if (mode === 'last') pos = pos.slice(-1)
    return pos.every((p) => insidePath(p, ctx))
  }
  return true
}

function preparePolicy(cfg) {
  const compiled = []
  for (const p of cfg.bash_secret_paths || []) {
    try {
      compiled.push(new RegExp(p))
    } catch {
      // an invalid pattern is skipped, not fatal to the rest
    }
  }
  return {
    allow: new Set(cfg.bash_allow_tools || []),
    wrappers: cfg.bash_wrappers || {},
    pathTools: cfg.bash_path_tools || {},
    secretPaths: compiled,
    envNever: new Set(cfg.bash_env_never || []),
    tempRoots: cfg.bash_temp_roots || [],
    scriptRoots: cfg.bash_script_roots || [],
  }
}

function makeContext(root, cwd, home, tmpdir, tempRoots, scriptRoots = []) {
  const roots = [root, ...tempRoots, ...DEVICE_PATHS]
  if (tmpdir) roots.push(tmpdir)
  return { root, cwd: cwd || root, home: home || '', roots, vars: {}, scriptRoots }
}

// True when every command on the line may be auto-approved (deny patterns are checked separately).
function bashPolicy(cmd, ctx, g) {
  const segs = splitCommands(cmd)
  if (!segs || !segs.length) return false
  for (const seg of segs) {
    const toks = tokenize(seg)
    if (toks.length && !checkSegment(toks, ctx, g)) return false
  }
  return true
}
// END bash-policy

let guardsCache = null

async function loadGuards($) {
  if (guardsCache) return guardsCache
  let deny = []
  let policy = null
  try {
    const raw = await $.fs.read($.plugin.root + '/hooks/guards.json')
    const cfg = JSON.parse(raw)
    deny = (cfg.bash_deny || [])
      .map((pattern) => {
        try {
          return new RegExp(pattern)
        } catch {
          return null // an invalid pattern is skipped, not fatal to the rest
        }
      })
      .filter(Boolean)
    policy = preparePolicy(cfg)
  } catch {
    // guards.json missing or unreadable — fail safe: no extra allow, no
    // extra deny. The settings hook's own decision still applies unchanged.
  }
  guardsCache = { deny, policy }
  return guardsCache
}

export function register(on) {
  on('tool.check', { tool: 'Bash' }, async ($, e, next) => {
    const cmd = (e.input && e.input.command) || ''
    const guards = await loadGuards($)

    // Independent deny re-check, regardless of what next(e) will decide.
    // Redundant with permission-gate.sh by design — never remove this.
    for (const pattern of guards.deny) {
      if (pattern.test(cmd)) {
        return {
          decision: 'deny',
          reason:
            'Blocked by agile-dev guard (mod, pattern: ' + pattern.source + '). ' +
            'If this is legitimate (e.g. cleaning up a path the session itself created), ' +
            'approve it yourself with: !' + cmd,
        }
      }
    }

    const decided = await next(e)
    // Only an inherited "ask" is ours to upgrade. An inherited "allow" or
    // "deny" is left exactly as it came.
    if (decided !== 'ask' || !guards.policy || !cmd.trim()) return decided

    let ctx
    try {
      // Relative paths resolve against the session's directory. The shell's
      // own cwd can only sit at or below it, which makes the check stricter,
      // never looser, than the real resolution.
      const root = await $.session.root()
      const cwd = await $.session.cwd()
      const home = await $.env.get('HOME')
      const tmpdir = await $.env.get('TMPDIR')
      ctx = makeContext(root, cwd, home, tmpdir, guards.policy.tempRoots, guards.policy.scriptRoots)
    } catch {
      return decided // can't tell where paths point — leave it to the prompt
    }
    if (bashPolicy(cmd, ctx, guards.policy)) {
      return { decision: 'allow', reason: 'Recognised dev tool — auto-approved by agile-dev (mod)' }
    }
    return decided
  })
}
