# Plan: M9 Click & collect, phase 2 (comptes, commandes, hébergement)

- Slug: m9-click-collect
- Date: 2026-12-25
- Branch: kilo/m9-click-collect (from main at 3230ac1, 0.0.3)
- Status: IN_PROGRESS
- Release: 0.1.0, the first published release with a tag (not a draft), after review APPROVE, merge to main, green CI.

## Goal

The human's M8 request, second step: « Dans un second temps tu t'occupes de l'Infra technique (compte, commandes passées qui s'envoient au serveur etc) », and on 2026-12-25: « Lance les milestones suivantes jusqu'à finir le plan […] Quand tu auras fini le plan, déploie une première release avec release tag (pas un draft). »

M9 makes the storefront take real orders: a customer orders in one click without an account (name and phone) or with an account (email and password), picks a pickup slot, and gets an order number and a status page. The order reaches the Kilo server, appears in a new « Commandes » screen of the till (accept, prepare, ready, collected, cancel), and is turned into a normal ticket at pickup, where bulk products are weighed for real. The server can be put on the internet with a documented hosting kit. M9 is the last milestone of the current plan; it ends with release v0.1.0 published with its tag.

## Spec references

- docs/specs/mvp-spec.md lists e-commerce and click and collect outside the MVP (line 38). The human asked for it explicitly (M8 request, 2026-12-17, and 2026-12-25); the human's request is the source, as in M8.
- Invariants 1 (append-only events), 2 (a sale never waits on the network: the order queue may need the network, the sale at pickup must not), 3 (order prices are frozen snapshots), 4 (bulk weight read at the till at pickup, never taken from the web estimate), 5 (rounding), 10 (amended, see D1).

## Modules involved

- core: order and customer domain (events, validation, pricing of order lines from frozen storefront snapshots, slot computation, order state machine, conversion of an order into a till draft).
- db: order projection on the desktop (queue), events synced from the server.
- server: customer accounts (scrypt, sessions), personal data store separate from the event log, public order API, order status API, rate limits, server-originated order events synced to devices.
- design-system: checkout, slot picker, account forms, order status timeline, desktop order card and queue.
- store: cart to checkout, guest and account ordering, order confirmation and status, account page.
- desktop: « Commandes » screen, notifications, convert an order into a ticket, Gestion settings (online orders on or off, slots).
- analytics: golden vectors for order totals and slots; trial data gains sample orders.
- build and release: hosting kit (container image, compose with PostgreSQL and an https reverse proxy, docs); release workflow publishes a tagged release (not a draft); version 0.1.0.

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-PLT-131 | platform (core) | backend-builder | sonnet | - | brief; core tests, golden vectors pass |
| K-DSY-035 | design-system | design-system-agent | sonnet | - | brief; DS tests, stories, INDEX |
| K-ANA-014 | analytics | analysis-agent | sonnet | K-PLT-131 contract (in brief) | brief; pytest, vectors consumed by core |
| K-PLT-132 | platform (db, server) | backend-builder | sonnet | K-PLT-131 | brief; db and server tests with PostgreSQL |
| K-PLT-133 | platform (store) | frontend-builder | sonnet | K-DSY-035, K-PLT-132 | brief; store tests, e2e desktop and mobile against a real server |
| K-POS-039 | pos (desktop) | frontend-builder | sonnet | K-DSY-035, K-PLT-132 | brief; desktop tests, e2e order to ticket |
| K-PLT-134 | build and release | build-agent | sonnet | - | brief; workflow lint, compose config check, release dry run |
| K-PLT-135 | db version | backend-builder | haiku | K-PLT-134 | software version 0.1.0 |
| K-PLT-136 | core, analytics | backend-builder | sonnet | K-ANA-014 | DST-safe pickup slots |
| K-PLT-137 | server, deploy | backend-builder | sonnet | K-PLT-132 | change password, retention purge, guest erasure, proxy trust |
| K-PLT-138 | core, server | backend-builder | sonnet | K-PLT-133 | order step times, guest flag, retention in the public API |
| K-PLT-139 | store | frontend-builder | sonnet | K-PLT-138, K-DSY-036 | store uses order times, guest flag, retention, no guest e-mail |
| K-DSY-036 | design system | design-system-agent | sonnet | K-PLT-133 | CheckoutContact `showEmail`, AuthCard overflow |
| K-DSY-037 | design system | design-system-agent | sonnet | K-POS-039 | OrderDetail locked lines, 24 h TimeField |
| K-PLT-140 | core, db, server | backend-builder | sonnet | K-POS-039 | trial orders import, abandoned ticket order link |
| K-POS-040 | desktop | frontend-builder | sonnet | K-PLT-140, K-DSY-037 | TimeField, locked lines, shared pickup context, order-aware recovery |
| K-PLT-141 | core, db, server | backend-builder | sonnet | review round 1 | F1 db part (order price on label-weight lines), F2, F4, F5 |
| K-POS-041 | desktop | frontend-builder | sonnet | K-PLT-141 | F1 till part, F7 |
| K-PLT-142 | release workflow | build-agent | sonnet | review round 1 | F3 |

## Waves

1. Wave 1 (contracts and components): K-PLT-131, K-DSY-035, K-PLT-134 (independent).
2. Wave 2 (data and server): K-PLT-132, K-ANA-014.
3. Wave 3 (screens and follow-ups): K-PLT-133, K-POS-039, K-PLT-137, then follow-ups K-PLT-138, K-DSY-036, K-PLT-139, K-DSY-037, K-PLT-140, K-POS-040 (small tasks briefed by message from agents' reports; their contracts are in docs/modules/platform.md). K-PLT-136 was briefed by message too.
4. Review fixes round 1: K-PLT-141, K-PLT-142, then K-POS-041 (brief `briefs/round-1-fixes.md`).
4. Wave 4: full /test, review loop until APPROVE, merge to the working branch and main, green main CI, release v0.1.0 published with its tag.

## Decisions (taken by the orchestrator under the human's go-ahead; to confirm later where marked)

- D1 Invariant 10 amended for M9, as announced in M8 D3: the human asked for customer accounts and orders. Customer personal data (name, phone, email, password hash) is allowed, stored on the server only, in a `customer_pii` table outside the event log and the hash chain. Events carry a customer id and an order number, never personal data. RGPD erasure (`customer.erased` event) blanks the personal fields of that customer in `customer_pii`; this is the only update path, scoped to personal data. Business events stay append-only and are never deleted. Checklist M9-1 (human confirmation of the invariant text).
- D2 No online payment: the customer pays at pickup at the till. A payment provider is a new dependency and a contract: post-MVP (M9-2). The store says « Paiement au retrait en magasin ».
- D3 Prices: the order freezes the storefront price snapshot of each line at the time of ordering (invariant 3). For bulk products the web shows an estimate for the chosen weight; at pickup the product is weighed at the till and the ticket uses the real weight and the frozen unit price (invariant 4). If a frozen price is higher than the current till price the customer pays the lower one (provisional, M9-3).
- D4 Stock: an order does not reserve stock in M9; the till sees availability when accepting. Out-of-stock lines can be marked unavailable by the cashier before « Prête » (provisional, M9-4).
- D5 Order life cycle (events, append-only): `order.placed` (server), `order.accepted`, `order.line_unavailable`, `order.ready`, `order.collected` (linked to the ticket id), `order.cancelled` (by the store or the customer before acceptance). The order number is short and human (e.g. « K-4821 »).
- D6 Accounts: email and password (node `crypto.scrypt`, no new dependency), httpOnly secure session cookie on the store origin, or bearer token when the store is on another origin; no email sending in M9 (no password reset by email: the store resets it at the till on request, provisional M9-5). Guest checkout: name and phone, no account.
- D7 Consent: a required checkbox linking to a privacy notice with placeholder text and the « Décision provisoire » hint (M9-6: legal text, retention period, data controller). Default retention: personal data erased 24 months after the last order (provisional).
- D8 Hosting: a container image of the server (it already serves `/boutique/`), a compose file with PostgreSQL and an https reverse proxy, and a guide. Images used by compose are infrastructure, not code dependencies; they are listed in the checklist (M9-7) for the human. Nothing is deployed by this session.
- D9 Security: rate limits on public POST routes (orders, sign-up, sign-in), body size limits, CSRF protection for cookie sessions, CORS restricted to `KILO_STOREFRONT_ORIGINS`. Provisional values (M9-8).
- D10 Release: the release workflow gains a `publish` input (default true from M9 on) that creates the tag `v<version>` on the dispatched commit and publishes the GitHub Release (not a draft), using the workflow's own token. Version 0.1.0.
- D11 (after K-PLT-131) The frozen order price is the price the customer saw, promo included. Unlike M8 D7 (online percentage offers are display only at the till), a till line converted from an order honours that frozen price when it is lower (M9-9). Basket offers (« paniers ») are not orderable in M9: the store explains « Panier à composer en magasin ».
- D12 (review round 1, F1, provisional, fiscal M9-9) At pickup, a pre-weighed weight or price label scanned for an ordered bulk product counts as the weighing and the line still gets the frozen order unit price when it is lower (option a): the customer always pays the lower price, whatever way the weight is captured. The weight on the label is read, never modified (invariant 4).
- D13 (after K-PLT-141, provisional, M9-19) A price label charged at the order price becomes a `label_weight` line with grams derived from the current price per kg; the receipt prints that weight with « d'après l'étiquette » so it is never presented as a till weighing.

## Risks and assumptions

- Orders written by the server are a new event origin: they use a dedicated server device stream in the hash chain; desktops pull them with the existing sync. Risk on the chain audit; mitigation: chain tests and the reviewer.
- The order queue needs the network; the sale at pickup does not (the converted draft is local). Invariant 2 holds.
- Personal data must never reach the desktop event log or the backups' event files; the desktop fetches name and phone from the server when it shows an order. Risk of leakage; mitigation: tests that scan events for personal fields.

## Definition of done

- All tasks DONE and verified, `/test` green, `/review` APPROVE.
- Merged to the working branch and main, main CI green.
- Release v0.1.0 published with its tag and all assets.
