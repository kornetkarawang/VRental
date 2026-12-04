import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Cpu, Lock, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import type { GameCatalogItem } from '../game/types';

interface RomAdminModalProps {
  open: boolean;
  onClose: () => void;
  onCatalogChanged?: () => void;
}

const TOKEN_KEY = 'rentalps_admin_password';

interface AdminConfig {
  uploadEnabled: boolean;
  maxRomMb: number;
  maxBiosMb?: number;
  biosExists?: boolean;
}

interface BiosInfo {
  exists: boolean;
  sizeBytes?: number;
  lastModifiedMs?: number;
}

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb < 0.1) return `${Math.round(bytes / 1024)} KB`;
  return `${mb.toFixed(1)} MB`;
}

export function RomAdminModal({ open, onClose, onCatalogChanged }: RomAdminModalProps) {
  const [token, setToken] = useState('');
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [roms, setRoms] = useState<GameCatalogItem[]>([]);
  const [upload, setUpload] = useState<{ name: string; pct: number } | null>(null);
  const [bios, setBios] = useState<BiosInfo | null>(null);
  const [biosUpload, setBiosUpload] = useState<{ name: string; pct: number } | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const biosFileRef = useRef<HTMLInputElement | null>(null);

  const loadList = useCallback(async (tk: string) => {
    const res = await fetch('/api/games');
    if (!res.ok) return;
    const data = (await res.json()) as { games: GameCatalogItem[] };
    setRoms(Array.isArray(data.games) ? data.games : []);
    void tk;
  }, []);

  const loadBios = useCallback(async (tk: string) => {
    if (!tk) return;
    try {
      const res = await fetch('/api/admin/bios', { headers: { 'X-Admin-Token': tk } });
      if (res.ok) setBios((await res.json()) as BiosInfo);
    } catch {
      /* keep whatever config reported */
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const saved = localStorage.getItem(TOKEN_KEY) || '';
    setToken(saved);
    setMsg(null);
    (async () => {
      try {
        const cfg = (await (await fetch('/api/admin/config')).json()) as AdminConfig;
        setConfig(cfg);
        setBios({ exists: Boolean(cfg.biosExists) });
        await loadList(saved);
        await loadBios(saved);
      } catch {
        setConfig({ uploadEnabled: false, maxRomMb: 0, maxBiosMb: 0, biosExists: false });
      }
    })();
  }, [open, loadList, loadBios]);

  const persistToken = (value: string) => {
    setToken(value);
    localStorage.setItem(TOKEN_KEY, value);
  };

  const refresh = async () => {
    try {
      await loadList(token);
      onCatalogChanged?.();
      setMsg({ kind: 'ok', text: 'Daftar ROM dimuat ulang dari server.' });
    } catch {
      setMsg({ kind: 'err', text: 'Gagal memuat daftar ROM.' });
    }
  };

  const handleUpload = (file: File) => {
    if (!token) {
      setMsg({ kind: 'err', text: 'Masukkan password admin terlebih dahulu.' });
      return;
    }
    if (config && !config.uploadEnabled) {
      setMsg({ kind: 'err', text: 'Upload dinonaktifkan di server (ADMIN_TOKEN belum diset).' });
      return;
    }
    setMsg(null);
    setUpload({ name: file.name, pct: 0 });

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/roms');
    xhr.setRequestHeader('X-Admin-Token', token);
    xhr.setRequestHeader('X-Rom-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setUpload({ name: file.name, pct: Math.round((e.loaded / e.total) * 100) });
    };
    xhr.onload = () => {
      setUpload(null);
      if (xhr.status >= 200 && xhr.status < 300) {
        setMsg({ kind: 'ok', text: `ROM "${file.name}" berhasil diunggah.` });
        loadList(token);
        onCatalogChanged?.();
      } else {
        let detail = '';
        try {
          detail = JSON.parse(xhr.responseText).error || '';
        } catch {
          /* ignore */
        }
        setMsg({ kind: 'err', text: `Upload gagal (${xhr.status}). ${detail}` });
      }
    };
    xhr.onerror = () => {
      setUpload(null);
      setMsg({ kind: 'err', text: 'Koneksi upload gagal.' });
    };
    xhr.send(file);
  };

  const handleDelete = async (filename?: string) => {
    if (!filename) return;
    if (!window.confirm(`Hapus ROM "${filename}" dari server?`)) return;
    try {
      const res = await fetch(`/api/admin/roms/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers: { 'X-Admin-Token': token },
      });
      if (res.ok) {
        setMsg({ kind: 'ok', text: `ROM "${filename}" dihapus.` });
        await loadList(token);
        onCatalogChanged?.();
      } else {
        const err = await res.json().catch(() => ({}));
        setMsg({ kind: 'err', text: `Hapus gagal: ${err.error || res.status}` });
      }
    } catch {
      setMsg({ kind: 'err', text: 'Gagal menghubungi server.' });
    }
  };

  const handleBiosUpload = (file: File) => {
    if (!token) {
      setMsg({ kind: 'err', text: 'Masukkan password admin terlebih dahulu.' });
      return;
    }
    setMsg(null);
    setBiosUpload({ name: file.name, pct: 0 });

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/admin/bios');
    xhr.setRequestHeader('X-Admin-Token', token);
    xhr.setRequestHeader('X-Rom-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setBiosUpload({ name: file.name, pct: Math.round((e.loaded / e.total) * 100) });
    };
    xhr.onload = () => {
      setBiosUpload(null);
      if (xhr.status >= 200 && xhr.status < 300) {
        let size = file.size;
        try {
          size = JSON.parse(xhr.responseText).sizeBytes ?? file.size;
        } catch {
          /* ignore */
        }
        setBios({ exists: true, sizeBytes: size, lastModifiedMs: Date.now() });
        setConfig((c) => (c ? { ...c, biosExists: true } : c));
        setMsg({ kind: 'ok', text: 'BIOS tersimpan sebagai scph5501.bin. Pemain perlu "Ganti Game" atau reload agar BIOS dipakai.' });
      } else {
        let detail = '';
        try {
          detail = JSON.parse(xhr.responseText).error || '';
        } catch {
          /* ignore */
        }
        setMsg({ kind: 'err', text: `Upload BIOS gagal (${xhr.status}). ${detail}` });
      }
    };
    xhr.onerror = () => {
      setBiosUpload(null);
      setMsg({ kind: 'err', text: 'Koneksi upload BIOS gagal.' });
    };
    xhr.send(file);
  };

  const handleBiosDelete = async () => {
    if (!token) {
      setMsg({ kind: 'err', text: 'Masukkan password admin terlebih dahulu.' });
      return;
    }
    if (!window.confirm('Hapus BIOS (scph5501.bin) dari server? Game PS1 tidak akan bisa boot tanpa BIOS.')) return;
    try {
      const res = await fetch('/api/admin/bios', {
        method: 'DELETE',
        headers: { 'X-Admin-Token': token },
      });
      if (res.ok) {
        setBios({ exists: false });
        setConfig((c) => (c ? { ...c, biosExists: false } : c));
        setMsg({ kind: 'ok', text: 'BIOS dihapus dari server.' });
      } else {
        const err = await res.json().catch(() => ({}));
        setMsg({ kind: 'err', text: `Hapus BIOS gagal: ${err.error || res.status}` });
      }
    } catch {
      setMsg({ kind: 'err', text: 'Gagal menghubungi server.' });
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/78 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rom-admin-title"
        className="w-full max-w-2xl max-h-[88vh] overflow-hidden rounded-2xl bg-[#131722] border border-slate-700 text-slate-100 shadow-2xl flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-400" />
            <div>
              <h2 id="rom-admin-title" className="text-lg font-bold text-white leading-tight">
                Kelola ROM (Admin)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Unggah &amp; hapus ROM langsung ke folder server — muncul otomatis di dropdown semua pemain.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Token */}
          <div className="space-y-1.5">
            <label htmlFor="admin-token" className="block text-xs font-medium text-slate-300">
              Password Admin
            </label>
            <input
              id="admin-token"
              type="password"
              value={token}
              onChange={(e) => persistToken(e.target.value)}
              placeholder="Masukkan password admin"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0c1018] border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            {config && !config.uploadEnabled && (
              <p className="text-[11px] text-rose-400">
                Upload sedang dinonaktifkan di server.
              </p>
            )}
            {config?.uploadEnabled && (
              <p className="text-[11px] text-slate-400">
                Ukuran maksimum per file: <span className="text-slate-200 font-medium">{config.maxRomMb} MB</span>.
              </p>
            )}
          </div>

          {/* Upload zone */}
          <div className="rounded-xl border border-dashed border-slate-600 bg-[#0f131d]/60 p-5 text-center space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept=".chd,.cue,.bin,.iso,.pbp,.gb,.gbc,.gba,.nes,.sfc,.smc,.n64,.z64,.v64,.md,.gen,.sms,.gg,.pce"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload(f);
                e.target.value = '';
              }}
            />
            {upload ? (
              <div className="space-y-2">
                <div className="text-sm text-white truncate">{upload.name}</div>
                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-amber-500 transition-[width] duration-150" style={{ width: `${upload.pct}%` }} />
                </div>
                <div className="text-xs text-slate-400 tabular-nums">{upload.pct}%</div>
              </div>
            ) : (
              <>
                <Upload className="w-6 h-6 text-amber-400 mx-auto" />
                <div className="text-sm text-slate-300">Pilih file ROM untuk diunggah ke server</div>
                <button
                  type="button"
                  disabled={Boolean(upload)}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" /> Unggah ROM
                </button>
              </>
            )}
          </div>

          {/* BIOS */}
          <div className="rounded-xl border border-slate-700 bg-[#0f131d]/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-sky-400" />
                <div>
                  <div className="text-sm font-semibold text-white">BIOS PS1 (scph5501.bin)</div>
                  <div className="text-[11px] text-slate-400">
                    {bios?.exists
                      ? `Terpasang · ${formatSize(bios.sizeBytes)}${bios.lastModifiedMs ? ` · ${new Date(bios.lastModifiedMs).toLocaleString()}` : ''}`
                      : 'Belum ada BIOS — game PS1 tidak bisa boot'}
                  </div>
                </div>
              </div>
              <span
                className={`text-[11px] font-medium px-2 py-1 rounded-full shrink-0 ${
                  bios?.exists
                    ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-700/50'
                    : 'bg-amber-950/50 text-amber-300 border border-amber-700/50'
                }`}
              >
                {bios?.exists ? 'OK' : 'Belum ada'}
              </span>
            </div>

            <input
              ref={biosFileRef}
              type="file"
              accept=".bin,.rom,.dat,.md,.img,.exe,.scph"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleBiosUpload(f);
                e.target.value = '';
              }}
            />
            {biosUpload ? (
              <div className="space-y-2">
                <div className="text-xs text-white truncate">{biosUpload.name}</div>
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-sky-500 transition-[width] duration-150" style={{ width: `${biosUpload.pct}%` }} />
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">{biosUpload.pct}%</div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(biosUpload)}
                  onClick={() => biosFileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" /> {bios?.exists ? 'Ganti BIOS' : 'Unggah BIOS'}
                </button>
                {bios?.exists && (
                  <button
                    type="button"
                    onClick={handleBiosDelete}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white text-xs font-medium border border-slate-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus
                  </button>
                )}
                {config?.maxBiosMb ? (
                  <span className="text-[11px] text-slate-500 ml-auto">maks {config.maxBiosMb} MB</span>
                ) : null}
              </div>
            )}
          </div>

          {/* Message */}
          {msg && (
            <div
              className={`flex items-start gap-2 text-xs rounded-xl px-3.5 py-2.5 border ${
                msg.kind === 'ok'
                  ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                  : 'bg-rose-950/50 border-rose-700/60 text-rose-200'
              }`}
            >
              {msg.kind === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{msg.text}</span>
            </div>
          )}

          {/* ROM list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">ROM di server ({roms.length})</h3>
              <button
                type="button"
                onClick={refresh}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Muat ulang
              </button>
            </div>
            {roms.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center border border-slate-800 rounded-xl">
                Belum ada ROM terdeteksi. Unggah file .chd/.bin/.iso (PS1) atau format lain yang didukung.
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {roms.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#1a2030] border border-slate-800">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{r.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {r.core?.toUpperCase() || 'PSX'} · {formatSize(r.sizeBytes)} · {r.filename}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(r.filename)}
                      aria-label={`Hapus ${r.filename}`}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
