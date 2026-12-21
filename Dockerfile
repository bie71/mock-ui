# Stage 1: build Vue 3 + Vite bundle
FROM oven/bun:1-alpine AS builder
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN bun run build

# Stage 2: runtime (Bun server + dist)
FROM oven/bun:1-alpine
RUN apk add --no-cache podman-remote
WORKDIR /app

ENV UI_HOST=0.0.0.0 \
    UI_PORT=3002 \
    DIST_DIR=/app/dist \
    COOKIE_SECURE=true

COPY --from=builder /app/dist ./dist
COPY server ./server
COPY package.json ./package.json

EXPOSE 3002
CMD ["bun", "run", "server/index.ts"]
