// The owner's eval (#55): runs each Claude task on fictional fixtures against the real Claude API, puts every answer
// through the app's checks, and compares the result with the saved baseline for the model.
// Usage: npm run eval -- [--model claude-opus-5-5] [--runs 1] [--update-baseline]   (see docs/specs/eval.md)
// Needs ANTHROPIC_API_KEY. Without it, nothing is loaded or sent. Results stay in app/eval/results/ on this machine.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)

// The build flags the app's modules read. The chat eval turns chat on through its own option, never this flag.
const FLAGS = { __CHAT__: false, __RELEASE__: false, __APP_VERSION__: 'eval' }
Object.assign(globalThis, FLAGS)

// The TypeScript harness (app/src/test/eval) is loaded through Vite, so it reads the app's own modules as the app does.
async function loadCli() {
  const { runnerImport } = await import('vite')
  const { module } = await runnerImport(join(APP, 'src/test/eval/cli.ts'), {
    root: APP,
    configFile: false,
    logLevel: 'error',
    // The chat store imports screens that import stylesheets; the eval draws nothing, so they load as empty modules.
    plugins: [
      {
        name: 'eval-no-css',
        enforce: 'pre',
        resolveId: (id) => (/\.css(\?|$)/.test(id) ? '\0eval-empty.css.js' : null),
        load: (id) => (id === '\0eval-empty.css.js' ? 'export default ""' : null)
      }
    ],
    define: Object.fromEntries(Object.entries(FLAGS).map(([k, v]) => [k, JSON.stringify(v)]))
  })
  return module
}

const wantsHelp = argv.includes('--help') || argv.includes('-h')
const key = process.env.ANTHROPIC_API_KEY?.trim()
if (!key && !wantsHelp) {
  const { NO_KEY, USAGE } = await loadCli()
  process.stderr.write(`${NO_KEY}${USAGE}\n`)
  process.exit(2)
}

const cli = await loadCli()
let opts
try {
  opts = cli.parseArgs(argv)
} catch (e) {
  process.stderr.write(`${e.message}\n\n${cli.USAGE}\n`)
  process.exit(2)
}
if (opts.help) {
  console.log(cli.USAGE)
  process.exit(0)
}

const { default: Anthropic } = await import('@anthropic-ai/sdk')
const client = new Anthropic({ apiKey: key })

/** One prompt as one user message, as the app's runtime sends it; the text of the answer comes back. */
async function ask(prompt) {
  const res = await client.messages.create({
    model: opts.model,
    max_tokens: 16000,
    messages: [{ role: 'user', content: prompt }]
  })
  // No fallback model: the eval measures this model, so a decline is a result, not something to route around.
  if (res.stop_reason === 'refusal') throw new Error('declined by the model')
  return res.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
}

/** A chat part as the Messages API takes it. */
const partOf = (p) =>
  p.type === 'text'
    ? { type: 'text', text: p.text }
    : p.type === 'tool_call'
      ? { type: 'tool_use', id: p.id, name: p.name, input: p.input }
      : { type: 'tool_result', tool_use_id: p.id, content: p.content, ...(p.isError ? { is_error: true } : {}) }

/**
 * One chat request, answered as the app's runtime.ai.chat answers it (#346): the standing instructions as a leading
 * user turn (the platform has no system role), the tools, and the text streamed piece by piece.
 */
async function chat(req) {
  const messages = req.messages.map((m) => ({
    role: m.role,
    content: typeof m.content === 'string' ? m.content : m.content.map(partOf)
  }))
  if (req.system) {
    const first = messages[0]
    const lead = { type: 'text', text: req.system }
    if (first?.role === 'user')
      first.content = [
        lead,
        ...(typeof first.content === 'string' ? [{ type: 'text', text: first.content }] : first.content)
      ]
    else messages.unshift({ role: 'user', content: [lead] })
  }
  const stream = client.messages.stream({
    model: opts.model,
    max_tokens: 4000,
    messages,
    ...(req.tools?.length
      ? { tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) }
      : {})
  })
  stream.on('text', (delta) => req.onText?.(delta))
  const res = await stream.finalMessage()
  if (res.stop_reason === 'refusal') throw new Error('declined by the model')
  return {
    text: res.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join(''),
    toolCalls: res.content
      .filter((b) => b.type === 'tool_use')
      .map((b) => ({ id: b.id, name: b.name, input: b.input })),
    stop: res.stop_reason === 'tool_use' ? 'tool' : res.stop_reason === 'max_tokens' ? 'truncated' : 'end',
    // The cost per turn (#518): the tokens this call used, as the API reports them.
    usage: { input: res.usage?.input_tokens ?? 0, output: res.usage?.output_tokens ?? 0 }
  }
}

const dirOf = (kind, model) => join(APP, 'eval', kind, model)
const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const json = (v) => `${JSON.stringify(v, null, 2)}\n`

const io = {
  readBaseline(model) {
    const file = join(dirOf('baseline', model), 'baseline.json')
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  },
  writeResults(model, run, report) {
    write(join(dirOf('results', model), 'results.json'), json(run))
    write(join(dirOf('results', model), 'report.txt'), `${report}\n`)
  },
  writeBaseline(model, run) {
    write(join(dirOf('baseline', model), 'baseline.json'), json(run))
  },
  log: (text) => console.log(text)
}

console.log(`Running the eval on ${opts.model}. Only fictional fixtures are sent.\n`)
const { code } = await cli.evalMain(opts, ask, io, chat)
console.log(`\nResults: ${join('app', 'eval', 'results', opts.model)}/`)
process.exit(code)
