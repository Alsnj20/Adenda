/**
 * Minimal ambient declarations for the Bun runtime.
 *
 * The `bun` module and the `Bun` global are provided by the Bun runtime
 * (no npm package to install); these declarations let `tsc --noEmit` check
 * the API without the unpublished `bun-types` package.
 */
declare module "bun:test" {
	export function describe(name: string, fn: () => void): void
	export function beforeAll(fn: () => void | Promise<void>): void
	export function afterAll(fn: () => void | Promise<void>): void
	export function beforeEach(fn: () => void | Promise<void>): void
	export function afterEach(fn: () => void | Promise<void>): void
	export function spyOn<T extends object, K extends keyof T>(
		object: T,
		method: K,
	): {
		mockResolvedValue(
			value: T[K] extends (...args: never[]) => infer R ? Awaited<R> : never,
		): Disposable
	}
	interface TestFn {
		(name: string, fn: () => void | Promise<void>, timeout?: number): void
		skipIf(
			condition: boolean,
		): (name: string, fn: () => void | Promise<void>, timeout?: number) => void
	}
	export const test: TestFn
	export interface Matchers {
		toBe(expected: unknown): void
		toEqual(expected: unknown): void
		toMatch(matcher: string | RegExp): void
		toMatchObject(expected: unknown): void
		toContain(item: unknown): void
		toHaveLength(length: number): void
		toBeGreaterThan(min: number): void
		toBeGreaterThanOrEqual(min: number): void
		toBeLessThan(max: number): void
		toBeDefined(): void
		toBeUndefined(): void
		toBeTruthy(): void
		toBeFalsy(): void
		toBeNull(): void
		rejects: {
			toThrow(message?: string | RegExp): Promise<void>
		}
		not: {
			toBe(expected: unknown): void
			toBeNull(): void
			toBeDefined(): void
			toContain(item: unknown): void
			toThrow(message?: string | RegExp): void
		}
	}
	export function expect(actual: unknown): Matchers
}

declare module "node:crypto" {
	export interface Hash {
		update(data: string | Uint8Array): Hash
		digest(): ByteBuffer
		digest(encoding: "hex" | "base64" | "base64url"): string
	}
	export function createHash(algorithm: string): Hash
	export function randomBytes(size: number): ByteBuffer
	export function randomUUID(): string
}

declare module "node:fs" {
	export function readFileSync(path: string, encoding: "utf8"): string
	export function readFileSync(path: string): Uint8Array
}

declare module "node:fs/promises" {
	export function readdir(path: string): Promise<string[]>
	export function readFile(path: string, encoding: "utf8"): Promise<string>
	export function readFile(path: string): Promise<ByteBuffer>
}

declare module "node:path" {
	export function resolve(...parts: string[]): string
}

declare namespace NodeJS {
	interface ProcessEnv {
		[key: string]: string | undefined
	}
}

declare const process: {
	env: NodeJS.ProcessEnv
	exit(code?: number): never
}

type ByteBuffer = Uint8Array<ArrayBuffer> & {
	toString(encoding?: string): string
}

declare const Buffer: {
	from(data: Uint8Array | string | ArrayBuffer, encoding?: string): ByteBuffer
	alloc(size: number, fill?: number | string): ByteBuffer
}

interface ImportMeta {
	readonly main: boolean
	readonly dir: string
}

declare module "bun" {
	interface SQL {
		// Template-tag query: sql`SELECT ... ${value}`.
		<T = Record<string, unknown>[]>(
			strings: TemplateStringsArray,
			...values: unknown[]
		): Promise<T extends unknown[] ? T : T[]>
		unsafe<T = Record<string, unknown>>(
			query: string,
			params?: unknown[],
		): SQLQuery<T>
		begin<T>(callback: (transaction: SQL) => Promise<T>): Promise<T>
		close(): Promise<void>
	}
	interface SQLQuery<T> extends Promise<T[]> {
		simple(): Promise<T[]>
	}
	class SQL {
		constructor(connectionString?: string)
	}

	export { SQL }
}

declare const Bun: {
	file(path: string): { text(): Promise<string> }
	sleep(ms: number): Promise<void>
	serve(options: {
		hostname?: string
		port?: number
		fetch(req: Request): Response | Promise<Response>
	}): { port: number; url: URL; stop(closeActiveConnections?: boolean): void }
	CryptoHasher: new (
		algorithm: string,
	) => {
		update(data: string | Uint8Array): void
		digest(encoding: "hex"): string
	}
}
