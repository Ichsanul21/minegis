import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, FileJson, FileSpreadsheet, FileText, FileArchive, Upload, Layers } from 'lucide-react';
import { db } from '../lib/db';
import { useApp } from '../lib/context';
import { computeMetrics } from '../lib/metrics';
import {
  exportExcel, exportGeoJSON, exportPDF, exportProjectBundle, exportSHP, importProjectBundle,
} from '../lib/exporters';

export function ExportMenu() {
  const { siteId, village } = useApp();
  const sites = useLiveQuery(() => db.sites.toArray(), []) ?? [];
  const parcels = useLiveQuery(() => db.parcels.toArray(), []) ?? [];
  const targets = useLiveQuery(() => db.targets.toArray(), []) ?? [];
  const documents = useLiveQuery(() => db.documents.toArray(), []) ?? [];
  const issues = useLiveQuery(() => db.issues.toArray(), []) ?? [];
  const versions = useLiveQuery(() => db.datasetVersions.toArray(), []) ?? [];
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);

  const scoped = parcels.filter((p) => !p.archived && (siteId === 'all' || p.siteId === siteId) && (!village || p.village === village));
  const siteLabel = `${siteId === 'all' ? 'Semua site' : sites.find((s) => s.id === siteId)?.name ?? siteId}${village ? ` · ${village}` : ''}`;
  const metrics = useMemo(
    () => computeMetrics({ parcels, sites, targets, documents, issues, versions, siteId, village: village || undefined }),
    [parcels, sites, targets, documents, issues, versions, siteId, village],
  );

  const run = async (label: string, fn: () => void | Promise<void>) => {
    menuRef.current?.removeAttribute('open');
    try {
      setBusy(true);
      await fn();
      setMsg(`${label} siap.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Ekspor gagal.');
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 3500);
    }
  };

  const onBundleImport = async (file: File) => {
    if (!confirm('Impor backup akan mengganti seluruh data lokal. Lanjutkan?')) return;
    await run('Impor backup', () => importProjectBundle(file));
  };

  return (
    <>
    <details className="menu" ref={menuRef} style={{ position: 'relative' }}>
      <summary className="btn btn-ghost" style={{ listStyle: 'none' }}>
        <Download size={15} /> <span className="hide-sm">Ekspor</span>
      </summary>
      <div style={{
        position: 'absolute', right: 0, top: 42, width: 250, background: '#fff',
        border: '1px solid var(--border)', borderRadius: 12, boxShadow: 'var(--shadow-lg)',
        padding: 6, zIndex: 70, display: 'flex', flexDirection: 'column', gap: 2,
      }}>
        <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} disabled={busy} onClick={() => run('GeoJSON', () => exportGeoJSON(scoped))}>
          <FileJson size={15} /> GeoJSON ({scoped.length} persil)
        </button>
        <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} disabled={busy} onClick={() => run('Excel', () => exportExcel(scoped, { metrics, sites }))}>
          <FileSpreadsheet size={15} /> Excel atribut
        </button>
        <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} disabled={busy} onClick={() => run('SHP', () => exportSHP(scoped))}>
          <Layers size={15} /> Shapefile (ZIP)
        </button>
        <button
          className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} disabled={busy}
          onClick={() => run('PDF', () => exportPDF(metrics, siteLabel))}
        >
          <FileText size={15} /> Laporan PDF
        </button>
        <div className="divider" style={{ margin: '6px 0' }} />
        <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} disabled={busy} onClick={() => run('Backup', () => exportProjectBundle())}>
          <FileArchive size={15} /> Backup data (.zip)
        </button>
        <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} disabled={busy} onClick={() => fileRef.current?.click()}>
          <Upload size={15} /> Impor backup data
        </button>
        <input
          ref={fileRef} type="file" accept=".zip" className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onBundleImport(f);
            e.target.value = '';
          }}
        />
      </div>
    </details>
    {msg ? (
      <div role="status" aria-live="polite" style={{
        position: 'fixed', right: 20, bottom: 20, zIndex: 100, background: '#0f172a', color: '#fff',
        padding: '10px 14px', borderRadius: 10, fontSize: 12.5, boxShadow: 'var(--shadow-lg)',
      }}>{msg}</div>
    ) : null}
    </>
  );
}
