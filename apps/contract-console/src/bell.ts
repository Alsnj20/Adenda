import { StrKey } from "../../app-lib/sdk.ts";

export function encodeMuxId(projectId: number, amendmentId: number): bigint {
  const pid = BigInt(projectId) & 0xffffffffn;
  const aid = BigInt(amendmentId) & 0xffffffffn;
  return (pid << 32n) | aid;
}

export function deriveMuxedW(
  contractId: string,
  projectId: number,
  amendmentId: number,
): string {
  const rawContract = StrKey.decodeContract(contractId);
  const muxId = encodeMuxId(projectId, amendmentId);
  const payload = new Uint8Array(40);
  payload.set(rawContract, 0);
  new DataView(payload.buffer).setBigUint64(32, muxId, false);
  return StrKey.encodeMuxedContract(payload);
}
