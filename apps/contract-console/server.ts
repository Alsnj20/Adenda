import {
  BASE_FEE,
  Contract,
  Keypair,
  TransactionBuilder,
  Address,
  nativeToScVal,
  rpc,
} from "../app-lib/sdk.ts";

const CONTRACT_ID = "CDU7RPZO5WVZXGZV7IMXVYWJDRGJCCOWGZCZ24DF5DAHNJAVGGB53C5W";
const USDC_CONTRACT_ID = "CCVLCJ5EGACGETHTLR6QXXGQMJIRYDWHDYIY6WOHOBQE23EBR2KWHSPQ";
const USDC_ISSUER = "GAELV7ZYJKLVU65F3CID7QLRGTNCMLEPBSDE2MO3DMAPF6JTYM6KGATI";
const RPC_URL = "https://soroban-testnet.stellar.org";
const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
const PORT = Number(process.env.PORT || 4000);

async function resolveBellOperatorSecret(): Promise<string> {
  try {
    const proc = Bun.spawn(["stellar", "keys", "show", "pm"], {
      stdout: "pipe",
      stderr: "pipe",
    });
    const out = (await new Response(proc.stdout).text()).trim();
    const code = await proc.exited;
    if (code === 0 && out.startsWith("S")) {
      return out;
    }
  } catch {
  }
  return process.env.BELL_OPERATOR_SECRET || "";
}

async function buildBundle(): Promise<string> {
  const result = await Bun.build({
    entrypoints: [new URL("./src/main.ts", import.meta.url).pathname],
    target: "browser",
    format: "esm",
  });
  if (!result.success) {
    const msg = result.logs.map((l) => l.message).join("\n");
    throw new Error(msg || "Bundle failed");
  }
  return await result.outputs[0].text();
}

async function mintUsdcOnTestnet(to: string, amountUsdc: number): Promise<string> {
  const secret = await resolveBellOperatorSecret();
  if (!secret) {
    throw new Error("Bell operator secret not available");
  }
  const issuer = Keypair.fromSecret(secret);
  const server = new rpc.Server(RPC_URL);
  const account = await server.getAccount(issuer.publicKey());
  const contract = new Contract(USDC_CONTRACT_ID);
  const stroops = BigInt(Math.round(amountUsdc * 10_000_000));
  const rawTx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      contract.call(
        "mint",
        new Address(to).toScVal(),
        nativeToScVal(stroops, { type: "i128" }),
      ),
    )
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(rawTx);
  prepared.sign(issuer);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error("Mint transaction rejected");
  }
  for (let i = 0; i < 30; i++) {
    const res = await server.getTransaction(sent.hash);
    if (res.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return sent.hash;
    }
    if (res.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error("Mint transaction failed on ledger");
    }
    await Bun.sleep(1000);
  }
  return sent.hash;
}

const htmlPath = new URL("./index.html", import.meta.url).pathname;

Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method === "GET" && url.pathname === "/") {
      return new Response(Bun.file(htmlPath), {
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
    if (req.method === "GET" && url.pathname === "/app.js") {
      try {
        const js = await buildBundle();
        return new Response(js, {
          headers: { "content-type": "application/javascript; charset=utf-8" },
        });
      } catch (err) {
        return new Response(String(err), { status: 500 });
      }
    }
    if (req.method === "GET" && url.pathname === "/config.json") {
      const secret = await resolveBellOperatorSecret();
      const publicKey = secret ? Keypair.fromSecret(secret).publicKey() : USDC_ISSUER;
      return Response.json({
        contractId: CONTRACT_ID,
        usdcContractId: USDC_CONTRACT_ID,
        usdcIssuer: USDC_ISSUER,
        rpcUrl: RPC_URL,
        networkPassphrase: NETWORK_PASSPHRASE,
        bellOperator: { publicKey, secret },
      });
    }
    if (req.method === "POST" && url.pathname === "/api/mint-usdc") {
      try {
        const body = (await req.json()) as { to?: string; amountUsdc?: number };
        if (!body.to || !body.amountUsdc || body.amountUsdc <= 0) {
          return Response.json({ error: "Invalid to or amountUsdc" }, { status: 400 });
        }
        const txHash = await mintUsdcOnTestnet(body.to, body.amountUsdc);
        return Response.json({ ok: true, txHash });
      } catch (err) {
        return Response.json({ error: String(err) }, { status: 500 });
      }
    }
    return new Response("Not Found", { status: 404 });
  },
});

console.log(`Adenda Contract Console listening on http://localhost:${PORT}`);
