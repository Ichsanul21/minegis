import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { History, Search } from 'lucide-react';
import { db } from '../../lib/db';
import { ROLE_DEFS } from '../../lib/constants';
import { fmtDateTime } from '../../lib/format';
import { EmptyState } from '../../components/ui';

const ACTION_LABELS: Record<string, string> = {
  'dataset.publish': 'Publish dataset',
  'dataset.rollback': 'Rollback dataset',
  'dataset.upload': 'Unggah dataset',
  'document.approve': 'Setujui dokumen',
  'document.verify': 'Verifikasi dokumen',
  'document.upload': 'Unggah dokumen',
  'geometry.update': 'Ubah geometri',
  'geometry.restore': 'Restore geometri',
  'parcel.edit': 'Ubah atribut persil',
  'parcel.import.eest': 'Import persil EEST/RBI',
  'layer.upload': 'Unggah layer referensi',
  'layer.delete': 'Hapus layer referensi',
  'user.create': 'Tambah pengguna',
  'user.update': 'Ubah pengguna',
  'settings.update': 'Ubah pengaturan',
  'report.export': 'Ekspor laporan',
};

export function AuditPage() {
  const entries = useLiveQuery(() => db.audit.orderBy('at').reverse().limit(500).toArray(), []) ?? [];
  const [q, setQ] = useState('');
  const [action, setAction] = useState('all');

  const actions = useMemo(() => Array.from(new Set(entries.map((e) => e.action))).sort(), [entries]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return entries.filter((e) => {
      if (action !== 'all' && e.action !== action) return false;
      if (!s) return true;
      return [e.actor, e.action, e.entity, e.detail, e.entityId].some((v) => (v ?? '').toLowerCase().includes(s));
    });
  }, [entries, q, action]);

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Riwayat Aktivitas</h1>
          <div className="tiny muted">Jejak perubahan data pada perangkat ini · {entries.length} aktivitas terbaru.</div>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <div className="search">
            <Search size={14} />
            <input className="input" placeholder="Cari aktivitas…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="select" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter jenis aksi">
            <option value="all">Semua aksi</option>
            {actions.map((a) => <option key={a} value={a}>{ACTION_LABELS[a] ?? a}</option>)}
          </select>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Aktor</th>
                <th>Peran</th>
                <th>Aksi</th>
                <th>Entitas</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.id}>
                  <td className="tiny muted nowrap">{fmtDateTime(e.at)}</td>
                  <td style={{ fontWeight: 600 }}>{e.actor}</td>
                  <td><span className="badge">{ROLE_DEFS[e.role]?.short ?? e.role}</span></td>
                  <td className="mono">{ACTION_LABELS[e.action] ?? e.action}</td>
                  <td className="tiny muted">{e.entity}{e.entityId ? <span className="mono"> · {e.entityId.slice(0, 14)}</span> : null}</td>
                  <td className="tiny">{e.detail ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 ? <EmptyState icon={<History size={18} />} title="Tidak ada aktivitas" hint="Perubahan data akan muncul di sini." /> : null}
        </div>
      </div>
    </div>
  );
}
