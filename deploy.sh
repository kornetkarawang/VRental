#!/usr/bin/env bash
# One-command deploy / update for RentalPS Virtual via Docker Compose.
#
# Pulls the latest devlover0594/vrental image, recreates the container (volume
# assets are preserved), prunes old layers, checks health, and prints a friendly
# first-run reminder if BIOS/ROM are not present yet.
#
# Override with env vars if your layout differs:
#   COMPOSE_DIR (dir containing docker-compose.yml)  SERVICE  HEALTH_URL  ASSETS_DIR
set -euo pipefail

COMPOSE_DIR="${COMPOSE_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}"
SERVICE="${SERVICE:-rentalps}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3001/api/health}"
ASSETS_DIR="${ASSETS_DIR:-$COMPOSE_DIR/rentalps-assets}"

cd "$COMPOSE_DIR"
echo "[deploy] compose dir: $COMPOSE_DIR"

echo "[deploy] pulling latest image..."
docker compose pull "$SERVICE"

echo "[deploy] (re)creating container..."
docker compose up -d "$SERVICE"

docker image prune -f >/dev/null 2>&1 || true

# --- First-run asset sanity check (EmulatorJS is already baked into the image) ---
bios_ok=0
rom_count=0
if [ -f "$ASSETS_DIR/bios/scph5501.bin" ]; then bios_ok=1; fi
if [ -d "$ASSETS_DIR/roms" ]; then
  rom_count=$(find "$ASSETS_DIR/roms" -maxdepth 1 -type f \
    \( -iname '*.chd' -o -iname '*.cue' -o -iname '*.bin' -o -iname '*.iso' -o -iname '*.pbp' \) 2>/dev/null | wc -l | tr -d ' ')
fi

echo "[deploy] health:"
curl -fsS "$HEALTH_URL" && echo || echo "(health check gagal — cek 'docker compose logs $SERVICE')"

if [ "$bios_ok" -ne 1 ]; then
  echo "[deploy] PERINGATAN: BIOS belum ada di $ASSETS_DIR/bios/scph5501.bin"
  echo "           -> TV akan menampilkan simulasi bawaan, bukan game PS1 asli."
fi
if [ "${rom_count:-0}" -eq 0 ]; then
  echo "[deploy] Catatan: belum ada ROM di $ASSETS_DIR/roms."
  echo "           Taruh file .chd/.cue/.bin/.iso di sana, atau upload lewat panel 'Upload ROM' di UI."
fi

echo "[deploy] selesai. EmulatorJS sudah tersedia di dalam image (tidak perlu diunduh)."
