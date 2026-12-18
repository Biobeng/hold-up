# Checkout Revamp: Technical Spec (demo seed page)

Paste this into a new Confluence page to test extraction.

## Context
We are rebuilding checkout to cut abandonment. The plan below depends on a few things we believe about our users and platform.

## Assumptions
- We expect fewer than 10,000 concurrent checkout sessions at peak, so a single Postgres instance is enough through Q3.
- The legacy Payments API v1 stays available until at least September 30, so we do not need to migrate in this phase.
- Over 90 percent of our customers pay by card, so we are not building bank transfer support this quarter.
- The mobile team will not ship a native checkout flow before launch, so one web checkout covers both.

## Plan
Phase 1 ships the new cart and address steps. Phase 2 swaps the payment form. Phase 3 retires the old flow.

## Demo tickets (create these after the page is saved)
1. "Add bank transfer checkout for German customers": expected to contradict the card assumption.
2. "Load test checkout at 40k concurrent sessions for Black Friday": expected to threaten the 10k assumption.
3. "Update footer copyright year": should not trigger anything.
