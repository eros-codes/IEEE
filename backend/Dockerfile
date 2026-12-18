# Build from the repo root (npm workspaces):  docker build -f backend/Dockerfile -t ieee-backend .
FROM node:22-slim AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY e2e/package.json e2e/
COPY backend/prisma backend/prisma
COPY backend/prisma.config.ts backend/
RUN npm ci -w backend --include-workspace-root
COPY backend backend
RUN npm run build -w backend && npm prune --omit=dev -w backend

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0
# ffmpeg: lesson videos are converted to encrypted HLS here (VOD_DRIVER=hls, the production default)
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=root:root /repo/node_modules ./node_modules
COPY --from=build --chown=root:root /repo/backend/dist ./dist
COPY --from=build --chown=root:root /repo/backend/assets ./assets
COPY --from=build --chown=root:root /repo/backend/prisma ./prisma
COPY --from=build --chown=root:root /repo/backend/prisma.config.ts /repo/backend/package.json ./
COPY --from=build --chown=root:root /repo/backend/scripts/migrate.js ./scripts/
# code is read-only for the app user; only the upload folders are writable
RUN mkdir -p uploads private && chown node:node uploads private
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health',{headers:{'x-forwarded-proto':'https'}}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# run migrations first:  docker run --env-file .env ieee-backend node scripts/migrate.js --no-generate
CMD ["node", "dist/main.js"]
