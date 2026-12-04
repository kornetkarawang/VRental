# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1 — build the Vite frontend bundle + bake self-hosted EmulatorJS
# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NODE_ENV=development

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl p7zip-full \
    && rm -rf /var/lib/apt/lists/*

# Bake EmulatorJS (MIT-licensed cores) into the image so a fresh deployment has a
# working emulator WITHOUT a separate download. BIOS + ROMs are intentionally NOT
# baked (copyrighted / user-provided) — they come from the mounted ASSETS_DIR volume.
ARG EJS_VERSION=4.2.3
RUN set -eux; \
    mkdir -p /opt/ejs /app/emulatorjs; \
    curl -fsSL -o /opt/ejs/ejs.7z \
      "https://github.com/EmulatorJS/EmulatorJS/releases/download/v${EJS_VERSION}/${EJS_VERSION}.7z"; \
    # expected sha256 (4.2.3): 07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b
    7z x -o/opt/ejs/x /opt/ejs/ejs.7z >/dev/null; \
    cp -r /opt/ejs/x/data /app/emulatorjs/data; \
    test -f /app/emulatorjs/data/loader.js; \
    rm -rf /opt/ejs

# Install deps and build the frontend.
COPY package.json ./
RUN npm install --legacy-peer-deps --no-audit --no-fund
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
    ASSETS_DIR=/data/assets \
    EMULATORJS_DIR=/app/emulatorjs

# Only the production server dependencies are needed at runtime.
COPY package.json ./
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --no-audit --no-fund --legacy-peer-deps \
       express@^4.21.2 socket.io@^4.8.4 \
    && npm cache clean --force

# App code + built frontend + baked EmulatorJS.
COPY server ./server
COPY scripts ./scripts
COPY --from=build /app/dist ./dist
COPY --from=build /app/emulatorjs ./emulatorjs

# Runtime assets (bios/, roms/) come from the mounted ASSETS_DIR volume.
RUN mkdir -p /data/assets/roms /data/assets/bios

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
