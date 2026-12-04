# RentalPS Virtual — Ruko PS1 Multiplayer 3D

Aplikasi web multiplayer **3D Isometrik Ruko Rental PlayStation Indonesia** berbasis Three.js, React, Express, Socket.io, WebRTC P2P, dan integrasi **EmulatorJS (`core: psx`)**.

---

## Fitur Utama

1. **Dunia 3D Isometrik Ruko Rental PS (`src/world/RentalRoom.js`)**
   - Lantai keramik ruko, dinding poster retro, meja kasir + abang penjaga rental, 4 unit TV Tabung (CRT) dengan konsol PS1 di rak kayu, dan 2 kursi plastik (`P1` biru, `P2` merah) di setiap stasiun TV.
2. **Avatar & Pergerakan (`src/world/Player.js` + `src/world/CameraController.js`)**
   - Jalan menggunakan tombol `WASD` / `Panah` (PC) atau `Virtual Joystick` (HP).
   - Mendekati kursi kosong memunculkan tombol interaktif `Duduk (Main) [E]`.
   - Saat duduk, kamera melakukan transisi halus (zoom-in) menghadap langsung layar CRT TV.
3. **Mesin PS1 & Kaset Bawaan (`src/emulator/PS1Machine.js` & `src/emulator/EmulatorManager.js`)**
   - Saat Player 1 duduk di kursi TV, `PS1Machine` otomatis melakukan booting dengan BIOS **`/bios/scph5501.bin`** (`core: psx`) dan langsung menampilkan output ke mesh layar TV 3D melalui **`THREE.CanvasTexture`**:
     - **TV 01**: `/roms/tekken3.chd` (*Tekken 3*)
     - **TV 02**: `/roms/ctr.chd` (*Crash Team Racing*)
     - **TV 03**: `/roms/winning_eleven.chd` (*Winning Eleven*)
     - **TV 04**: `/roms/bishibashi.chd` (*Bishi Bashi Special*)
   - Toolbar bawaan EmulatorJS disembunyikan sepenuhnya agar hanya layar TV 3D dan UI stik custom yang terlihat.
4. **Virtual Controller PlayStation (`src/ui/VirtualController.js`)**
   - Mendukung **multi-touch** layar HP (D-Pad, `△`, `○`, `×`, `□`, `L1`, `L2`, `R1`, `R2`, `SELECT`, `START`), tombol **Load ROM (.chd/.bin/.iso/.gba)**, dan **Berdiri dari Kursi**.
   - Terhubung ke mapping keyboard default EmulatorJS untuk **Player 1** dan **Player 2** (melalui WebRTC DataChannel / Socket.io low-latency).
5. **Multiplayer, Billing Timer & WebRTC (`server/index.js`, `server/state.js`)**
   - Sinkronisasi posisi avatar real-time, state kursi `P1`/`P2`, timer billing 15 menit per TV, serta streaming video layar CRT 30fps via WebRTC ke `P2` dan penonton di ruangan.

---

## Struktur Proyek

```text
├── public/
│   ├── bios/
│   │   └── scph5501.bin            # File BIOS PlayStation 1 (SCPH-5501)
│   ├── roms/
│   │   ├── tekken3.chd             # Kaset bawaan TV 01
│   │   ├── ctr.chd                 # Kaset bawaan TV 02
│   │   ├── winning_eleven.chd      # Kaset bawaan TV 03
│   │   └── bishibashi.chd          # Kaset bawaan TV 04
│   └── emulatorjs/
│       └── data/                   # Asset self-hosted EmulatorJS (loader.js & psx core)
├── server/
│   ├── index.js                    # Express + Socket.io + WebRTC Signaling + /api/ps1-assets
│   └── state.js                    # State ruangan, kursi TV, dan Billing Timer
├── src/
│   ├── emulator/
│   │   ├── PS1Machine.js           # Integrasi EmulatorJS (core: psx), BIOS & key mapping P1/P2
│   │   └── EmulatorManager.js      # Binding canvas -> THREE.CanvasTexture & WebRTC captureStream(30)
│   ├── ui/
│   │   └── VirtualController.js    # Overlay stik PS1 multi-touch + PC keyboard
│   ├── world/
│   │   ├── RentalRoom.js           # Environment ruko 3D & 4 stasiun TV CRT
│   │   ├── Player.js               # Avatar 3D & kontrol jalan
│   │   └── CameraController.js     # Kamera isometrik + animasi zoom layar TV
│   └── App.tsx
├── ecosystem.config.js             # Konfigurasi PM2
├── nginx.conf                      # Konfigurasi Reverse Proxy Nginx + WebSocket
└── package.json
```

---

## Persiapan File BIOS, ROM `.chd`, dan EmulatorJS

Aplikasi memakai **EmulatorJS (`core: psx`)** yang di-**self-host** (tanpa CDN) dan membaca ROM/BIOS dari
sebuah folder aset runtime. Folder ini bisa diisi/diubah **tanpa `npm run build` ulang** — backend
menyiapkannya sebagai file statis (`/roms`, `/bios`, `/emulatorjs`) dan **auto-scan** daftar game.

**Folder aset default = `public/`** di root proyek (bisa diganti via env `ASSETS_DIR`).

```bash
mkdir -p public/bios public/roms public/emulatorjs
```

### 1. Unduh & self-host EmulatorJS (sekali saja)

Rilis stabil saat ini: **v4.2.3**. Aset `data/` (loader.js + semua core WASM) ada di satu arsip `.7z`.

```bash
# Di server (Ubuntu): perlu p7zip untuk ekstrak
sudo apt install -y p7zip-full

# Unduh arsip resmi (±303 MB) — SHA-256:
# 07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b
curl -L -o /tmp/ejs.7z \
  https://github.com/EmulatorJS/EmulatorJS/releases/download/v4.2.3/4.2.3.7z

# Ekstrak -> menghasilkan folder `data/` (berisi loader.js + core/)
7z x /tmp/ejs.7z -o/tmp/ejs
# Sesuaikan bila arsip menaruh data/ di dalam subfolder:
#   ls /tmp/ejs            -> harus ada 'loader.js' di dalam folder data
mkdir -p public/emulatorjs
cp -r /tmp/ejs/data public/emulatorjs/data

# Verifikasi:
test -f public/emulatorjs/data/loader.js && echo "EmulatorJS OK"
```

> Setelah ini, `/emulatorjs/data/loader.js` & `/emulatorjs/data/cores/` tersedia lokal.

### 2. Salin BIOS PS1 (legal milik Anda sendiri)

- `public/bios/scph5501.bin`

> Gunakan BIOS yang Anda dump sendiri dari konsol PS1 Anda. Distribusi BIOS berhak cipta tidak legal.

### 3. Isi ROM PS1 (dan konsol lain) ke `public/roms/`

Letakkan file ROM langsung ke folder ini. **Setiap file yang dikenali otomatis muncul di dropdown
saat pemain duduk di depan TV** — tidak perlu menyentuh kode.

Format yang didukung (→ core EmulatorJS):
- **PS1**: `.chd`, `.cue`, `.bin`, `.iso`, `.pbp`
- **GB/GBA**: `.gb`, `.gbc`, `.gba` · **NES**: `.nes` · **SNES**: `.sfc`, `.smc`
- **N64**: `.n64`, `.z64`, `.v64` · **Sega**: `.md`, `.gen`, `.sms`, `.gg` · **PCE**: `.pce`

```bash
cp /path/to/Tekken\ 3\ \(USA\).chd public/roms/tekken3.chd
cp /path/to/Crash\ Team\ Racing\ \(USA\).chd public/roms/ctr.chd
# dst. — nama file bebas; judul di dropdown diambil dari nama file.
```

> **Catatan fallback:** Jika `public/roms/` kosong atau aset EmulatorJS/BIOS belum dipasang,
> `PS1Machine` tetap menampilkan sekuens boot PS1 `SCPH-5501` dan **mini-game simulasi bawaan**
> (Tekken/CTR/WE/Bishi) di layar TV 3D tanpa error 404. Ini hanya demo — untuk **game PS1 sungguhan**,
> langkah 1–3 di atas wajib.

### 4. Dropdown daftar ROM (dinamis)

- Backend memindai `public/roms/` saat server start, saat klien terhubung (`room:init`), dan via
  `GET /api/games`.
- Hasilnya dikirim ke klien sebagai `mp.games` dan mengisi **dropdown "Pilih Game"** di HUD TV aktif.
- Menambah ROM baru: taruh file di `public/roms/`, lalu klik **tombol putar (↻ Muat ulang daftar ROM)**
  di samping dropdown (atau reload halaman) — tanpa restart/rebuild.
- Memilih game dari dropdown mengirim `tv:selectGame` ke server; TV stasiun tersebut me-reboot
  `PS1Machine` dengan ROM & core terpilih, dan P1 benar-benar memainkan game asli di browser-nya
  (P2/penonton menerima stream layar via WebRTC).

### 5. Upload & kelola ROM + BIOS dari UI (Admin)

Selain menaruh file manual, Anda bisa **mengunggah ROM langsung dari web** lewat panel
**“Upload ROM” / “Kelola ROM (Admin)”** (tombol di layar judul & menu jeda). File ditulis ke
`ASSETS_DIR/roms/` dan **langsung muncul di dropdown semua pemain** (broadcast `games:updated`).

Panel juga punya bagian **BIOS PS1**: unggah file BIOS (`.bin`/`.rom`/`.dat`/`.md`/`.img`) dan server
menyimpannya sebagai **`ASSETS_DIR/bios/scph5501.bin`** (file yang dipakai emulator). Ada **indikator
status** (terpasang/ukuran/tanggal), tombol **Ganti BIOS**, dan **Hapus**. Batas ukuran BIOS diatur
`MAX_BIOS_MB` (default 32 MB). Setelah upload BIOS, pemain cukup menekan **Ganti Game** atau me-*reload*
agar `/api/ps1-assets` mendeteksi BIOS dan game PS1 asli bisa boot.

Panel dilindungi **password** yang disimpan **sebagai hash scrypt** (bukan plaintext) di
`server/admin.js` pada konstanta `ADMIN_PASSWORD_HASH`. Verifikasi terjadi di server — password
tidak pernah dibandingkan di sisi klien.

**Ganti password** (mis. dari default):
```bash
node scripts/hash-password.mjs "PasswordBaruAnda"
# salin output `scrypt$...` ke ADMIN_PASSWORD_HASH di server/admin.js, lalu:
pm2 restart rentalps-virtual
```

Cara pakai: klik **Upload ROM** → masukkan password → pilih file `.chd/.bin/.iso/...` → tunggu
progress. Panel juga menampilkan daftar ROM + tombol hapus. Untuk BIOS, gunakan bagian **BIOS PS1**
di panel yang sama.

> **Keamanan:** gunakan **HTTPS** (password dikirim di header). Simpan password rahasia; siapa pun
> yang tahu password bisa menambah/menghapus ROM. Nama file disanitasi (anti path-traversal) dan
> hanya ekstensi ROM yang dikenal yang diterima. Opsional: set `ADMIN_TOKEN` di `.env` sebagai
> secret alternatif selain password bawaan.
>
> **Nginx:** untuk file besar, naikkan `client_max_body_size` (mis. `client_max_body_size 4096m;`) di
> blok `server`/`location /api/` pada `nginx.conf`.
>
> **Docker (nanti):** agar hasil upload **bertahan** setelah container di-rebuild, folder `roms` (dan
> seluruh `ASSETS_DIR`) wajib di-**mount sebagai volume**, bukan ditulis di dalam layer image. Contoh
> compose: `volumes: - ./rentalps-assets:/data/assets` dengan `ASSETS_DIR=/data/assets`.

### 6. Isi cepat sekali jalan (skrip seed)

Daripada menyalin manual, gunakan skrip untuk menaruh **EmulatorJS + BIOS + ROM** sekaligus ke folder
aset (berlaku untuk `public/` lokal maupun volume `/data/assets` di VPS):

```bash
node scripts/seed-assets.mjs \
  --dest public \
  --ejs  "/path/to/ejs" \
  --bios "/path/to/SCPH-5501.BIN" \
  --rom  "/path/to/Crash Bandicoot 3 - Warped.chd"
```

- `--dest` default = `ASSETS_DIR` env atau `public`. Di VPS pakai `--dest /data/assets`.
- `--ejs` menerima folder yang **berisi** `data/` **atau** folder `data/` itu sendiri.
- BIOS otomatis disalin ke `bios/scph5501.bin` (huruf kecil, agar cocok di Linux yang case-sensitive).
- Tambahkan beberapa `--rom` untuk menaruh banyak ROM sekaligus.

> **Penting:** folder `public/` (BIOS/ROM/EmulatorJS) **sudah di-`.gitignore`** — besar & berhak
> cipta, jadi **tidak ikut ke repo/image CI**. Di VPS, jalankan `seed-assets.mjs --dest /data/assets`
> sekali (atau `scp` file-nya), lalu `docker compose up -d`. ROM tambahan juga bisa diunggah lewat
> panel **Upload ROM** di UI.

### 7. Performa: akselerasi emulator (threads)

Agar "game di dalam game" tidak berat, EmulatorJS diaktifkan dengan **WASM threads** (percepatan
terbesar untuk core `psx`). Ini butuh **cross-origin isolation** (`SharedArrayBuffer`), yang sudah
diberikan otomatis oleh backend lewat header:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: credentialless
```

- Header dipasang di `server/index.js`, jadi berlaku untuk **PM2 maupun Docker** tanpa konfigurasi
  tambahan. `EJS_threads` hanya dinyalakan **kalau `crossOriginIsolated` benar-benar aktif**; jika
  browser/ponsi tidak mendukung, emulator tetap jalan **single-thread** (tidak error).
- Jika pakai **Nginx** di depan, jangan set `Cross-Origin-Embedder-Policy` duplikat (biarkan dari
  backend). `credentialless` tetap mengizinkan Google Fonts dimuat.
- **Volume** audio dinaikkan ke penuh (`EJS_volume = 1`), dan **instance EmulatorJS lama di-*teardown***
  saat berpindah TV (tidak ada "zombie emulator" yang menumpuk dan memperlambat).

> Uji cepat: buka DevTools → Console, ketik `crossOriginIsolated`. Bila `true`, threads aktif.

---

## Menjalankan di Lokal (Development)

```bash
# 1. Install dependencies
npm install

# 2. Jalankan server development (Express + Vite + Socket.io di port 3000)
npm run dev

# 3. Jalankan unit test & pengecekan tipe
npx --yes tsx --test server/state.test.ts src/game/roomLayout.test.ts src/emulator/EmulatorManager.test.ts
npm run lint
```

---

## Petunjuk Deployment ke VPS Ubuntu (22.04 / 24.04 LTS)

### 1. Install Node.js 22 LTS, Nginx, dan PM2 di VPS
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx git ufw
sudo npm install -g pm2
```

### 2. Clone Proyek, Salin BIOS/ROM, dan Build Produksi (`npm run build`)
```bash
sudo mkdir -p /var/www/rentalps-virtual
sudo chown -R $USER:$USER /var/www/rentalps-virtual

git clone <URL_REPOSITORY_ANDA> /var/www/rentalps-virtual
cd /var/www/rentalps-virtual

npm install
npm run build
```

`npm run build` mem-bundle frontend ke `dist/`. **ROM/BIOS/EmulatorJS TIDAK perlu ikut build** —
backend menyajikannya langsung dari folder aset runtime (`public/` atau `ASSETS_DIR`) saat berjalan,
sehingga Anda bisa menambah/mengganti ROM kapan saja tanpa rebuild.

### 2b. Isi aset runtime (sekali, lalu bebas ditambah)

```bash
# Buat folder aset & isi sesuai bagian "Persiapan File BIOS, ROM .chd, dan EmulatorJS"
mkdir -p public/bios public/roms public/emulatorjs
#   public/bios/scph5501.bin
#   public/roms/*.chd
#   public/emulatorjs/data/   (dari arsip 4.2.3.7z)
```

> Opsional: simpan aset di luar folder proyek agar aman saat update git, lalu arahkan via env,
> mis. `ASSETS_DIR=/var/www/rentalps-assets` (berisi `bios/`, `roms/`, `emulatorjs/`).

### 3. Jalankan Backend Node.js dengan PM2
Sesuaikan `PORT` dan `CLIENT_ORIGIN` (domain Anda) pada `ecosystem.config.js` atau file `.env`, lalu jalankan:
```bash
cp .env.example .env      # isi PORT, CLIENT_ORIGIN=https://domain_anda, opsional ASSETS_DIR
mkdir -p logs
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup
```
Verifikasi status server backend (default port `3001` di `ecosystem.config.js`):
```bash
pm2 status
curl http://127.0.0.1:3001/api/health
```

### 4. Konfigurasi Reverse Proxy Nginx (HTTP + WebSocket Socket.io)
Salin file `nginx.conf` yang sudah disiapkan ke Nginx:
```bash
sudo cp nginx.conf /etc/nginx/sites-available/rentalps-virtual
sudo sed -i 's/rentalps.example.com/DOMAIN_ATAU_IP_VPS_ANDA/g' /etc/nginx/sites-available/rentalps-virtual
sudo ln -sf /etc/nginx/sites-available/rentalps-virtual /etc/nginx/sites-enabled/rentalps-virtual
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

### 5. Buka Firewall & Aktifkan HTTPS (Wajib untuk WebRTC Publik)
```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable

# Pasang sertifikat SSL Let's Encrypt
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d DOMAIN_ANDA.com -d www.DOMAIN_ANDA.com
```

Setelah HTTPS aktif, buka `https://DOMAIN_ANDA.com` dari browser PC maupun HP untuk mulai bermain bersama di ruko RentalPS Virtual.

---

## TURN (coturn) — WebRTC andal di balik NAT / seluler

Secara default aplikasi hanya memakai **STUN**, yang **gagal** pada symmetric NAT, banyak jaringan
seluler, dan firewall korporat — akibatnya P2/spectator tidak menerima stream layar TV. Menambahkan
**TURN** (coturn) memberi relay cadangan agar koneksi tetap jalan. Kredensial TURN bersifat
**ephemeral (HMAC, short-lived)** yang dibuat backend dari `TURN_SECRET` — tidak ada password tetap
yang dikirim ke browser.

### 1. Install & siapkan coturn di VPS
```bash
sudo apt update && sudo apt install -y coturn
sudo sed -i 's/#TURNSERVER_ENABLED=1/TURNSERVER_ENABLED=1/' /etc/default/coturn

# Generate secret (salin nilai ini ke .env sebagai TURN_SECRET)
openssl rand -hex 32
```

### 2. Konfigurasi
```bash
sudo cp coturn/turnserver.conf.example /etc/turnserver.conf
sudo nano /etc/turnserver.conf
```
Wajib disesuaikan di `/etc/turnserver.conf`:
- `external-ip=` / `relay-ip=` → **IP publik VPS** (bila di belakang NAT: `external-ip=PUBLIC/PRIVATE`).
- `static-auth-secret=` → **sama persis** dengan `TURN_SECRET` di `.env`.
- `realm=` & `server-name=` → hostname TURN Anda (mis. `turn.domain_anda.com`).
- `cert=` / `pkey=` → sertifikat Let's Encrypt untuk hostname TURN (untuk `turns:`/TLS).

> Disarankan pakai subdomain khusus (mis. `turn.domain_anda.com`) dengan sertifikat sendiri.
> Jika ingin TLS/`turns:`, buat dulu DNS A-record `turn.domain_anda.com` → IP VPS, lalu:
> `sudo certbot certonly --standalone -d turn.domain_anda.com`

### 3. Buka firewall (port TURN + rentang relay UDP)
```bash
sudo ufw allow 3478/tcp   # STUN/TURN
sudo ufw allow 3478/udp   # STUN/TURN
sudo ufw allow 5349/tcp   # turns (TLS) — opsional, hanya jika pakai cert
sudo ufw allow 49160:49200/udp   # rentang relay (samakan dgn min-port/max-port)
```

### 4. Jalankan & uji
```bash
sudo systemctl enable --now coturn
sudo systemctl restart coturn
sudo systemctl status coturn --no-pager
```

### 5. Aktifkan di aplikasi
Tambahkan ke `.env` backend lalu restart PM2:
```bash
TURN_HOST=turn.domain_anda.com
TURN_PORT=3478
TURN_TLS_PORT=5349          # kosongkan/hapus jika tidak memakai TLS
TURN_SECRET=<hasil openssl rand -hex 32>   # = static-auth-secret
TURN_TTL=3600
```
```bash
pm2 restart rentalps-virtual
curl http://127.0.0.1:3001/api/webrtc-config   # harus menampilkan entri turn: + username/credential
```

Frontend otomatis mengambil `/api/webrtc-config` saat connect dan me-refresh tiap ~25 menit, jadi
kredensial ephemeral tidak kedaluwarsa di tengah sesi. Bila `TURN_HOST`/`TURN_SECRET` kosong, aplikasi
kembali normal ke STUN-only (tanpa error).

> **Catatan bandwidth:** TURN me-relay video, sehingga memakai bandwidth & CPU server. Untuk ruko
> kecil ini wajar; untuk skala besar pertimbangkan coturn di host terpisah.

---

## Deployment dengan Docker (aaPanel)

Repo sudah berisi `Dockerfile`, `docker-compose.yml`, `deploy.sh`, dan workflow GitHub Actions
(`.github/workflows/docker.yml`).

> **Quick start (VPS) — sekali jalan, sisanya tinggal `./deploy.sh`:**
> 1. EmulatorJS **sudah dibake ke image** (tidak perlu unduh apa pun).
> 2. Taruh **BIOS** (+ opsional ROM) ke volume `rentalps-assets` — pilih salah satu:
>    **File Manager aaPanel**, **`node scripts/seed-assets.mjs`**, atau **upload lewat UI**.
> 3. `docker compose up -d` (atau `./deploy.sh`). Buka domain → duduk di TV → game PS1 asli jalan.

### Cara kerja
- **GitHub Actions** (push ke `main`): job `test` (typecheck + unit test) → job `docker`
  build image multi-stage lalu **push ke Docker Hub** sebagai
  `devlover0594/vrental:latest` (+ tag sha).
  - Wajib set secrets repo: **`DOCKERHUB_USERNAME`** (`devlover0594`) dan
    **`DOCKERHUB_TOKEN`** = **Docker Hub access token** (bukan GitHub PAT). Buat di
    hub.docker.com → Account Settings → Security → **New Access Token** (scope Read & Write).
- **Dockerfile multi-stage**: stage *build* memakai Node 22 untuk `npm run build` → `dist/` **dan
  mengunduh serta men-bake EmulatorJS (core `.wasm`/`.data`) ke `/app/emulatorjs`** (MIT, aman dibundel).
  Stage *runtime* berisi `server/`, `dist/`, `emulatorjs/`, dan dependency runtime (express + socket.io).
- **EmulatorJS sudah ada di dalam image** → deployment baru langsung punya emulator, **tanpa unduh lagi**.
  **BIOS + ROM** tetap dari volume `/data/assets` (`ASSETS_DIR`) karena file berhak cipta milik Anda —
  dan hasil upload ROM dari UI ikut awet di sana.

### 1. Isi aset sekali saja (cukup BIOS + ROM) — pilih salah satu

**Opsi A — File Manager aaPanel (paling simpel, tanpa SSH):**
Buka folder `rentalps-assets` di server, lalu:
- taruh BIOS sebagai `bios/scph5501.bin` (nama **huruf kecil**, wajib), dan
- taruh ROM di `roms/` (mis. `Crash Bandicoot 3.cue` + `.bin`, atau `.chd`/`.iso`).

**Opsi B — skrip seed (sekali, via SSH):**
```bash
node scripts/seed-assets.mjs \
  --dest /var/www/rentalps-virtual/rentalps-assets \
  --bios /path/ke/SCPH-5501.BIN \
  --rom  "/path/ke/Crash Bandicoot 3 - Warped.chd"
```
(EmulatorJS tidak perlu di-seed — sudah di image. Skrip otomatis menamai BIOS jadi `scph5501.bin`.)

**Opsi C — upload lewat UI (tanpa sentuh file server):**
Deploy dulu (tanpa ROM pun jalan), lalu buka **Kelola ROM (Admin)** → masukkan password admin →
unggah ROM (muncul otomatis di dropdown) **dan/atau BIOS** (tersimpan sebagai `bios/scph5501.bin`).
Dengan ini Anda bisa mengisi **BIOS + ROM sepenuhnya dari browser** — tanpa SSH/File Manager.

> **Keamanan/legal:** BIOS & ROM adalah konten berhak-cipta milik Anda sendiri — **tidak pernah**
> di-commit ke repo atau di-bake ke image publik. Karena itu CI image hanya berisi EmulatorJS.

### 2. Jalankan via aaPanel → Docker → Compose (编排)

**Cara A — lewat UI aaPanel (disarankan):**
1. **Docker → Compose → Add Compose** (Tambah).
2. **Name**: `rentalps-virtual`. **Path**: `/opt/aaPanel_docker/compose/rentalps` (atau bebas).
3. Tempel isi `docker-compose.yml` ke editor YAML. Ubah:
   - `image:` → `devlover0594/vrental:latest`
   - `CLIENT_ORIGIN:` → domain publik Anda (mis. `https://rentalps.domain_anda.com`)
   - (opsional) isi `TURN_*` bila coturn sudah dipasang.
4. **Save**, lalu klik **Deploy / Up**. Container jalan di port `3001`.
5. Buka tab **Containers** → pastikan status **running** & healthcheck hijau.

> Catatan: folder `./rentalps-assets` pada compose bersifat **relatif ke path compose** tsb.
> Bila ingin lokasi tetap, ganti ke path absolut, mis. `/var/www/rentalps-virtual/rentalps-assets:/data/assets`.

**Cara B — lewat SSH (setara UI):**
```bash
mkdir -p /opt/aaPanel_docker/compose/rentalps/rentalps-assets
cd /opt/aaPanel_docker/compose/rentalps
# simpan docker-compose.yml di sini, lalu:
docker compose pull
docker compose up -d
docker compose logs -f rentalps
curl http://127.0.0.1:3001/api/health
```

**Update cepat** (setelah Actions menerbitkan image baru) — gunakan `deploy.sh` yang sudah ada di repo:
```bash
cd /opt/aaPanel_docker/compose/rentalps   # folder berisi docker-compose.yml + rentalps-assets
chmod +x deploy.sh 2>/dev/null || true
./deploy.sh
```
`deploy.sh` melakukan: `docker compose pull` → `up -d` → `image prune` → cek `/api/health`, dan
memperingatkan bila BIOS/ROM di volume belum ada (TV akan fallback ke simulasi). Bisa dioverride
lewat env: `COMPOSE_DIR`, `SERVICE`, `HEALTH_URL`, `ASSETS_DIR`.

### 3. Reverse proxy Nginx (aaPanel)
Buat site reverse proxy ke `http://127.0.0.1:3001`, aktifkan **WebSocket** untuk `/socket.io/`
(lihat `nginx.conf` sebagai acuan), naikkan `client_max_body_size 4096m;` untuk upload ROM,
dan pasang **SSL Let's Encrypt** (wajib untuk WebRTC).

### Build lokal (opsional, tanpa CI)
```bash
docker build -t rentalps-virtual:local .
docker run --rm -p 3001:3001 -v "$PWD/rentalps-assets:/data/assets" rentalps-virtual:local
```

> **Catatan:** image dibangun untuk `linux/amd64`. Bila VPS Anda ARM, tambahkan platform
> `linux/arm64` pada workflow (`platforms:`) dan `docker buildx --platform`.

