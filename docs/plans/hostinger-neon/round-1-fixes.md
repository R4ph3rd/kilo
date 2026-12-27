# Hostinger + Neon review round 1 fixes

Read `docs/reviews/hostinger-neon-round-1.md` first.

## K-PLT-148 (backend-builder, sonnet): apps/server, F1

Turn a numeric `KILO_TRUST_PROXY` hop count `n` into an explicit trust function `(addr, i) => i < n`, so that Fastify 5 really uses the forwarded client address. Keep `true` and the address-list forms working.

In a code comment, explain why this is safe: the server port is only reachable through the proxy in both the compose kit and Hostinger.

Add tests with the hop count `1`:
- two `X-Forwarded-For` client addresses are throttled separately on the admin throttle, on the order limiter and on sign-in;
- a spoofed extra left-most entry does not change the key.

Run the server tests with PostgreSQL, typecheck and lint. Commit `K-PLT-148: trust proxy hop count honoured`.

## K-PLT-149 (build-agent, sonnet): packaging, docs, F2 to F4

- **F2.** Package the server with exactly the versions in `pnpm-lock.yaml`: for example `pnpm deploy` without `--legacy` with `inject-workspace-packages`, or another way that honours the lockfile.
  - The package test must fail if a shipped version differs from the lockfile.
  - Keep `vendor/kilo-core` and the generated package-lock.
  - Keep `start.sh` and `start.cmd`, the launcher and the smoke tests working.
- **F3.** In `docs/pilot/hosting-hostinger-neon.md` and `hosting.md`, say where an already-paired till shows its store id (Réglages → Synchronisation; check the actual label in apps/desktop i18n). The pairing command and `KILO_STOREFRONT_STORE_ID` must use that id.
- **F1 docs.** Keep the guide's throttle wording, now true after K-PLT-148. Add a check the user can run:
  - from two networks, a wrong admin token from one must not block the other;
  - or simpler: the admin page still answers after a test from a phone on 4G.

  If the server has no way to show the client address, skip the check and state why.
- **F4.** `apps/server-launcher/src/mock.ts` and `App.test.tsx`: set the version to 0.1.1. The orchestrator grants these two files for this one-line change.
- Run `node --test scripts/*.test.mjs` with PostgreSQL, the server-launcher tests, lint and prettier. Commit `K-PLT-149: locked dependency versions in the server package, guide store id, launcher mock 0.1.1`.
