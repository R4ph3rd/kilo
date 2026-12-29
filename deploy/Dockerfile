# Image du serveur Kilo (boutique servie à /boutique/, design system à /storybook/). Contexte de construction : la racine du dépôt.
#   docker build -f deploy/Dockerfile -t kilo-server .
# Voir docs/pilot/hosting.md.

FROM node:22-slim AS build
ENV CI=true
RUN corepack enable
WORKDIR /src
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @kilo/store build
RUN node scripts/build-storybook.mjs
# Le paquet autonome (dist, migrations, node_modules de production, store/, storybook/), comme pour
# la release.
RUN pnpm --filter @kilo/server package --out /out \
  && mv /out/kilo-server-* /out/server \
  && test -f /out/server/store/index.html \
  && test -f /out/server/storybook/index.html

FROM node:22-slim
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build /out/server /app
# Dossier des sauvegardes : le volume nommé monté ici hérite de ce propriétaire.
RUN mkdir /backups && chown node:node /backups
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
