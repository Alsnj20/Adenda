import type { SQL } from "bun";
import { createPgPool } from "../db";
import type { AuthProvider } from "../http/auth-middleware";
import { loadEnv, type ApiEnv } from "../lib/env";
import { FakeRpcPort, StellarRpcPort, type RpcPort } from "../ports/rpc";

export interface Container {
	sql: SQL;
	rpc: RpcPort;
	env: ApiEnv;
	auth?: AuthProvider;
}

export function createContainer(overrides?: Partial<Container>): Container {
	const env = overrides?.env ?? loadEnv();
	return {
		env,
		sql: overrides?.sql ?? createPgPool(env.DATABASE_URL),
		rpc: overrides?.rpc ?? new StellarRpcPort(env.STELLAR_RPC_URL),
		...(overrides?.auth ? { auth: overrides.auth } : {}),
	};
}

export function createTestContainer(sql: SQL, auth?: AuthProvider): Container {
	return {
		sql,
		rpc: new FakeRpcPort(),
		env: loadEnv(),
		...(auth ? { auth } : {}),
	};
}
