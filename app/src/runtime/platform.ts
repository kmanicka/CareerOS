// The parts of the Claude artifact runtime that artifact.ts uses, one interface per capability it asks for with
// claude.use(...). The platform contract is before 1.0, so these describe only what the adapter relies on, at the
// version pinned in contract.json. The contract tests in artifact.test.ts type their fakes against them.

/** A content block in a sample or MCP answer. Only text blocks are read. */
export interface ContentBlock {
  type: string
  text?: string
}

/** `sample`: Claude calls. */
export interface SampleCap {
  /** `tools` is present only where this view can run page tools. */
  limits(): Promise<{ maxPromptBytes: number; tools?: { maxCount: number } }>
  json(prompt: string, opts: { modelTier: string; signal?: AbortSignal; cache: false }): Promise<unknown>
}

/** One turn of a `sample(...)` conversation: plain text only, starting and ending on `user`. */
export interface SampleTurn {
  role: 'user' | 'assistant'
  content: string
}

/** A page function offered to Claude. `execute` runs in the page; what it returns or throws goes back to Claude. */
export interface SampleTool {
  name: string
  description: string
  inputSchema?: Record<string, unknown>
  execute(input: Record<string, unknown>, context: { signal: AbortSignal }): unknown
}

/**
 * `sample` itself is callable: `sample(input, opts)` streams through `onText` and runs `tools`. It rejects with
 * `{ code, message, text? }`, where `text` is what had streamed. A runtime whose `sample` is not a function cannot
 * chat.
 */
export interface SampleCall {
  (
    input: string | SampleTurn[],
    opts: {
      modelTier: string
      signal?: AbortSignal
      cache: false
      onText?: (u: { text: string; delta: string }) => void
      tools?: SampleTool[]
    }
  ): Promise<{ text: string; truncated: boolean }>
}

export type ChatSample = SampleCap & SampleCall

interface DocSnapshot {
  exists?: boolean
  data(): unknown
}

export interface DocRef {
  get(): Promise<DocSnapshot>
  set(data: unknown): Promise<unknown>
  delete(): Promise<unknown>
}

interface Query {
  get(): Promise<{ docs: DocSnapshot[] }>
}

export interface CollectionRef extends Query {
  doc(id: string): DocRef
  /** Not every runtime has it; without it the list reads the whole collection. */
  limit?(n: number): Query
}

/** `db`: the artifact's store. */
export interface DbCap {
  collection(path: string): CollectionRef
}

/** `user`: who is viewing. `id()` may give nothing, and then the store cannot be used. */
interface UserCap {
  id(): Promise<string | null | undefined> | string | null | undefined
}

/**
 * `desktop`: installing the page as its own window, and, only in that window, its permissions and notifications
 * (`"notifications"` in the page's manifest, #540).
 */
interface DesktopCap {
  install?: {
    state(): Promise<string>
    request(): Promise<unknown>
  }
  permissions?: {
    state(name: 'notifications'): Promise<string>
    request(names: 'notifications'[]): Promise<Record<string, string>>
  }
  notification?: { show(options: { body: string }): Promise<void> }
}

/** `downloads`: handing the viewer a file to save. */
interface DownloadsCap {
  save(file: { filename: string; data: Blob | string }): Promise<unknown>
}

/** `mcp`: tools on a host MCP server (here `host:claude_browser`). */
export interface McpCap {
  /** Optional; when present it is the probe for whether the server answers. */
  listTools?(server: string): Promise<unknown>
  callTool(server: string, tool: string, args: Record<string, unknown>, opts: { cache: false }): Promise<unknown>
}

export interface Capabilities {
  sample: SampleCap
  db: DbCap
  user: UserCap
  desktop: DesktopCap
  downloads: DownloadsCap
  mcp: McpCap
}

export type CapabilityName = keyof Capabilities

/** `window.claude` as far as the adapter needs it. */
export interface Claude {
  use(name: string): Promise<unknown>
}
