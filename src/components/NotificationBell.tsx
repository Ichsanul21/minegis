import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bell, AlertTriangle, FileWarning, ShieldAlert, Clock, CheckCheck } from 'lucide-react';
import { db, DEFAULT_SETTINGS } from '../lib/db';
import { useApp } from '../lib/context';
import { DOC_RULES } from '../lib/constants';
import { detectInvalidGeometries, detectOverlaps } from '../lib/quality';
import { daysBetween } from '../lib/format';
import type { PageId } from '../lib/types';

interface AlertItem {
  id: string;
  title: string;
  detail: string;
  severity: 'high' | 'medium' | 'low';
  page?: PageId;
  icon: 'stalled' | 'doc' | 'overlap' | 'invalid' | 'stale';
  ids?: string[];
}

const LS_READ = 'minegis.notifRead';

function readIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(LS_READ) ?? '[]') as string[];
  } catch {
    return [];
  }
}

export function NotificationBell() {
  const {
    siteId, setPage, page, setMapPreset, setQualityFocus, setDocsFilter, setFocusDocParcelId,
  } = useApp();
  const parcels = useLiveQuery(() => db.parcels.toArray(), []) ?? [];
  const documents = useLiveQuery(() => db.documents.toArray(), []) ?? [];
  const versions = useLiveQuery(() => db.datasetVersions.toArray(), []) ?? [];
  const settingsRow = useLiveQuery(() => db.settings.get('app'), []);
  const settings = { ...DEFAULT_SETTINGS, ...(settingsRow?.value as object | undefined) };
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<string[]>(readIds);

  useEffect(() => {
    setOpen(false);
  }, [page]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const alerts = useMemo<AlertItem[]>(() => {
    const scoped = parcels.filter((p) => !p.archived && p.status !== 'DIBATALKAN' && (siteId === 'all' || p.siteId === siteId));
    const docsByParcel = new Map<string, Set<string>>();
    for (const d of documents) {
      const set = docsByParcel.get(d.parcelId) ?? new Set<string>();
      set.add(d.type);
      docsByParcel.set(d.parcelId, set);
    }
    const stalled = scoped.filter((p) => p.status !== 'SELESAI' && p.status !== 'PELEPASAN' && p.status !== 'BERMASALAH' && daysBetween(p.updatedAt) > settings.stalledDays);
    const docMissing = scoped.filter((p) => {
      const required = DOC_RULES[p.status];
      const present = docsByParcel.get(p.id) ?? new Set<string>();
      return required.some((t) => !present.has(t));
    });
    const overlaps = detectOverlaps(scoped);
    const invalid = detectInvalidGeometries(scoped);
    const latest = versions
      .filter((v) => v.status === 'published' && (siteId === 'all' || v.siteId === siteId))
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))[0];
    const stale = latest?.publishedAt ? daysBetween(latest.publishedAt) : 999;

    const items: AlertItem[] = [];
    if (stalled.length) items.push({ id: `stalled:${stalled.length}`, title: `${stalled.length} persil tanpa progres`, detail: `Tidak berubah > ${settings.stalledDays} hari`, severity: 'medium', page: 'map', icon: 'stalled', ids: stalled.map((p) => p.id) });
    if (docMissing.length) items.push({ id: `doc:${docMissing.length}`, title: `${docMissing.length} persil kurang dokumen`, detail: 'Dokumen wajib belum lengkap', severity: 'medium', page: 'docs', icon: 'doc', ids: docMissing.map((p) => p.id) });
    if (overlaps.length) items.push({ id: `overlap:${overlaps.length}`, title: `${overlaps.length} tumpang tindih`, detail: 'Periksa kualitas geometri', severity: 'high', page: 'dashboard', icon: 'overlap' });
    if (invalid.length) items.push({ id: `invalid:${invalid.length}`, title: `${invalid.length} geometri tidak valid`, detail: 'Self-intersection terdeteksi', severity: 'high', page: 'dashboard', icon: 'invalid' });
    if (stale > settings.datasetStaleDays) items.push({ id: `stale:${stale}`, title: 'Dataset SHP perlu diperbarui', detail: `Terakhir publish ${stale} hari lalu`, severity: 'low', page: 'shp', icon: 'stale' });
    return items;
  }, [parcels, documents, versions, siteId, settings.stalledDays, settings.datasetStaleDays]);

  const unread = alerts.filter((a) => !read.includes(a.id));

  const markAll = () => {
    const ids = Array.from(new Set([...read, ...alerts.map((a) => a.id)]));
    setRead(ids);
    localStorage.setItem(LS_READ, JSON.stringify(ids));
  };

  const openAlert = (a: AlertItem) => {
    const ids = Array.from(new Set([...read, a.id]));
    setRead(ids);
    localStorage.setItem(LS_READ, JSON.stringify(ids));
    if (a.icon === 'stalled' && a.ids?.length) {
      setMapPreset({ label: a.title, ids: a.ids });
      setPage('map');
    } else if (a.icon === 'doc' && a.ids?.length) {
      setDocsFilter('missing');
      setFocusDocParcelId(a.ids[0]);
      setPage('docs');
    } else if (a.icon === 'overlap' || a.icon === 'invalid') {
      setQualityFocus(a.icon);
      setPage('dashboard');
    } else if (a.page) {
      setPage(a.page);
    }
    setOpen(false);
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        className="btn btn-ghost btn-icon"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifikasi${unread.length ? `, ${unread.length} belum dibaca` : ''}`}
        title="Notifikasi"
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell size={16} />
        {unread.length ? (
          <span style={{
            position: 'absolute', top: 2, right: 2, minWidth: 15, height: 15, borderRadius: 999,
            background: '#b91c1c', color: '#fff', fontSize: 9, fontWeight: 800,
            display: 'grid', placeItems: 'center', padding: '0 3px',
          }}>{unread.length > 9 ? '9+' : unread.length}</span>
        ) : null}
      </button>

      {open ? (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 60 }} onClick={() => setOpen(false)} />
          <div className="card" role="dialog" aria-label="Notifikasi" style={{ position: 'absolute', right: 0, top: 42, width: 330, zIndex: 70, maxHeight: 420, overflow: 'auto' }}>
            <div className="card-hd" style={{ padding: '10px 12px' }}>
              <div>
                <div className="card-title" style={{ fontSize: 12.5 }}>Notifikasi</div>
                <div className="card-sub">{unread.length} belum dibaca</div>
              </div>
              <button className="btn btn-sm btn-ghost" onClick={markAll} aria-label="Tandai semua notifikasi sudah dibaca"><CheckCheck size={13} /> Semua</button>
            </div>
            {alerts.length === 0 ? (
              <div className="empty" style={{ padding: 22 }}>Tidak ada notifikasi.</div>
            ) : alerts.map((a) => {
              const isRead = read.includes(a.id);
              const Icon = a.icon === 'stalled' ? Clock : a.icon === 'doc' ? FileWarning : a.icon === 'invalid' ? ShieldAlert : AlertTriangle;
              return (
                <button
                  key={a.id}
                  onClick={() => openAlert(a)}
                  style={{
                    width: '100%', textAlign: 'left', border: 0, borderBottom: '1px solid #f1f5f9',
                    background: isRead ? 'transparent' : '#f8fafc', padding: '10px 12px',
                    display: 'flex', gap: 9, alignItems: 'flex-start',
                  }}
                >
                  <Icon size={15} color={a.severity === 'high' ? '#b91c1c' : a.severity === 'medium' ? '#b45309' : '#64748b'} style={{ marginTop: 2 }} />
                  <span style={{ flex: 1 }}>
                    <span style={{ display: 'block', fontSize: 12.5, fontWeight: isRead ? 500 : 700 }}>{a.title}</span>
                    <span className="tiny muted">{a.detail}</span>
                  </span>
                  {!isRead ? <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#166534', marginTop: 5 }} /> : null}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
