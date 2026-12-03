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

1. Siapkan folder `public/` di root proyek:
   ```bash
   mkdir -p public/bios public/roms public/emulatorjs
   ```
2. Salin file BIOS PS1 legal milik Anda ke:
   - `public/bios/scph5501.bin`
3. Salin 4 file game PS1 format `.chd` ke:
   - `public/roms/tekken3.chd`
   - `public/roms/ctr.chd`
   - `public/roms/winning_eleven.chd`
   - `public/roms/bishibashi.chd`
4. Salin folder `data/` milik [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) ke `public/emulatorjs/data/` (sehingga `/emulatorjs/data/loader.js` tersedia lokal tanpa bergantung CDN eksternal).

> **Catatan:** Apabila file `.chd` atau `scph5501.bin` belum tersedia di server, `PS1Machine` tetap menjalankan sekuens boot PS1 `SCPH-5501` dan mode simulasi interaktif bawaan di layar TV 3D tanpa error 404.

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

# Pastikan file public/bios/scph5501.bin, public/roms/*.chd,
# dan public/emulatorjs/data/ sudah disalin ke server sebelum build
npm install
npm run build
```
Perintah `npm run build` akan mem-bundle aplikasi frontend ke folder `dist/` sekaligus menyalin isi `public/` (`bios/`, `roms/`, `emulatorjs/`) ke `dist/`.

### 3. Jalankan Backend Node.js dengan PM2
Sesuaikan `CLIENT_ORIGIN` pada `ecosystem.config.js` dengan domain Anda, lalu jalankan:
```bash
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
