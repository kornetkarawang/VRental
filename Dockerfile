# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1 — build the Vite frontend bundle (dist/)
# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NODE_ENV=development

# Install all deps first for better layer caching.
COPY package.json ./
RUN npm install --legacy-peer-deps --no-audit --no-fund

# Copy source and build.
COPY index.html vite.config.ts tsconfig.json metadata.json ./
COPY src ./src
RUN npm run build

# ---------------------------------------------------------------------------
# Stage 2 — minimal runtime image (Express + Socket.io server)
# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001 \
    ASSETS_DIR=/data/assets

# Only the production server dependencies are needed at runtime.
COPY package.json ./
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --no-audit --no-fund --legacy-peer-deps \
       express@^4.21.2 socket.io@^4.8.4 \
    && npm cache clean --force

# App code + built frontend.
COPY server ./server
COPY scripts ./scripts
COPY --from=build /app/dist ./dist

# Runtime assets (bios/, roms/, emulatorjs/) live on a mounted volume.
RUN mkdir -p /data/assets/roms /data/assets/bios /data/assets/emulatorjs

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
