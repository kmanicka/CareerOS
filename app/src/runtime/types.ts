export type Tier = 'quick' | 'default' | 'complex'
export type AiErrorCode = 'unavailable' | 'declined' | 'rate-limited' | 'too-long' | 'failed' | 'cancelled'

export class AiError extends Error {
  constructor(
    public code: AiErrorCode,
    message?: string
  ) {
    super(message ?? code)
    this.name = 'AiError'
  }
}

export interface Runtime {
  kind: 'artifact' | 'local'
  ai: {
    available(): Promise<boolean>
    maxPromptBytes(): Promise<number>
    json(task: string, prompt: string, opts?: { tier?: Tier; signal?: AbortSignal }): Promise<unknown>
  }
  store: {
    get<T>(col: string, id: string): Promise<T | null>
    put<T>(col: string, id: string, doc: T): Promise<void>
    remove(col: string, id: string): Promise<void>
    list<T>(col: string): Promise<T[]>
  }
  browser: {
    available(): Promise<boolean>
    /** The page's visible text (`get_page_text`). */
    readPage(url: string): Promise<{ url: string; text: string }>
    /** The page's accessibility tree as text (`read_page`), for short fields such as titles and dates. */
    readTree(url: string): Promise<string>
  }
  files: { save(filename: string, data: Blob | string): Promise<boolean> }
  install: { state(): Promise<'available' | 'installed' | 'unavailable'>; request(): Promise<void> }
  openExternal(url: string): void
}
