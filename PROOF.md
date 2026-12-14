# RulePay — Proof of live deployment (Onyx testnet)

All transactions below are real, on Gno.land Onyx testnet (`onyx-1`),
14 Dec 2026. Realm: `gno.land/r/g1xxcmcydwrthfxhhxpgrk85pmk3u7m0wa2vf0v3/rulepay/v2`
Render dashboard: https://onyx.testnets.gno.land/r/g1xxcmcydwrthfxhhxpgrk85pmk3u7m0wa2vf0v3/rulepay/v2

Deployer / price attester: `g1xxcmcydwrthfxhhxpgrk85pmk3u7m0wa2vf0v3`
Demo recipient: `g1pzvug09h03m07xdvj6rgl3v95xcuatshdqlsuz`

Note on v1: an earlier deploy at `.../rulepay/v1` (tx
`BF814AB889C8BEF3C016B0A6C604D5C06F9ED7BA56666429106CAC5AA7F80B95`) was
superseded before use. On Onyx, `MsgAddPackage` stores a package inert and
package initialization runs inside the package approver's
`MsgEnablePackage` transaction, so v1's caller-captured admin would have
bound to the approval daemon. v2 hardcodes the deployer as a literal.
v2 went inert -> live in about a minute.

| # | What | Tx hash | Height |
|---|---|---|---|
| 1 | Deploy realm v2 (`MsgAddPackage`, inert -> live via approver) | `7E5F10CC3907F01F9BD26C3E945FDBCB2223C74D766092F28D3CEC51A6FDC7F8` | 1848741 |
| 2 | CreateRule #1: lock 2 GNOT, one-shot, pay recipient when SOL >= $50 | `E7C3788D46A26383E66EFCF2D4667DE22E5D9173D301FC3354D42E27BBBC1FAB` | 1848786 |
| 3 | CreateRule #2: lock 3 GNOT, DCA 1 GNOT every 60s while SOL <= $100 | `02C6D9B064ED47B8C3D806CAC60238F01030CFDDA7041F2641DFE7EC079B1042` | 1848788 |
| 4 | Agent PostPrice SOL $58.10 (CoinGecko, keyless public API) | `DE7F6E3EFAFE55E07C28C15472C2E0784A46B078985ADFDDF1C2FB58C448DB20` | 1848789 |
| 5 | Execute rule #1 -> paid 2,000,000 ugnot to recipient | `417BC6EC7D5D65E3CF708FAFCD4BF468B8C049D8E3438240084176D37584EE0A` | 1848790 |
| 6 | Execute rule #2 (DCA drip 1) -> paid 1,000,000 ugnot | `37301FE62DBBBF1A319B55D4C62A17060CA0EA8438E2932B7C7E7599C17FB2A0` | 1848791 |
| 7 | Agent PostPrice SOL $58.09 (fresh attestation) | `0BE1B9BB2E76A0E2867192FE7E5C913EFBED26ED63E60D636F7F49E82D29C7C1` | 1848811 |
| 8 | Execute rule #2 (DCA drip 2, after 60s interval) -> paid 1,000,000 ugnot | `E9D7CA97FE90053711A40DCB4CCFFDC67CDFCE4475C9B9C7AB5F004867A69900` | 1848812 |

Result verified on-chain: recipient balance 4,000,000 ugnot (2 + 1 + 1);
rule #1 closed, rule #2 active with 1,000,000 ugnot remaining and
2 executions — all visible on the realm's public Render dashboard.

## Run the price agent

```bash
node agent/post-price.mjs SOL          # dry-run: prints the attestation payload
node agent/post-price.mjs SOL --live   # signs offline (gnokey) + broadcasts to Onyx
```

Price source: CoinGecko public API (keyless; set `COINGECKO_API_KEY` to use
a Pro key instead). The agent only attests prices — the realm verifies
every rule before moving funds.
