import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Clock, FileWarning,
  Gauge as GaugeIcon, MapPin, Target as TargetIcon, TrendingUp, ShieldAlert, X,
} from 'lucide-react';
import { db, DEFAULT_SETTINGS } from '../../lib/db';
import { useApp } from '../../lib/context';
import { computeMetrics } from '../../lib/metrics';
import { fmtDate, fmtHa, fmtInt, fmtPct, relativeDays } from '../../lib/format';
import { KpiCard, ProgressBar, SectionHeader, Donut, SCurve, LegendDot, StatusChip, EmptyState } from '../../components/ui';
import { STATUSES, STATUS_MAP } from '../../lib/constants';
import { DashboardMap } from './DashboardMap';

export function DashboardPage() {
  const {
    siteId, setSiteId, setPage, setFocusParcelId, village, setVillage,
    setMapPreset, qualityFocus, setQualityFocus, setSearch,
  } = useApp();
  const sites = useLiveQuery(() => db.sites.orderBy('name').toArray(), []) ?? [];
  const parcels = useLiveQuery(() => db.parcels.toArray(), []);
  const targets = useLiveQuery(() => db.targets.toArray(), []) ?? [];
  const documents = useLiveQuery(() => db.documents.toArray(), []) ?? [];
  const issues = useLiveQuery(() => db.issues.toArray(), []) ?? [];
  const versions = useLiveQuery(() => db.datasetVersions.toArray(), []) ?? [];
  const audit = useLiveQuery(() => db.audit.orderBy('at').reverse().limit(6).toArray(), []) ?? [];
  const settingsRow = useLiveQuery(() => db.settings.get('app'), []);
  const settings = { ...DEFAULT_SETTINGS, ...(settingsRow?.value as Partial<typeof DEFAULT_SETTINGS> | undefined) };
  const [qualityOpen, setQualityOpen] = useState(false);

  useEffect(() => {
    if (village && parcels && !parcels.some((p) => p.village === village && (siteId === 'all' || p.siteId === siteId))) {
      setVillage('');
    }
  }, [village, parcels, siteId, setVillage]);

  useEffect(() => {
    if (!qualityFocus) return;
    setQualityOpen(true);
    setQualityFocus(null);
  }, [qualityFocus, setQualityFocus]);

  useEffect(() => {
    if (!qualityOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setQualityOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [qualityOpen]);

  const villageOptions = useMemo(() => {
    if (!parcels) return [];
    const set = new Set(parcels.filter((p) => !p.archived && (siteId === 'all' || p.siteId === siteId)).map((p) => p.village));
    return Array.from(set).sort();
  }, [parcels, siteId]);

  const metrics = useMemo(() => {
    if (!parcels) return null;
    return computeMetrics({
      parcels, sites, targets, documents, issues, versions, siteId,
      village: village || undefined,
      stalledDays: settings.stalledDays,
    });
  }, [parcels, sites, targets, documents, issues, versions, siteId, village, settings.stalledDays]);

  if (!metrics) {
    return <div className="card card-pad muted">Memuat data…</div>;
  }

  const siteLabel = siteId === 'all' ? 'Semua site' : sites.find((s) => s.id === siteId)?.name ?? siteId;
  const mapParcels = (parcels ?? []).filter((p) => !p.archived && p.status !== 'DIBATALKAN' && (siteId === 'all' || p.siteId === siteId));
  const active = metrics.byStatus.reduce((s, x) => s + x.count, 0);
  const openPreset = (label: string, ids: string[]) => {
    setMapPreset({ label, ids });
    setSearch('');
    setPage('map');
  };
  const scopedParcels = (parcels ?? []).filter((p) => (
    !p.archived && p.status !== 'DIBATALKAN'
    && (siteId === 'all' || p.siteId === siteId)
    && (!village || p.village === village)
  ));

  const aging = [
    { label: '30–60 hari', n: metrics.stalled.filter((p) => {
      const d = (Date.now() - new Date(p.updatedAt).getTime()) / 86400000; return d >= 30 && d < 60;
    }).length, color: '#f59e0b' },
    { label: '60–90 hari', n: metrics.stalled.filter((p) => {
      const d = (Date.now() - new Date(p.updatedAt).getTime()) / 86400000; return d >= 60 && d < 90;
    }).length, color: '#ea580c' },
    { label: '> 90 hari', n: metrics.stalled.filter((p) => {
      const d = (Date.now() - new Date(p.updatedAt).getTime()) / 86400000; return d >= 90;
    }).length, color: '#b91c1c' },
  ];
  const maxAging = Math.max(...aging.map((a) => a.n), 1);

  const exceptionIds = new Set<string>();
  const addParcel = (p: { id: string }) => exceptionIds.add(p.id);
  metrics.stalled.forEach(addParcel);
  metrics.docMissing.forEach((x) => addParcel(x.parcel));
  metrics.areaMismatch.forEach(addParcel);
  metrics.disputes.forEach(addParcel);
  metrics.invalidGeometry.forEach(addParcel);
  metrics.outsideSite.forEach(addParcel);
  metrics.slivers.forEach(addParcel);
  metrics.overlaps.forEach((o) => { addParcel(o.a); addParcel(o.b); });
  metrics.duplicateGeometry.forEach((o) => { addParcel(o.a); addParcel(o.b); });

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Progres Akuisisi</h1>
          <div className="tiny muted" style={{ marginTop: 2 }}>
            {siteLabel}{village ? ` · ${village}` : ''} &middot; Periode 2026 &middot; {metrics.freshness.version ? `SHP v${metrics.freshness.version.versionNo}` : 'belum ada SHP'} &middot;{' '}
            {fmtDate(metrics.freshness.publishedAt)} &middot; dokumen {fmtPct(metrics.docCompleteness, 0)} terunggah
          </div>
        </div>
        <div className="row tiny muted" style={{ gap: 8 }}>
          {villageOptions.length ? (
            <select className="select" value={village} onChange={(e) => setVillage(e.target.value)} aria-label="Filter desa" style={{ height: 32, fontSize: 12 }}>
              <option value="">Semua desa</option>
              {villageOptions.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          ) : null}
          <Clock size={13} /> Diperbarui {relativeDays(metrics.freshness.publishedAt)}
        </div>
      </div>

      <div className="grid g6" style={{ marginTop: 14 }}>
        <KpiCard
          label="Target luas" icon={<TargetIcon size={13} />}
          value={fmtHa(metrics.targetArea)}
          foot={metrics.targetProrated ? 'Target prorata desa' : 'Rencana 2026'}
          spark={metrics.sCurve.map((d) => d.plan)}
        />
        <KpiCard
          label="Realisasi" icon={<TrendingUp size={13} />}
          value={fmtHa(metrics.realizedArea)}
          foot="akumulasi s.d. hari ini"
          accent="var(--primary)"
          spark={metrics.sCurve.map((d) => d.actual)}
        />
        <KpiCard
          label="Capaian" icon={<GaugeIcon size={13} />}
          value={fmtPct(metrics.pct)}
          foot={`progres rata-rata ${fmtPct(metrics.progressAvg, 0)}`}
          accent={metrics.pct >= 60 ? 'var(--primary)' : 'var(--accent)'}
        />
        <KpiCard
          label="Selisih target" icon={metrics.variance >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
          value={fmtHa(metrics.variance, 1)}
          foot={metrics.variance >= 0 ? 'melampaui rencana' : 'tertinggal dari rencana'}
          accent={metrics.variance >= 0 ? 'var(--primary)' : 'var(--danger)'}
        />
        <KpiCard
          label="Persil selesai" icon={<CheckCircle2 size={13} />}
          value={`${fmtInt(metrics.doneCount)}/${fmtInt(metrics.totalCount)}`}
          foot={`${fmtPct(metrics.totalCount ? (metrics.doneCount / metrics.totalCount) * 100 : 0, 0)} dari total`}
        />
        <KpiCard
          label="Persil tanpa progres" icon={<AlertTriangle size={13} />}
          value={fmtInt(metrics.stalled.length)}
          foot={`${metrics.docMissing.length} persil kurang dok.`}
          accent={metrics.stalled.length ? 'var(--warning)' : undefined}
        />
      </div>

      <div className="card" style={{ marginTop: 14, padding: '11px 14px', display: 'flex', gap: 10, alignItems: 'center' }}>
        <span className="badge" style={{ background: '#ecfdf3', color: '#166534', borderColor: '#bbf7d0' }}>Ringkasan</span>
        <span style={{ fontSize: 12.5 }}>
          Capaian <strong>{fmtPct(metrics.pct)}</strong>, {metrics.variance < 0 ? 'tertinggal' : 'melampaui'}{' '}
          <strong>{fmtHa(Math.abs(metrics.variance))}</strong> dari rencana. {metrics.stalled.length} persil tanpa progres,{' '}
          {metrics.docMissing.length} persil kekurangan dokumen, {metrics.overlaps.length} tumpang tindih, {metrics.disputes.length} sengketa.        </span>
      </div>

      <div style={{ marginTop: 14 }}>
        <DashboardMap
          parcels={mapParcels}
          sites={sites}
          siteId={siteId}
        />
      </div>

      <div className="grid g6" style={{ marginTop: 14 }}>
        <div className="card span4">
          <div className="card-hd chart-hd">
            <div>
              <div className="card-title">Kurva S — rencana vs realisasi</div>
              <div className="card-sub">Kumulatif luas terbebas (pelepasan + selesai)</div>
            </div>
            <div className="row tiny muted">
              <span style={{ width: 16, height: 0, borderTop: '2px dashed #94a3b8' }} /> Rencana
              <span style={{ width: 16, height: 0, borderTop: '2px solid #166534', marginLeft: 8 }} /> Realisasi
            </div>
          </div>
          <div style={{ padding: '10px 12px 6px' }}>
            <SCurve data={metrics.sCurve} height={252} />
          </div>
        </div>

        <div className="card span2">
          <div className="card-hd">
            <div>
              <div className="card-title">Sebaran status</div>
              <div className="card-sub">{fmtInt(active)} persil aktif</div>
            </div>
          </div>
          <div className="card-pad row donut-row" style={{ gap: 12, alignItems: 'center' }}>
            <Donut
              data={metrics.byStatus.map((s) => ({ status: s.status, count: s.count }))}
              size={148}
              thickness={16}
              onSelect={(status) => openPreset(
                STATUS_MAP[status].label,
                scopedParcels.filter((p) => p.status === status).map((p) => p.id),
              )}
            />
            <div className="donut-legend" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
              {metrics.byStatus.filter((s) => s.count > 0).map((s) => (
                <LegendDot
                  key={s.status}
                  color={STATUS_MAP[s.status].color}
                  label={STATUS_MAP[s.status].short}
                  value={fmtInt(s.count)}
                  onClick={() => openPreset(
                    STATUS_MAP[s.status].label,
                    scopedParcels.filter((p) => p.status === s.status).map((p) => p.id),
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid g6" style={{ marginTop: 14 }}>
        <div className="card span4">
          <div className="card-hd">
            <div>
              <div className="card-title">Progres per site</div>
              <div className="card-sub">Realisasi terhadap target 2026</div>
            </div>
            <span className="tiny muted">{metrics.bySite.length} site</span>
          </div>
          <div className="table-wrap" style={{ maxHeight: 320 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Site</th>
                  <th style={{ textAlign: 'right' }}>Luas</th>
                  <th style={{ textAlign: 'right' }}>Realisasi</th>
                  <th style={{ minWidth: 150 }}>Capaian</th>
                  <th style={{ textAlign: 'right' }}>Persil</th>
                </tr>
              </thead>
              <tbody>
                {metrics.bySite.map((s) => (
                  <tr
                    key={s.site.id}
                    tabIndex={0}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSiteId(s.site.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSiteId(s.site.id); } }}
                  >
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.site.name}</div>
                      <div className="tiny muted">{s.site.code}</div>
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>{fmtHa(s.totalArea, 1)}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{fmtHa(s.realizedArea, 1)}</td>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <div style={{ flex: 1 }}><ProgressBar value={s.pct} /></div>
                        <span className="num tiny" style={{ width: 42, textAlign: 'right', fontWeight: 600 }}>{fmtPct(s.pct, 1)}</span>
                      </div>
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>{s.doneCount}/{s.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card span2">
          <div className="card-hd">
            <div>
              <div className="card-title">Pengecualian</div>
              <div className="card-sub">Perlu perhatian</div>
            </div>
            <span className="badge" style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }} title="Jumlah persil unik yang masuk salah satu kategori">
              {exceptionIds.size}
            </span>
          </div>
          <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button className="row-between" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => openPreset('Persil tanpa progres', metrics.stalled.map((p) => p.id))} disabled={!metrics.stalled.length}>
              <span className="row tiny"><Clock size={14} color="#b45309" /> Tanpa progres &gt; {settings.stalledDays} hari</span>
              <strong className="num">{metrics.stalled.length}</strong>
            </button>
            <button className="row-between" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => openPreset('Dokumen kurang', metrics.docMissing.map((x) => x.parcel.id))} disabled={!metrics.docMissing.length}>
              <span className="row tiny"><FileWarning size={14} color="#b45309" /> Dokumen wajib kurang</span>
              <strong className="num">{metrics.docMissing.length}</strong>
            </button>
            <button className="row-between" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => openPreset('Selisih luas', metrics.areaMismatch.map((p) => p.id))} disabled={!metrics.areaMismatch.length}>
              <span className="row tiny"><AlertTriangle size={14} color="#b45309" /> Selisih luas &gt; 5%</span>
              <strong className="num">{metrics.areaMismatch.length}</strong>
            </button>
            <button className="row-between" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => openPreset('Sengketa', metrics.disputes.map((p) => p.id))} disabled={!metrics.disputes.length}>
              <span className="row tiny"><MapPin size={14} color="#b91c1c" /> Sengketa</span>
              <strong className="num">{metrics.disputes.length}</strong>
            </button>
            <button className="row-between" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => setQualityOpen(true)}>
              <span className="row tiny"><AlertTriangle size={14} color="#b91c1c" /> Tumpang tindih</span>
              <strong className="num">{metrics.overlaps.length}</strong>
            </button>
            <button className="row-between" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => setQualityOpen(true)}>
              <span className="row tiny"><ShieldAlert size={14} color="#b45309" /> Geometri tidak valid</span>
              <strong className="num">{metrics.invalidGeometry.length}</strong>
            </button>
            <button className="row-between" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => setQualityOpen(true)}>
              <span className="row tiny"><ShieldAlert size={14} color="#b45309" /> Di luar site / bidang kecil</span>
              <strong className="num">{metrics.outsideSite.length + metrics.slivers.length}</strong>
            </button>
            <button className="row-between" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => setQualityOpen(true)}>
              <span className="row tiny"><AlertTriangle size={14} color="#b91c1c" /> Duplikat geometri</span>
              <strong className="num">{metrics.duplicateGeometry.length}</strong>
            </button>
            <div className="row-between tiny" style={{ marginTop: 4 }}>
              <span className="muted">Skor kualitas data</span>
              <strong>{fmtPct(metrics.dataQualityScore, 0)}</strong>
            </div>
            <div className="divider" style={{ margin: '4px 0' }} />
            <div className="tiny muted" style={{ fontWeight: 600, marginBottom: 2 }}>Umur tanpa progres</div>
            {aging.map((a) => (
              <div key={a.label} className="row" style={{ gap: 8 }}>
                <span className="tiny muted" style={{ width: 66 }}>{a.label}</span>
                <div style={{ flex: 1 }}><ProgressBar value={(a.n / maxAging) * 100} color={a.color} height={5} /></div>
                <span className="num tiny" style={{ width: 20, textAlign: 'right' }}>{a.n}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid g6" style={{ marginTop: 14 }}>
        <div className="card span2">
          <div className="card-hd">
            <div>
              <div className="card-title">Kelengkapan dokumen</div>
              <div className="card-sub">Dokumen wajib terunggah per tahap</div>
            </div>
          </div>
          <div className="card-pad">
            <div className="row" style={{ gap: 14 }}>
              <div style={{ position: 'relative', width: 86, height: 86 }}>
                <svg width="86" height="86" viewBox="0 0 86 86" className="ring" role="img" aria-label={`Kelengkapan dokumen ${fmtPct(metrics.docCompleteness, 0)}`}>
                  <title>{`${metrics.docMissing.length} persil masih kurang dokumen wajib`}</title>
                  <circle cx="43" cy="43" r="36" className="bg" strokeWidth="7" />
                  <circle
                    cx="43" cy="43" r="36" className="fg" strokeWidth="7"
                    strokeDasharray={`${(metrics.docCompleteness / 100) * 226} 226`}
                  />
                </svg>
                <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 16, fontWeight: 800 }}>
                  {fmtPct(metrics.docCompleteness, 0)}
                </div>
              </div>
              <div className="tiny muted">
                <div style={{ color: 'var(--text)', fontWeight: 700, fontSize: 13 }}>{metrics.docMissing.length} persil</div>
                kekurangan dokumen wajib.
                <div style={{ marginTop: 6 }}>
                  <button className="btn btn-sm" onClick={() => setPage('docs')}>Kelola dokumen</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="card span4">
          <div className="card-hd">
            <div>
              <div className="card-title">Aktivitas terbaru</div>
              <div className="card-sub">Jejak perubahan data</div>
            </div>
            <button className="btn btn-sm btn-ghost" onClick={() => setPage('audit')}>Lihat semua</button>
          </div>
          <div style={{ padding: '4px 0' }}>
            {audit.length === 0 ? (
              <EmptyState title="Belum ada aktivitas" hint="Perubahan data akan tercatat di sini." />
            ) : audit.map((a) => (
              <div key={a.id} className="row" style={{ padding: '9px 16px', borderBottom: '1px solid #f1f5f9', gap: 10 }}>
                <div className="avatar">{(a.actor ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('')}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>{a.actor}</div>
                  <div className="tiny muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {a.detail ?? a.action}
                  </div>
                </div>
                <span className="tiny muted nowrap">{relativeDays(a.at)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="tiny muted" style={{ marginTop: 12, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        {STATUSES.filter((s) => s.key !== 'DIBATALKAN').map((s) => (
          <span key={s.key} className="row" style={{ gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: s.color }} /> {s.label}
          </span>
        ))}
      </div>

      {qualityOpen ? (
        <div className="modal-backdrop" onClick={() => setQualityOpen(false)}>
          <div
            className="card"
            role="dialog"
            aria-modal="true"
            aria-label="Kualitas data"
            style={{ width: 680, maxWidth: '94vw', maxHeight: '82vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-hd">
              <div>
                <div className="card-title">Kualitas data</div>
                <div className="card-sub">Tumpang tindih geometri dan indikasi geometri tidak valid</div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setQualityOpen(false)} aria-label="Tutup"><X size={16} /></button>
            </div>
            <div style={{ overflow: 'auto', padding: 14 }}>
              <SectionHeader
                title={`Tumpang tindih (${metrics.overlaps.length})`}
                sub="Pasangan bidang yang saling beririsan; dihitung dari geometri tersimpan."
              />
              {metrics.overlaps.length === 0 ? (
                <div className="tiny muted" style={{ paddingBottom: 12 }}>Tidak ada tumpang tindih terdeteksi.</div>
              ) : metrics.overlaps.map((o, i) => (
                <div key={`${o.a.id}-${o.b.id}-${i}`} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', gap: 12 }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{o.a.code} ↔ {o.b.code}</div>
                    <div className="tiny muted">{o.a.village} / {o.b.village} · {fmtHa(o.area)} · {fmtPct(o.pct)} dari bidang terkecil</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => { setFocusParcelId(o.a.id); setPage('map'); setQualityOpen(false); }}>Peta</button>
                </div>
              ))}

              <div style={{ height: 14 }} />
              <SectionHeader
                title={`Geometri tidak valid (${metrics.invalidGeometry.length})`}
                sub="Indikasi self-intersection; perlu koreksi geometri di sumber."
              />
              {metrics.invalidGeometry.length === 0 ? (
                <div className="tiny muted">Tidak ada geometri tidak valid.</div>
              ) : metrics.invalidGeometry.map((p) => (
                <div key={p.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', gap: 12 }}>
                  <div>
                    <div className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{p.code}</div>
                    <div className="tiny muted">{p.ownerName} · {p.village} · {p.geomSource}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => { setFocusParcelId(p.id); setPage('map'); setQualityOpen(false); }}>Peta</button>
                </div>
              ))}

              <div style={{ height: 14 }} />
              <SectionHeader
                title={`Di luar batas site (${metrics.outsideSite.length})`}
                sub="Sebagian geometri berada di luar boundary site."
              />
              {metrics.outsideSite.length === 0 ? (
                <div className="tiny muted">Semua bidang berada di dalam site.</div>
              ) : metrics.outsideSite.map((p) => (
                <div key={p.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', gap: 12 }}>
                  <div>
                    <div className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{p.code}</div>
                    <div className="tiny muted">{p.ownerName} · {p.village}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => { setFocusParcelId(p.id); setPage('map'); setQualityOpen(false); }}>Peta</button>
                </div>
              ))}

              <div style={{ height: 14 }} />
              <SectionHeader
                title={`Bidang sangat kecil (<100 m²) (${metrics.slivers.length})`}
                sub="Bidang sangat kecil; periksa apakah perlu digabung atau dihapus."
              />
              {metrics.slivers.length === 0 ? (
                <div className="tiny muted">Tidak ada bidang sangat kecil.</div>
              ) : metrics.slivers.map((p) => (
                <div key={p.id} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', gap: 12 }}>
                  <div>
                    <div className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{p.code}</div>
                    <div className="tiny muted">{p.ownerName} · {fmtHa(p.areaGeom)}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => { setFocusParcelId(p.id); setPage('map'); setQualityOpen(false); }}>Peta</button>
                </div>
              ))}

              <div style={{ height: 14 }} />
              <SectionHeader
                title={`Duplikat geometri (${metrics.duplicateGeometry.length})`}
                sub="Dua bidang memiliki geometri hampir identik."
              />
              {metrics.duplicateGeometry.length === 0 ? (
                <div className="tiny muted">Tidak ada duplikat geometri.</div>
              ) : metrics.duplicateGeometry.map((o, i) => (
                <div key={`${o.a.id}-${o.b.id}-${i}`} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', gap: 12 }}>
                  <div>
                    <div className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{o.a.code} ↔ {o.b.code}</div>
                    <div className="tiny muted">{fmtHa(o.area)} · {fmtPct(o.pct)}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => { setFocusParcelId(o.a.id); setPage('map'); setQualityOpen(false); }}>Peta</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
