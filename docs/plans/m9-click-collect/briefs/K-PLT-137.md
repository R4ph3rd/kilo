# K-PLT-137 Server follow-ups: change password, retention purge, guest erasure, proxy trust in the kit

- Owner: backend-builder · sonnet · Wave 3 · Paths: `apps/server/`, `packages/core/src/orders/` (types only), `deploy/`, `docs/pilot/hosting.md`, `docs/modules/platform.md`.

1. `POST /v1/public/me/password` (signed-in: current + new password, scrypt, invalidates other sessions).
2. Retention purge (D7): a server job (on start and daily) that erases customers whose last order is older than 24 months (configurable `KILO_PII_RETENTION_MONTHS`, provisional), writing `customer.erased` and blanking personal data as the existing erasure does; guests' order contacts older than the retention too. Tests with a fake clock.
3. Guest erasure: `POST /v1/public/orders/:orderNumber/erase?token=` blanks that guest order's contact (only after the order is collected or cancelled), same audit path.
4. Kit: add `KILO_TRUST_PROXY=true` (and any server env added by K-PLT-132) to `deploy/compose.yaml` and `.env.example`; document it and the rate limits in docs/pilot/hosting.md.
5. Tests with PostgreSQL, typecheck, lint.
