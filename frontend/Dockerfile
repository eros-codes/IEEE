# The public site and the panels (Next.js), as a self-contained server.
# Build from the repo root (npm workspaces):
#   docker build -f frontend/Dockerfile --build-arg NEXT_PUBLIC_SITE_URL=https://ieee-tabriz.ir -t ieee-web .
FROM node:22-slim AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY e2e/package.json e2e/
RUN npm ci -w frontend --include-workspace-root
COPY frontend frontend
# NEXT_PUBLIC_* values are compiled into the browser code, so they are build arguments (the rest is read at runtime).
# The API isn't reachable while building: pages that read it are rendered per request until ISR takes over.
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w frontend \
 && cp -r frontend/public frontend/.next/standalone/frontend/ \
 && cp -r frontend/.next/static frontend/.next/standalone/frontend/.next/ \
 && rm -f frontend/.next/standalone/frontend/.env frontend/.next/standalone/frontend/.env.*

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3001 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=root:root /repo/frontend/.next/standalone ./
# code is read-only for the app user; only Next's cache (ISR pages, images) is writable
RUN mkdir -p frontend/.next/cache && chown -R node:node frontend/.next/cache frontend/.next/server
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3001/robots.txt').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# runtime: API_INTERNAL_URL (e.g. http://api:3000/api), REVALIDATE_SECRET (same as the API's FRONTEND_REVALIDATE_SECRET)
CMD ["node", "frontend/server.js"]
