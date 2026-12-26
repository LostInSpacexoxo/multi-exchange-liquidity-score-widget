# Liquidity scorecard v0.1.0

## Goal
Rank ten venues from public Siebly SDK order books in an ESM library, CLI and embeddable browser scorecard. Provide an optional guarded Node limit-order workflow.

## Decisions
- Normalize direct books to price and base size, treat USD stablecoins at par and disclose market mappings. Use mid-relative depth and VWAP costs. Penalize insufficient fills and report venue failures separately.
- Share scoring and deterministic fixtures. Serve public JSON and static widget files locally. Keep credentials, SDK clients and order code in Node only.
- Plan from current books. Require explicit live intent and venue environment credentials for mutations. Serialize local journal changes, reserve caps before sending and restrict cancellation to owned orders. Retain all SDK attribution.
- Use $100 per limit, $250 per UTC day and three simultaneous orders per journal. Value crossing sells at the observed best bid for both caps. Count uncertain requests until reconciled. Bind live submissions to an explicitly confirmed top venue, price, side and quantity.

## Acceptance criteria
- All ten adapters, transparent weighted scores, table/JSON/CSV and sortable themed script/iframe embeds work with default and custom settings.
- No browser secrets or trading routes. Dry runs have no order side effects. Live paths enforce caps and display Hyperliquid fees.
- MIT package includes compiled entry points, widget and usage documentation. No private state or test files ship.

## Test plan
Cover book math, adapters, CLI, embeds, proxy, safeguards and real SDK signing against local mocks. Run typecheck, build, lint, offline tests, packed install checks and the missing-opt-in live gate. Leave live public checks opt-in and do not contact production during development.
