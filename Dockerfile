# Stage 1: Build client & server
FROM node:24-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.app.json tsconfig.node.json tsconfig.server.json vite.config.ts index.html ./
COPY src ./src
COPY server ./server

RUN npm run build

# Stage 2: Minimal production runtime (zero extra runtime npm packages needed)
FROM node:24-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV DB_PATH=/data/bible-tracker.db

COPY package.json ./
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server

RUN mkdir -p /data && chown -R node:node /app /data
USER node

EXPOSE 3000
CMD ["node", "dist-server/index.js"]
