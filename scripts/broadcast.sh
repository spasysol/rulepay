#!/bin/bash
# Sign an unsigned Gno tx offline with gnokey, amino-encode it, and
# broadcast it to the Onyx RPC with curl.
#
# Usage: scripts/broadcast.sh <unsigned.json> <account-sequence> <label>
#
# Environment:
#   GNOCKEY_BIN             gnokey binary            (default: gnokey)
#   GNOCKEY_HOME            gnokey home with keys    (default: .gnokey)
#   GNOCKEY_KEY_NAME        key name                 (default: rulepay-deployer)
#   GNOCKEY_ACCOUNT_NUMBER  on-chain account number  (required)
#   GNOCKEY_PASSWORD_FILE   file with key password   (optional; prompts if unset)
#   TXENCODE_BIN            amino tx encoder helper  (default: txencode)
#   ONYX_RPC                RPC endpoint             (default: https://rpc.onyx.testnets.gno.land)
#   TX_DIR                  tx scratch directory     (default: txs)
set -euo pipefail
cd "$(dirname "$0")/.."

: "${GNOCKEY_ACCOUNT_NUMBER:?set GNOCKEY_ACCOUNT_NUMBER to your attester account number}"
GNOCKEY_BIN="${GNOCKEY_BIN:-gnokey}"
GNOCKEY_HOME="${GNOCKEY_HOME:-.gnokey}"
GNOCKEY_KEY_NAME="${GNOCKEY_KEY_NAME:-rulepay-deployer}"
TXENCODE_BIN="${TXENCODE_BIN:-txencode}"
ONYX_RPC="${ONYX_RPC:-https://rpc.onyx.testnets.gno.land}"
TX_DIR="${TX_DIR:-txs}"
mkdir -p "$TX_DIR"

cp "$1" "$TX_DIR/$3-signed.json"
if [ -n "${GNOCKEY_PASSWORD_FILE:-}" ]; then
  "$GNOCKEY_BIN" sign -home "$GNOCKEY_HOME" -tx-path "$TX_DIR/$3-signed.json" \
    -account-number "$GNOCKEY_ACCOUNT_NUMBER" -account-sequence "$2" \
    -chainid onyx-1 -insecure-password-stdin "$GNOCKEY_KEY_NAME" \
    < "$GNOCKEY_PASSWORD_FILE" >/dev/null 2>&1
else
  "$GNOCKEY_BIN" sign -home "$GNOCKEY_HOME" -tx-path "$TX_DIR/$3-signed.json" \
    -account-number "$GNOCKEY_ACCOUNT_NUMBER" -account-sequence "$2" \
    -chainid onyx-1 "$GNOCKEY_KEY_NAME"
fi
"$TXENCODE_BIN" "$TX_DIR/$3-signed.json" > "$TX_DIR/$3.b64"
python3 -c "
import json
tx = open('$TX_DIR/$3.b64').read().strip()
print(json.dumps({'jsonrpc':'2.0','id':'1','method':'broadcast_tx_commit','params':{'tx':tx}}))" \
  > "$TX_DIR/$3-req.json"
curl -s -X POST "$ONYX_RPC" -H 'Content-Type: application/json' \
  -d @"$TX_DIR/$3-req.json" | tee "$TX_DIR/$3-result.json" | python3 -c "
import sys, json, base64
d = json.load(sys.stdin)['result']
h = base64.b64decode(d['hash']).hex().upper()
print('hash:', h, 'height:', d['height'])
for k in ('check_tx', 'deliver_tx'):
    r = d[k]
    print(k, 'gas_used:', r['GasUsed'], 'error:', r['ResponseBase']['Error'],
          'log:', r['ResponseBase']['Log'][:300])
    if r['ResponseBase']['Data']:
        print(k, 'data:', base64.b64decode(r['ResponseBase']['Data'])[:300])
"
