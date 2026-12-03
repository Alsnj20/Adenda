import type { SQL } from "bun";
import { createPgPool } from "../db";
import { loadEnv, type ApiEnv } from "../lib/env";
import { FakeRpcPort, StellarRpcPort, type RpcPort } from "../ports/rpc";

export interface Container {
	sql: SQL;
	rpc: RpcPort;
	env: ApiEnv;
}

export function createContainer(overrides?: Partial<Container>): Container {
	const env = overrides?.env ?? loadEnv();
	return {
		env,
		sql: overrides?.sql ?? createPgPool(env.DATABASE_URL),
		rpc: overrides?.rpc ?? new StellarRpcPort(env.STELLAR_RPC_URL),
	};
}

export function createTestContainer(sql: SQL): Container {
	return {
		sql,
		rpc: new FakeRpcPort(),
		env: loadEnv(),
	};
}
