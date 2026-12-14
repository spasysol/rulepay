// RulePay price agent: CoinGecko -> PostPrice attestation on Onyx.
// Dry-run by default. --live signs offline with gnokey and broadcasts via
// curl (scripts/broadcast.sh), which also works behind proxies that break
// gnokey's own HTTP client.
// Price source: CoinGecko public API, keyless unless COINGECKO_API_KEY is set.
// All configuration comes from environment variables; see README.md.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REALM =
  process.env.RULEPAY_REALM ||
  "gno.land/r/g1xxcmcydwrthfxhhxpgrk85pmk3u7m0wa2vf0v3/rulepay/v2";
const RPC = process.env.ONYX_RPC || "https://rpc.onyx.testnets.gno.land";
const ATTESTER =
  process.env.ATTESTER_ADDRESS ||
  "g1xxcmcydwrthfxhhxpgrk85pmk3u7m0wa2vf0v3";
const GNOCKEY_BIN = process.env.GNOCKEY_BIN || "gnokey";
const GNOCKEY_HOME = process.env.GNOCKEY_HOME || ".gnokey";
const GNOCKEY_KEY_NAME = process.env.GNOCKEY_KEY_NAME || "rulepay-deployer";
const TX_DIR = process.env.TX_DIR || "txs";

const SYMBOLS = { SOL: "solana", BTC: "bitcoin", ETH: "ethereum" };
const symbol = (process.argv[2] || "SOL").toUpperCase();
const live = process.argv.includes("--live");
const mock = process.argv.includes("--mock");

let priceUsd;
const observed = Math.floor(Date.now() / 1000);
if (mock) {
  priceUsd = 142.37;
} else {
  const id = SYMBOLS[symbol];
  if (!id) {
    console.error(`No CoinGecko id mapped for ${symbol}; use SOL/BTC/ETH or --mock`);
    process.exit(2);
  }
  const headers = process.env.COINGECKO_API_KEY
    ? { "x-cg-pro-api-key": process.env.COINGECKO_API_KEY }
    : {};
  const r = await fetch(
    `https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`,
    { headers },
  );
  if (!r.ok) {
    console.error(`CoinGecko HTTP ${r.status}`);
    process.exit(1);
  }
  const j = await r.json();
  priceUsd = j[id]?.usd;
  if (!priceUsd) {
    console.error("No price in response");
    process.exit(1);
  }
}
const priceMicroUSD = Math.round(priceUsd * 1_000_000);
console.log(
  JSON.stringify(
    {
      realm: REALM,
      func: "PostPrice",
      args: [symbol, priceMicroUSD, observed],
      priceUsd,
      dryRun: !live,
    },
    null,
    2,
  ),
);
if (!live) process.exit(0);

// --- live: compose -> sign offline -> amino-encode -> broadcast via curl ---
const sh = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", ...opts });
const acct = JSON.parse(
  sh("curl", ["-s", `${RPC}/abci_query?path=%22auth/accounts/${ATTESTER}%22`]),
);
const seq = JSON.parse(
  Buffer.from(acct.result.response.ResponseBase.Data, "base64").toString(),
).BaseAccount.sequence;

const unsigned = sh(GNOCKEY_BIN, [
  "maketx", "call",
  "-home", GNOCKEY_HOME,
  "-broadcast=false",
  "-chainid", "onyx-1",
  "-pkgpath", REALM,
  "-func", "PostPrice",
  "-args", symbol,
  "-args", String(priceMicroUSD),
  "-args", String(observed),
  "-gas-fee", "100000ugnot",
  "-gas-wanted", "5000000",
  "-memo", `RulePay agent PostPrice ${symbol}`,
  GNOCKEY_KEY_NAME,
]);
mkdirSync(join(ROOT, TX_DIR), { recursive: true });
const label = `postprice-${symbol.toLowerCase()}-${observed}`;
writeFileSync(join(ROOT, TX_DIR, `${label}-unsigned.json`), unsigned);
console.log(
  sh("bash", [
    join(ROOT, "scripts/broadcast.sh"),
    join(TX_DIR, `${label}-unsigned.json`),
    String(seq),
    label,
  ]),
);
