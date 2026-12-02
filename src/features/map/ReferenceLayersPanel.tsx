import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Layers, Trash2, Upload, X } from 'lucide-react';
import { db, logAudit } from '../../lib/db';
import { useApp } from '../../lib/context';
import { uid } from '../../lib/geo';
import { parseReferenceFile } from '../../lib/importers';
import type { ReferenceLayer } from '../../lib/types';

const COLORS = ['#0f766e', '#1d4ed8', '#b45309', '#6d28d9', '#be123c'];

export function ReferenceLayersPanel({ onClose }: { onClose: () => void }) {
  const { actor, role } = useApp();
  const layers = useLiveQuery(() => db.referenceLayers.toArray(), []) ?? [];
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  const onUpload = async (file: File) => {
    if (file.size > 200 * 1024 * 1024) {
      setMsg('File >200 MB terlalu besar untuk diproses di browser (risiko out of memory). Gunakan pipeline offline/backend.');
      return;
    }
    try {
      const data = await parseReferenceFile(file);
      if (!data.features.length) throw new Error('Layer tidak memiliki fitur.');
      const layer: ReferenceLayer = {
        id: uid('layer-'),
        name: file.name.replace(/\.(geojson|json|shp|zip)$/i, ''),
        kind: 'geojson',
        data,
        visible: true,
        color: COLORS[layers.length % COLORS.length],
        createdAt: new Date().toISOString(),
      };
      await db.referenceLayers.put(layer);
      await logAudit({ actor, role, action: 'layer.upload', entity: 'referenceLayer', entityId: layer.id, detail: layer.name });
      setMsg(`Layer “${layer.name}” ditambahkan.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Gagal membaca layer.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card" role="dialog" aria-modal="true" aria-label="Layer referensi" style={{ width: 520, maxWidth: '94vw', maxHeight: '82vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
        <div className="card-hd">
          <div>
            <div className="card-title">Layer referensi</div>
            <div className="card-sub">GeoJSON / SHP / ZIP — batas desa, IUP, atau kawasan hutan</div>
            <div className="tiny muted" style={{ marginTop: 2 }}>EEST = paket data sumber · RBI = Rupabumi Indonesia 1:50K</div>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup"><X size={16} /></button>
        </div>
        <div style={{ padding: 14, overflow: 'auto' }}>
          {msg ? <div className="alert alert-info" role="status" aria-live="polite" style={{ marginBottom: 10 }}>{msg}</div> : null}
          <div className="row" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-sm" onClick={() => fileRef.current?.click()}><Upload size={13} /> Unggah layer</button>
            <span className="tiny muted">SHP tunggal = geometri saja; ZIP = dengan atribut. Render di mode Esri/OSM.</span>
            <input
              ref={fileRef} type="file" accept=".geojson,.json,.zip,.shp" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ''; }}
            />
          </div>
          {layers.length === 0 ? (
            <div className="empty" style={{ padding: 24 }}>
              <div className="empty-icon"><Layers size={18} /></div>
              Belum ada layer referensi.
            </div>
          ) : layers.map((l) => (
            <div key={l.id} className="row-between" style={{ padding: '9px 0', borderBottom: '1px solid #f1f5f9', gap: 10 }}>
              <label className="row" style={{ gap: 8, flex: 1, cursor: 'pointer', minWidth: 0 }}>
                <input
                  type="checkbox" checked={l.visible}
                  onChange={async (e) => {
                    await db.referenceLayers.update(l.id, { visible: e.target.checked });
                  }}
                />
                <span style={{ width: 10, height: 10, borderRadius: 2, background: l.color, flex: '0 0 auto' }} />
                <span style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.name}</span>
                <span className="tiny muted nowrap">{((l.data as { features?: unknown[] })?.features?.length ?? 0)} fitur</span>
              </label>
              {confirmId === l.id ? (
                <div className="row" style={{ gap: 4 }}>
                  <button className="btn btn-sm btn-danger" onClick={async () => {
                    await db.referenceLayers.delete(l.id);
                    await logAudit({ actor, role, action: 'layer.delete', entity: 'referenceLayer', entityId: l.id, detail: l.name });
                    setConfirmId(null);
                    setMsg(`Layer “${l.name}” dihapus.`);
                  }}>Hapus</button>
                  <button className="btn btn-sm" onClick={() => setConfirmId(null)}>Batal</button>
                </div>
              ) : (
                <button className="btn btn-sm btn-ghost" aria-label={`Hapus ${l.name}`} title={`Hapus ${l.name}`} onClick={() => setConfirmId(l.id)}>
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
