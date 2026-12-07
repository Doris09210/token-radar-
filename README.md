# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Doris09210/token-radar-/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Doris09210/token-radar-/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: 197 pre-token DefiLlama protocols ranked by implied launch value, each with a concrete farm plan, on a static dashboard that runs with no network. The watchlist of 40 protocols (TVL ≥ $50M, no token on record) is covered in full; the early radar adds 157 pre-token protocols below that floor. The implied value of every row is computed by one function of the snapshot figures — TVL, seven-day growth, age with no token, chain count, and a peer multiple calibrated from the market caps of live-token protocols in the same category, in the same snapshot. Nothing is hand-picked and no protocol name is special-cased.

## Run it

```sh
node main.ts --input input/snapshot.json --output out
```

`main.ts` (Node 22+) reads the sealed snapshot, writes `board.json` and `data.js` into the output directory, copies `dashboard/` and `screenshots/` there, and writes `dossier.json` with `buildDossier` from `vendor/makefun-board.ts`. Open `out/dashboard/index.html` to use the radar.

## The model (radar-2)

```
implied = round( tvl_usd × peer_multiple × (1 + clamp(change_7d, -60, 120) / 100 × 0.5)
                 × (0.6 + min(age_days, 1095) / 1095 × 0.4)
                 × (1 + 0.03 × min(chains - 1, 5)) )
```

- **Peer multiple.** For each category, the median market-cap-to-TVL ratio of the live-token protocols in that category in this same snapshot. The global median across live-token protocols is 0.2138. A category median is winsorized at three times the global median (so one wild peer cannot set a category's multiple), shrunk toward the global median with weight 5 when the category has few live peers, and clamped to [0.05, 1.5]. A category with no live peer takes the global median. A peer counts only when its token has a positive market cap — a zero market cap is no market value, not a value of zero. The multiple is a market fact from the snapshot, not a number chosen by hand.
- **Growth.** Seven-day TVL change, clamped to [-60%, +120%], moves the value by at most half its size (weight 0.5), so a one-week spike cannot dominate.
- **Maturity.** Time since first listing (`listed_at`), the best record of how long a protocol has run with no token. The multiplier runs from 0.6 for a brand-new protocol to 1.0 at three years; an unlisted age uses 365 days.
- **Breadth.** 3% per extra chain, capped at five, for protocols that run on more than one chain.

The four multipliers are rounded to four decimals before they multiply, so the factors the board publishes are the factors the value is computed from. The model is implemented in `lib/model.ts` and re-implemented in `dashboard/app.js`, so the page recomputes every row from the same figures and checks the number `board.json` carries — the detail view shows the recompute and confirms it matches.

## Who is on the board

A protocol is **pre-token** when the snapshot records no market cap, no CoinGecko id and no symbol for it — it "records no token", which is not the same as having no token. The board is the 40-protocol watchlist (TVL ≥ $50M, no token recorded, not wrapped, staked or bridged) plus every other pre-token protocol that survives the same screens the watchlist uses: exclude Bridge, Canonical Bridge, Cross Chain Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX categories; exclude versioned names (v1, v2, v3…), names containing the whole words "wrapped", "staked" or "staking", and names starting with an exchange name. That leaves 157 early rows, for 197 in total. The 416 protocols that record a token are set aside from the ranking; the 129 of them whose token has a positive market cap are the calibration set for the peer multiples, and the dashboard's live-token tab shows the top 24 of them by market cap (CEX excluded).

## Farm plans

Each row carries six steps, derived from the protocol's own category, chains, TVL and age — never from its name. The capital scales with TVL ($50 / $100 / $150 / $250); the hold is 30 days for protocols older than a year, 45 days for 6–12 months, 60 days for younger ones; the action and the weekly action follow the category (supply for lending, liquidity for DEXes and yield, a vault deposit for curators, and so on). Every step states a cost and a time. The dashboard shows the same plan in the detail drawer.

## What this is not

Implied value is an estimate, not a price, and a protocol that records no token may never issue one. Airdrops are never certain. The board ranks implied value; it does not predict a launch.

## Files

- `main.ts` — entry point: parse, score, write the board, the dashboard data, the dossier.
- `lib/model.ts` — the radar model: snapshot parsing, peer calibration, scoring, farm plans.
- `vendor/makefun-board.ts` — `buildDossier`, copied verbatim from the competition kit.
- `dashboard/` — the static radar page (`index.html`, `app.css`, `app.js`); no network, no framework.
- `screenshots/` — board, detail and filtered views of the dashboard.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
