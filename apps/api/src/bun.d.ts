/**
 * Minimal ambient declarations for the Bun runtime.
 *
 * The `bun` module and the `Bun` global are provided by the Bun runtime
 * (no npm package to install); these declarations let `tsc --noEmit` check
 * the API without the unpublished `bun-types` package.
 */
declare module "bun:test" {
	export function describe(name: string, fn: () => void): void;
	export function test(name: string, fn: () => void | Promise<void>): void;
	export interface Matchers {
		toBe(expected: unknown): void;
		toEqual(expected: unknown): void;
		toMatch(matcher: string | RegExp): void;
		toMatchObject(expected: unknown): void;
		toContain(item: unknown): void;
		toHaveLength(length: number): void;
		toBeGreaterThanOrEqual(min: number): void;
		toBeNull(): void;
		rejects: {
			toThrow(message?: string | RegExp): Promise<void>;
		};
		not: {
			toBe(expected: unknown): void;
			toBeNull(): void;
			toContain(item: unknown): void;
			toThrow(message?: string | RegExp): void;
		};
	}
	export function expect(actual: unknown): Matchers;
}

declare module "node:fs" {
	export function readFileSync(path: string, encoding: "utf8"): string;
	export function readFileSync(path: string): Uint8Array;
}

declare module "node:path" {
	export function resolve(...parts: string[]): string;
}

declare namespace NodeJS {
	interface ProcessEnv {
		[key: string]: string | undefined;
	}
}

declare const process: {
	env: NodeJS.ProcessEnv;
	exit(code?: number): never;
};

declare const Buffer: {
	from(data: Uint8Array | string | ArrayBuffer, encoding?: string): {
		toString(encoding?: string): string;
		readonly length: number;
	};
};

interface ImportMeta {
	readonly main: boolean;
	readonly dir: string;
}
declare module "bun" {
	interface SQL {
		// Template-tag query: sql`SELECT ... ${value}`.
		<T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]>;
		unsafe<T = Record<string, unknown>>(query: string, params?: unknown[]): Promise<T[]>;
		close(): Promise<void>;
	}
	class SQL {
		constructor(connectionString?: string);
	}
	export { SQL };
}

declare const Bun: {
	serve(options: {
		port?: number;
		fetch(req: Request): Response | Promise<Response>;
	}): { port: number; stop(): void };
	CryptoHasher: new (algorithm: string) => {
		update(data: string | Uint8Array): void;
		digest(encoding: "hex"): string;
	};
};
