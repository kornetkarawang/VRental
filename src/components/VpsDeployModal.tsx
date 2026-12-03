import { X, Copy, Check } from 'lucide-react';
import { useState } from 'react';

interface VpsDeployModalProps {
  open: boolean;
  onClose: () => void;
}

const DEPLOY_COMMANDS = `# 1. Clone / upload ke VPS Ubuntu
cd /var/www/rentalps-virtual

# 2. Install dependency server & build client
npm install
npm run build

# 3. Jalankan backend via PM2
pm2 start ecosystem.config.js --env production
pm2 save && pm2 startup

# 4. Pasang Reverse Proxy Nginx (WebSocket + HTTP)
sudo cp nginx.conf /etc/nginx/sites-available/rentalps-virtual
sudo ln -s /etc/nginx/sites-available/rentalps-virtual /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx`;

export function VpsDeployModal({ open, onClose }: VpsDeployModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(DEPLOY_COMMANDS).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vps-modal-title"
        className="w-full max-w-2xl rounded-2xl bg-[#131722] border border-slate-700 text-slate-100 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 id="vps-modal-title" className="text-lg font-bold tracking-tight text-white">
              Arsitektur & Deploy VPS Ubuntu
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Node.js · Socket.io · WebRTC Signaling · PM2 · Nginx Reverse Proxy
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan VPS"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#1a2030] border border-slate-800">
              <div className="font-semibold text-amber-400 mb-1">Backend & Signaling</div>
              <div className="font-mono text-slate-300 space-y-0.5">
                <div>server/index.js</div>
                <div>server/state.js</div>
                <div>server/package.json</div>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#1a2030] border border-slate-800">
              <div className="font-semibold text-sky-400 mb-1">Client & Infra VPS</div>
              <div className="font-mono text-slate-300 space-y-0.5">
                <div>client/package.json</div>
                <div>ecosystem.config.js (PM2)</div>
                <div>nginx.conf (WebSocket)</div>
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-slate-300">Perintah Deploy Ubuntu 22.04 / 24.04</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 border border-slate-700"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin'}</span>
              </button>
            </div>
            <pre className="p-4 rounded-xl bg-[#0b0e16] border border-slate-800 text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed">
              {DEPLOY_COMMANDS}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
