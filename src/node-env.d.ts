declare module 'node:fs' {
  export interface FSWatcher {
    close(): void
    on(event: string, listener: (...args: unknown[]) => void): this
  }
  export function existsSync(path: string): boolean
  export function readFileSync(path: string, encoding: 'utf8' | 'utf-8'): string
  export function readFileSync(path: string): Uint8Array
  export function watch(
    filename: string,
    options: { recursive?: boolean } | ((eventType: string, filename: string | null) => void),
    listener?: (eventType: string, filename: string | null) => void
  ): FSWatcher
}

declare module 'node:fs/promises' {
  export interface Stats {
    isDirectory(): boolean
    isFile(): boolean
    isSymbolicLink(): boolean
    size: number
    mtimeMs: number
  }
  export interface Dirent {
    name: string
    isDirectory(): boolean
    isFile(): boolean
    isSymbolicLink(): boolean
  }
  export function readFile(path: string, encoding: 'utf8' | 'utf-8'): Promise<string>
  export function readFile(path: string): Promise<Buffer>
  export function writeFile(
    path: string,
    data: string | Uint8Array,
    options?: { encoding?: string; mode?: number; flag?: string }
  ): Promise<void>
  export function mkdir(
    path: string,
    options?: { recursive?: boolean }
  ): Promise<string | undefined>
  export function readdir(path: string, options: { withFileTypes: true }): Promise<Dirent[]>
  export function readdir(path: string): Promise<string[]>
  export function stat(path: string): Promise<Stats>
  export function lstat(path: string): Promise<Stats>
  export function rm(
    path: string,
    options?: { recursive?: boolean; force?: boolean }
  ): Promise<void>
  export function access(path: string): Promise<void>
}

declare module 'node:path' {
  export const sep: string
  export const posix: {
    dirname(path: string): string
    basename(path: string, suffix?: string): string
    join(...paths: string[]): string
  }
  export function resolve(...paths: string[]): string
  export function join(...paths: string[]): string
  export function dirname(path: string): string
  export function basename(path: string, suffix?: string): string
  export function extname(path: string): string
  export function relative(from: string, to: string): string
  export function isAbsolute(path: string): boolean
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string
  export function pathToFileURL(path: string): URL
}

declare module 'node:module' {
  export interface NodeRequire {
    (id: string): unknown
    resolve(id: string): string
  }
  export function createRequire(filename: string | URL): NodeRequire
}

declare module 'node:os' {
  export function homedir(): string
  export function tmpdir(): string
}

declare module 'node:zlib' {
  export function gzipSync(data: Uint8Array): Buffer
  export function gunzipSync(data: Uint8Array, options?: { maxOutputLength?: number }): Buffer
}

declare module 'node:crypto' {
  export interface Hash {
    update(data: string | Uint8Array): this
    digest(encoding: 'hex' | 'base64'): string
  }
  export function createHash(algorithm: string): Hash
  export function randomUUID(): string
}

declare interface Buffer extends Uint8Array {
  toString(encoding?: 'utf8' | 'utf-8' | 'base64' | 'hex' | 'ascii'): string
  write(string: string, offset?: number, length?: number, encoding?: string): number
  subarray(begin?: number, end?: number): Buffer
  equals(other: Uint8Array): boolean
}

declare var Buffer: {
  from(value: string, encoding?: 'utf8' | 'utf-8' | 'base64' | 'hex' | 'ascii'): Buffer
  from(value: ArrayBuffer | Uint8Array | readonly number[]): Buffer
  alloc(size: number, fill?: number): Buffer
  concat(list: readonly Uint8Array[], totalLength?: number): Buffer
  byteLength(string: string, encoding?: 'utf8' | 'utf-8'): number
  isBuffer(obj: unknown): obj is Buffer
}

declare var process: {
  env: Record<string, string | undefined>
  argv: string[]
  cwd(): string
  exit(code?: number): never
  stdout: { write(chunk: string): boolean }
  stderr: { write(chunk: string): boolean }
  on(event: string, listener: (...args: unknown[]) => void): void
  off(event: string, listener: (...args: unknown[]) => void): void
}
