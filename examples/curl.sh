#!/usr/bin/env bash
# quivad - Net short positions disclosed to nineteen market regulators, since 2010.
# No key, no account. Run any line on its own.
set -euo pipefail

# What moved over the last thirty days, and which markets were held back.
curl -s 'https://www.quivad.com/api/moves?limit=5' | jq '{held_back, total: .page.total, moves: [.moves[] | {company, holder, kind, size}]}'

# One company: who is short of it now, and the whole archive since 2010.
curl -s 'https://www.quivad.com/api/company/teleperformance?limit=3' | jq '{company, total, holders, open: [.open[] | {holder, size}]}'

# One fund, across every register that names it.
curl -s 'https://www.quivad.com/api/fund/citadel-advisors-llc' | jq '{holder, positions, markets}'

# The whole base in one request, one JSON object per line.
curl -s 'https://www.quivad.com/api/positions.jsonl.gz' | gunzip | head -2
