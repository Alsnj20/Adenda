import { Address, nativeToScVal, xdr } from "../../app-lib/sdk.ts";

export const STROOPS_PER_USDC = 10_000_000n;

export function usdcToStroops(usdc: number | string): bigint {
  const n = typeof usdc === "string" ? Number(usdc) : usdc;
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error("Monto USDC invalido");
  }
  return BigInt(Math.round(n * 10_000_000));
}

export function formatUsdc(stroops: bigint): string {
  const neg = stroops < 0n;
  const abs = neg ? -stroops : stroops;
  const whole = abs / STROOPS_PER_USDC;
  const frac = (abs % STROOPS_PER_USDC).toString().padStart(7, "0").slice(0, 2);
  return `${neg ? "-" : ""}${whole.toString()}.${frac}`;
}

export function u64Val(n: number | bigint): xdr.ScVal {
  return nativeToScVal(BigInt(n), { type: "u64" });
}

export function i128Val(n: bigint): xdr.ScVal {
  return nativeToScVal(n, { type: "i128" });
}

export function addrVal(addr: string): xdr.ScVal {
  return new Address(addr).toScVal();
}

export function optAddrVal(addr: string | null): xdr.ScVal {
  return addr ? new Address(addr).toScVal() : xdr.ScVal.scvVoid();
}

export function voidVal(): xdr.ScVal {
  return xdr.ScVal.scvVoid();
}

export function boolVal(v: boolean): xdr.ScVal {
  return xdr.ScVal.scvBool(v);
}

export function enumVal(variant: string): xdr.ScVal {
  return xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(variant)]);
}

export function u64VecVal(ids: number[]): xdr.ScVal {
  return xdr.ScVal.scvVec(ids.map((id) => u64Val(id)));
}

export function scVecVal(items: xdr.ScVal[]): xdr.ScVal {
  return xdr.ScVal.scvVec(items);
}

export function hexToBytes32Val(hex: string): xdr.ScVal {
  const clean = hex.trim().replace(/^0x/i, "");
  if (clean.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(clean)) {
    throw new Error("Receipt debe ser hex de 64 caracteres (32 bytes)");
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return xdr.ScVal.scvBytes(bytes);
}

export function allocationsVal(items: Array<[number, bigint]>): xdr.ScVal {
  return xdr.ScVal.scvVec(
    items.map(([id, amt]) => xdr.ScVal.scvVec([u64Val(id), i128Val(amt)])),
  );
}

export function nodeChangeVal(params: {
  target: number | null;
  payee?: string | null;
  amount?: bigint | null;
  deadline?: number | null;
  dependencies?: number[] | null;
}): xdr.ScVal {
  return xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("amount"),
      val: params.amount != null ? i128Val(params.amount) : voidVal(),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("deadline"),
      val: params.deadline != null ? u64Val(params.deadline) : voidVal(),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("dependencies"),
      val: params.dependencies != null ? u64VecVal(params.dependencies) : voidVal(),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("meta_hash"),
      val: voidVal(),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("payee"),
      val: optAddrVal(params.payee ?? null),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("target"),
      val: params.target != null ? u64Val(params.target) : voidVal(),
    }),
  ]);
}
