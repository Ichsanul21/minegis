import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Database, Download, HardDrive, RefreshCw, Save, Upload } from 'lucide-react';
import { DEFAULT_SETTINGS, db, saveSettings } from '../../lib/db';
import { logAudit } from '../../lib/db';
import { useApp } from '../../lib/context';
import { reseed } from '../../lib/seed';
import { exportProjectBundle, importProjectBundle } from '../../lib/exporters';
import type { AppSettings } from '../../lib/types';

export function SettingsPage() {
  const { can, actor, role } = useApp();
  const row = useLiveQuery(() => db.settings.get('app'), []);
  const [form, setForm] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [msg, setMsg] = useState<string | null>(null);
  const [usage, setUsage] = useState<string>('—');
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const saved = { ...DEFAULT_SETTINGS, ...(row?.value as Partial<AppSettings> | undefined) };

  const errors = useMemo(() => {
    const list: string[] = [];
    if (!Number.isFinite(form.stalledDays) || form.stalledDays < 1) list.push('Hari tanpa progres minimal 1.');
    if (!Number.isFinite(form.datasetStaleDays) || form.datasetStaleDays < 1) list.push('Umur dataset minimal 1 hari.');
    if (!Number.isFinite(form.overlapPctWarn) || form.overlapPctWarn < 0 || form.overlapPctWarn > 100) list.push('Peringatan tumpang tindih harus 0–100%.');
    if (!Number.isFinite(form.overlapPctBlock) || form.overlapPctBlock < 0 || form.overlapPctBlock > 100) list.push('Blokir tumpang tindih harus 0–100%.');
    else if (form.overlapPctBlock <= form.overlapPctWarn) list.push('Blokir tumpang tindih harus lebih besar dari peringatan tumpang tindih.');
    return list;
  }, [form]);

  const dirty = (Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]).some((key) => form[key] !== saved[key]);

  useEffect(() => {
    if (row?.value) setForm({ ...DEFAULT_SETTINGS, ...(row.value as Partial<AppSettings>) });
  }, [row]);

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => {
      const used = e.usage ?? 0;
      const quota = e.quota ?? 0;
      setUsage(`${(used / 1_048_576).toFixed(1)} MB dari ${quota ? `${(quota / 1_048_576).toFixed(0)} MB` : 'kuota tidak diketahui'}`);
    }).catch(() => setUsage('tidak tersedia'));
  }, []);

  if (!can('settings.manage')) {
    return <div className="alert alert-info">Hanya Administrator yang dapat mengubah pengaturan.</div>;
  }

  const save = async () => {
    if (errors.length) { setMsg(errors[0]); return; }
    setBusy(true);
    try {
      await saveSettings(form);
      await logAudit({ actor, role, action: 'settings.update', entity: 'settings', detail: 'Pengaturan aplikasi diperbarui' });
      setMsg('Pengaturan tersimpan.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 3500);
    }
  };

  const reset = async () => {
    if (!confirm('Reset seluruh data lokal ke data contoh? Tindakan ini tidak dapat dibatalkan.')) return;
    setResetting(true);
    try {
      await reseed();
      window.location.reload();
    } catch (e) {
      setResetting(false);
      setMsg(e instanceof Error ? `Reset gagal: ${e.message}` : 'Reset gagal.');
    }
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Pengaturan</h1>
          <div className="tiny muted">Ambang batas, penegakan dokumen, dan penyimpanan lokal.</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {!dirty && !errors.length ? <span className="tiny muted">Tidak ada perubahan</span> : null}
          <button className="btn btn-primary" onClick={save} disabled={busy || errors.length > 0 || !dirty}><Save size={14} /> Simpan pengaturan</button>
        </div>
      </div>

      {errors.length ? (
        <div className="alert alert-danger" style={{ marginBottom: 12 }}>
          <div>
            <strong>Periksa pengaturan:</strong>
            <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
              {errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </div>
        </div>
      ) : dirty ? (
        <div className="alert alert-warn" style={{ marginBottom: 12 }}>Ada perubahan yang belum disimpan.</div>
      ) : null}

      {msg ? <div className={`alert ${msg.startsWith('Gagal') ? 'alert-danger' : 'alert-ok'}`} style={{ marginBottom: 12 }} role="status" aria-live="polite">{msg}</div> : null}

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-hd"><div><div className="card-title">Ambang batas & aturan</div><div className="card-sub">Berlaku untuk dashboard, notifikasi, dan validasi</div></div></div>
          <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label className="row-between" style={{ gap: 12 }}>
              <span><strong style={{ fontSize: 12.5 }}>Hari tanpa progres</strong><span className="tiny muted" style={{ display: 'block' }}>Notifikasi jika tidak berubah melebihi nilai ini</span></span>
              <input className="input" type="number" min={1} style={{ width: 90 }} value={form.stalledDays} onChange={(e) => setForm({ ...form, stalledDays: Number(e.target.value) })} aria-label="Ambang hari tanpa progres" />
            </label>
            <label className="row-between" style={{ gap: 12 }}>
              <span><strong style={{ fontSize: 12.5 }}>Umur dataset (hari)</strong><span className="tiny muted" style={{ display: 'block' }}>Peringatan jika SHP belum dipublish</span></span>
              <input className="input" type="number" min={1} style={{ width: 90 }} value={form.datasetStaleDays} onChange={(e) => setForm({ ...form, datasetStaleDays: Number(e.target.value) })} aria-label="Umur dataset dalam hari" />
            </label>
            <div className="grid g2" style={{ gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="tiny muted">Peringatan tumpang tindih (%)</span>
                <input className="input" type="number" min={0} max={100} step="0.1" value={form.overlapPctWarn} onChange={(e) => setForm({ ...form, overlapPctWarn: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="tiny muted">Blokir tumpang tindih (%)</span>
                <input className="input" type="number" min={0} max={100} step="0.1" value={form.overlapPctBlock} onChange={(e) => setForm({ ...form, overlapPctBlock: Number(e.target.value) })} />
              </label>
            </div>
            <label className="row" style={{ gap: 8, fontSize: 12.5 }}>
              <input type="checkbox" checked={form.enforceDocs} onChange={(e) => setForm({ ...form, enforceDocs: e.target.checked })} />
              Wajibkan dokumen terverifikasi sebelum transisi status
            </label>
            <label className="row" style={{ gap: 8, fontSize: 12.5 }}>
              <input type="checkbox" checked={form.targetProration} onChange={(e) => setForm({ ...form, targetProration: e.target.checked })} />
              Target desa diprorata berdasarkan luas
            </label>
          </div>
        </div>

        <div className="card">
          <div className="card-hd"><div><div className="card-title">Data lokal</div><div className="card-sub">Penyimpanan di browser ini</div></div></div>
          <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="alert alert-info" style={{ fontSize: 12 }}>
              <HardDrive size={14} /> {usage}
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-sm" onClick={() => exportProjectBundle()}><Download size={13} /> Backup data</button>
              <button className="btn btn-sm" onClick={() => fileRef.current?.click()}><Upload size={13} /> Impor backup</button>
              <button className="btn btn-sm btn-danger" onClick={reset} disabled={busy || resetting}><RefreshCw size={13} /> Reset data contoh</button>
            </div>
            <input
              ref={fileRef} type="file" accept=".zip" className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f && confirm('Impor backup akan mengganti seluruh data lokal. Lanjutkan?')) {
                  setBusy(true);
                  try { await importProjectBundle(f); setMsg('Backup data diimpor.'); } catch (err) { setMsg(err instanceof Error ? err.message : 'Gagal impor.'); } finally { setBusy(false); }
                }
                e.target.value = '';
              }}
            />
            <div className="tiny muted">
              <Database size={12} style={{ display: 'inline', marginRight: 4 }} />
              Data tersimpan di IndexedDB browser ini. Backup ZIP adalah satu-satunya cara memindahkan data.
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-hd"><div><div className="card-title">Ringkasan sistem</div><div className="card-sub">Batas frontend</div></div></div>
        <div className="card-pad tiny muted" style={{ lineHeight: 1.7 }}>
          <div className="row" style={{ gap: 6 }}><Check size={13} color="#15803d" /> Data persil, dokumen, versi SHP, dan audit tersimpan lokal.</div>
          <div className="row" style={{ gap: 6 }}><Check size={13} color="#15803d" /> Deteksi tumpang tindih, geometri invalid, dan selisih luas berjalan di browser.</div>
          <div className="row" style={{ gap: 6 }}><Check size={13} color="#15803d" /> Backup/restore ZIP tersedia.</div>
          <div style={{ marginTop: 6 }}>Bidang kebun pada data contoh berasal dari SHP <span className="mono">persil_kebun_penajam.zip</span>; bidang lain merupakan estimasi.</div>
          <div style={{ marginTop: 6 }}>Autentikasi aman, multi-user, sinkronisasi, dan notifikasi email memerlukan backend.</div>
        </div>
      </div>

      {resetting ? (
        <div className="modal-backdrop" style={{ zIndex: 120 }}>
          <div className="card card-pad" style={{ textAlign: 'center', minWidth: 280 }}>
            <div style={{ fontWeight: 800, marginBottom: 4 }}>Memuat data contoh…</div>
            <div className="tiny muted">Menyiapkan kecamatan, persil, dokumen, dan layer referensi. Jangan tutup halaman.</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
