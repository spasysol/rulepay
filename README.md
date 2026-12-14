# RulePay

**Conditional payments executed by the realm, not by the agent.**

Lock GNOT in a Gno realm together with a price rule — *"pay this address
2 GNOT when SOL is at or above $50"*, or a DCA drip — *"pay 1 GNOT every
60 seconds while SOL stays at or below $100"*. An off-chain agent attests
prices (CoinGecko) by posting them on-chain; the realm itself verifies
the rule and moves the funds. The agent cannot redirect money, change
amounts, or trigger a rule whose condition the attested price does not
meet. Anyone can call `Execute` once a condition holds (keeperless), and
the owner can cancel anytime to reclaim the unspent remainder.

Built for the Gnome Tavern hackathon (Gno.land).

## Live deployment (Onyx testnet)

- Realm: `gno.land/r/g1xxcmcydwrthfxhhxpgrk85pmk3u7m0wa2vf0v3/rulepay/v2`
- Public dashboard (no wallet needed):
  https://onyx.testnets.gno.land/r/g1xxcmcydwrthfxhhxpgrk85pmk3u7m0wa2vf0v3/rulepay/v2
- Deploy tx: `7E5F10CC3907F01F9BD26C3E945FDBCB2223C74D766092F28D3CEC51A6FDC7F8`
  (height 1848741, chain `onyx-1`)

Proof that it actually paid out — a one-shot rule and two DCA drips,
4 GNOT total to the demo recipient, every transaction hash listed — is in
[PROOF.md](PROOF.md).

## How it works

| Function | Who | What |
|---|---|---|
| `CreateRule(recipient, symbol, direction, thresholdMicroUSD, amountPerExec, intervalSec, expiresUnix)` | owner (attach ugnot) | Locks ugnot under a rule. `intervalSec = 0` is a one-shot payout; `> 0` is a DCA drip. `direction = -1` fires at/below the threshold, `+1` at/above. |
| `PostPrice(symbol, priceMicroUSD, observedUnix)` | registered agent only | Attests a price. Observations must be strictly newer than the last one for the symbol (anti-replay) and are rejected if stale or from the future. |
| `Execute(id)` | anyone | Pays one instalment if a fresh (≤ 15 min) attested price meets the condition and, for DCA, the interval has elapsed. |
| `CancelRule(id)` | owner | Refunds the unspent remainder. |
| `SetAgent(addr)` | realm admin | Rotates the price attester. |
| `Render("")` | public | Dashboard: attested prices, rules, recent executions. |

Prices are integer micro-USD (1 USD = 1,000,000). Amounts are ugnot
(1 GNOT = 1,000,000 ugnot).

## Security notes

- Payment intake follows the canonical Gno pattern: direct user call only
  (`cur.Previous().IsUserCall()`) plus `unsafe.OriginSend()` verification,
  so an intermediate realm cannot fake a deposit with a phantom envelope.
- State is updated before coins are sent (effects before interaction).
- Symbols are validated to `A-Z 0-9 -` (2–12 chars), so the public
  `Render` dashboard cannot be injected with markdown through a symbol.
- No external package dependencies: only Gno standard libraries.
- The admin/attester address is a literal in the realm, not captured from
  the caller in `init()`: on Onyx, `MsgAddPackage` stores a package inert
  and initialization runs inside the package approver's transaction, so a
  caller-captured admin would bind to the approval daemon. (Our first
  deploy, `.../rulepay/v1`, hit exactly this and was superseded before
  use — see PROOF.md.)

## Trust model — stated plainly

The price oracle is a single attester address set by the realm admin. A
dishonest attester could post a false price and trigger a rule early, but
cannot redirect funds, change amounts, or touch rules whose condition the
false price does not meet. Multi-attester median pricing is the roadmap
item that removes this trust assumption. The agent never holds user
funds; locked GNOT sits in the realm under the owner's rule.

## Run the tests

Requires the Gno toolchain (`gno` from https://github.com/gnolang/gno):

```bash
cd realm
gno test -v .
```

5 tests: one-shot execute when the price crosses, DCA drip + cancel
refund, price-attestation guards (agent-only, anti-replay, stale/future),
create-rule guards, and the Render dashboard.

## Run the price agent

```bash
node agent/post-price.mjs SOL          # dry-run: prints the attestation payload
node agent/post-price.mjs SOL --live   # attest on-chain (signs + broadcasts)
```

The agent fetches the price from the CoinGecko public API (keyless by
default) and posts `PostPrice` to the realm. Dry-run needs nothing but
Node 18+. `--live` additionally needs your own `gnokey` key for the
attester address and the `txencode` helper from the Gno toolchain; it
signs offline and broadcasts via the Onyx RPC with `curl`
(`scripts/broadcast.sh`), which also works behind proxies that break
gnokey's own HTTP client.

Environment variables (all optional, no secrets in this repo — see
`.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `COINGECKO_API_KEY` | *(unset = keyless)* | CoinGecko Pro key; sent as `x-cg-pro-api-key`. |
| `RULEPAY_REALM` | `gno.land/r/g1xx.../rulepay/v2` | Realm path to attest to. |
| `ONYX_RPC` | `https://rpc.onyx.testnets.gno.land` | Onyx RPC endpoint. |
| `ATTESTER_ADDRESS` | deployer address above | Address whose sequence is queried. |
| `GNOCKEY_BIN` | `gnokey` | Path to the gnokey binary. |
| `GNOCKEY_HOME` | `.gnokey` | gnokey home (your keys live here — never commit it). |
| `GNOCKEY_KEY_NAME` | `rulepay-deployer` | Key name inside the gnokey home. |
| `GNOCKEY_ACCOUNT_NUMBER` | *(required for --live)* | On-chain account number of the attester. |
| `GNOCKEY_PASSWORD_FILE` | *(unset = gnokey prompts)* | File containing the key password, for unattended runs. Keep it outside the repo. |
| `TXENCODE_BIN` | `txencode` | Path to the amino tx encoder helper. |
| `TX_DIR` | `txs` | Where signed/unsigned tx JSON is written. |

## Roadmap

- Multi-attester median pricing (removes the single-oracle trust).
- Mainnet deployment + retention releases after the hackathon.
- More rule types: time-only schedules, multi-condition rules, GRC20
  payouts.
- A small web UI on top of the Render dashboard for rule creation.

## License

MIT — see [LICENSE](LICENSE).
