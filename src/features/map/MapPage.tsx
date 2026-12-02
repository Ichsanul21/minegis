import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, ChevronLeft, Search, SlidersHorizontal, Table2, AlertTriangle, X, GitMerge, Pencil, Scissors, Layers, Printer } from 'lucide-react';
import { db } from '../../lib/db';
import { useApp } from '../../lib/context';
import { BASEMAPS, STATUSES, STATUS_MAP, type BasemapId } from '../../lib/constants';
import { fmtHa, fmtPct } from '../../lib/format';
import { SchematicMap } from './SchematicMap';
import { ArcGisMap } from './ArcGisMap';
import { GoogleMap } from './GoogleMap';
import { ParcelDrawer } from '../parcels/ParcelDrawer';
import { StatusChip, ProgressBar } from '../../components/ui';
import { detectOverlaps } from '../../lib/quality';
import { GeometryValidationError, mergeParcels, splitParcel, updateParcelGeometry } from '../../lib/actions';
import type { Geometry, ParcelStatus } from '../../lib/types';
import { ReferenceLayersPanel } from './ReferenceLayersPanel';

export function MapPage() {
  const {
    siteId, search, setSearch, focusParcelId, setFocusParcelId, setSiteId, actor, role, can,
    mapPreset, setMapPreset,
  } = useApp();
  const parcels = useLiveQuery(() => db.parcels.toArray(), []) ?? [];
  const sites = useLiveQuery(() => db.sites.toArray(), []) ?? [];
  const referenceLayers = useLiveQuery(() => db.referenceLayers.toArray(), []) ?? [];
  const [basemap, setBasemap] = useState<BasemapId>('esri');
  const [statuses, setStatuses] = useState<Set<ParcelStatus>>(new Set());
  const [source, setSource] = useState<'all' | 'eest' | 'estimate'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [tableLimit, setTableLimit] = useState(300);
  const [showOverlaps, setShowOverlaps] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [sketchControls, setSketchControls] = useState<{ complete: () => void; cancel: () => void } | null>(null);
  const [splitId, setSplitId] = useState<string | null>(null);
  const [splitAxis, setSplitAxis] = useState<'vertical' | 'horizontal'>('vertical');
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [mergeIds, setMergeIds] = useState<Set<string>>(new Set());
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [mapView, setMapView] = useState<any>(null);
  const [filtersOpen, setFiltersOpen] = useState(() => {
    const stored = localStorage.getItem('minegis.mapFiltersOpen');
    if (stored != null) return stored === 'true';
    return !window.matchMedia('(max-width: 820px)').matches;
  });
  const [legendOpen, setLegendOpen] = useState(() => {
    const stored = localStorage.getItem('minegis.mapLegendOpen');
    if (stored != null) return stored === 'true';
    return !window.matchMedia('(max-width: 820px)').matches;
  });

  useEffect(() => {
    localStorage.setItem('minegis.mapFiltersOpen', String(filtersOpen));
  }, [filtersOpen]);
  useEffect(() => {
    localStorage.setItem('minegis.mapLegendOpen', String(legendOpen));
  }, [legendOpen]);

  useEffect(() => {
    if (!splitId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSplitId(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [splitId]);

  useEffect(() => {
    if (!focusParcelId || !parcels.length) return;
    const target = parcels.find((p) => p.id === focusParcelId);
    if (target) {
      setSiteId(target.siteId);
      setStatuses(new Set());
      setSource('all');
      setMapPreset(null);
      setSearch('');
      setSelectedId(target.id);
    }
    setFocusParcelId(null);
  }, [focusParcelId, parcels, setSiteId, setSearch, setFocusParcelId, setMapPreset]);

  const siteParcels = useMemo(
    () => {
      const presetIds = mapPreset ? new Set(mapPreset.ids) : null;
      return parcels.filter((p) => (
        !p.archived && p.status !== 'DIBATALKAN'
        && (siteId === 'all' || p.siteId === siteId)
        && (!presetIds || presetIds.has(p.id))
      ));
    },
    [parcels, siteId, mapPreset],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return siteParcels.filter((p) => {
      if (statuses.size && !statuses.has(p.status)) return false;
      if (source === 'eest' && !p.geomSource.startsWith('EEST/RBI')) return false;
      if (source === 'estimate' && !p.geomSource.toLowerCase().includes('estimasi')) return false;
      if (!q) return true;
      return [p.code, p.ownerName, p.village, p.certNo, p.district]
        .some((v) => (v ?? '').toLowerCase().includes(q));
    });
  }, [siteParcels, statuses, search, source]);

  const counts = useMemo(() => {
    const map = new Map<ParcelStatus, number>();
    for (const p of siteParcels) map.set(p.status, (map.get(p.status) ?? 0) + 1);
    return map;
  }, [siteParcels]);

  const overlaps = useMemo(() => detectOverlaps(filtered), [filtered]);

  const notify = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 4500); };

  const startEdit = (id: string) => {
    if (basemap !== 'esri' && basemap !== 'osm') {
      notify('Edit geometri tersedia pada mode Esri atau OSM.');
      return;
    }
    setSelectedId(null);
    setEditId(id);
  };

  const handleGeometryEdited = async (id: string, geometry: Geometry) => {
    const parcel = parcels.find((p) => p.id === id);
    if (!parcel) return;
    const reason = window.prompt('Alasan perubahan geometri', 'Koreksi batas hasil pengukuran');
    if (!reason) {
      setEditId(null);
      setSketchControls(null);
      setRevision((v) => v + 1);
      return;
    }
    setBusy(true);
    try {
      const issues = await updateParcelGeometry({ parcel, geometry, actor, role, reason });
      notify(issues.length ? `Geometri tersimpan dengan ${issues.length} peringatan.` : 'Geometri tersimpan.');
    } catch (e) {
      notify(e instanceof GeometryValidationError ? e.message : e instanceof Error ? e.message : 'Gagal menyimpan geometri.');
    } finally {
      setBusy(false);
      setEditId(null);
      setSketchControls(null);
      setRevision((v) => v + 1);
    }
  };

  const cancelEdit = () => {
    sketchControls?.cancel();
    setEditId(null);
    setSketchControls(null);
    setRevision((v) => v + 1);
  };

  const doSplit = async () => {
    if (!splitId) return;
    const parcel = parcels.find((p) => p.id === splitId);
    if (!parcel) return;
    const reason = window.prompt('Alasan split persil', 'Pemecahan bidang untuk kepentingan akuisisi');
    if (!reason) return;
    setBusy(true);
    try {
      const children = await splitParcel({ parcel, ratio: splitRatio, axis: splitAxis, actor, role, reason });
      notify(`Split menjadi ${children.map((c) => c.code).join(', ')}.`);
      setSplitId(null);
      setSearch('');
      setStatuses(new Set());
      setSelectedId(children[0]?.id ?? null);
    } catch (e) {
      notify(e instanceof GeometryValidationError ? e.message : e instanceof Error ? e.message : 'Split gagal.');
    } finally {
      setBusy(false);
    }
  };

  const doMerge = async () => {
    const list = parcels.filter((p) => mergeIds.has(p.id));
    if (list.length < 2) return;
    const reason = window.prompt('Alasan merge persil', 'Penggabungan bidang yang berdekatan');
    if (!reason) return;
    setBusy(true);
    try {
      const primary = await mergeParcels({ parcels: list, actor, role, reason });
      notify(`Bidang digabung menjadi ${primary.code}.`);
      setMergeIds(new Set());
      setSearch('');
      setStatuses(new Set());
      setSelectedId(primary.id);
    } catch (e) {
      notify(e instanceof GeometryValidationError ? e.message : e instanceof Error ? e.message : 'Merge gagal.');
    } finally {
      setBusy(false);
    }
  };

  const toggleMerge = (id: string) => {
    setMergeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleStatus = (s: ParcelStatus) => {
    setStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s); else next.add(s);
      return next;
    });
  };

  const scopeLabel = siteId === 'all' ? 'Semua site' : sites.find((s) => s.id === siteId)?.name ?? siteId;
  const filterCount = statuses.size + (search.trim() ? 1 : 0) + (source !== 'all' ? 1 : 0) + (mapPreset ? 1 : 0);
  const splitTarget = splitId ? parcels.find((p) => p.id === splitId) : undefined;
  const fitToken = `${siteId}|${search.trim()}|${[...statuses].sort().join(',')}|${source}|${mapPreset?.label ?? ''}|${mapPreset?.ids.length ?? 0}`;

  const resetFilters = () => {
    setStatuses(new Set());
    setSource('all');
    setSearch('');
    setMapPreset(null);
    setTableLimit(300);
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Peta Persil</h1>
          <div className="tiny muted">{scopeLabel} &middot; {filtered.length} dari {siteParcels.length} persil ditampilkan</div>
          {mapPreset ? (
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <span className="badge" style={{ background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
                Filter aktif: {mapPreset.label} · {mapPreset.ids.length}
              </span>
              <button className="btn btn-sm btn-ghost" style={{ height: 24 }} onClick={() => setMapPreset(null)} aria-label="Hapus filter pengecualian">
                <X size={12} /> Hapus
              </button>
            </div>
          ) : null}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="search">
            <Search size={14} />
            <input
              className="input" placeholder="Cari di peta…" value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Cari persil di peta"
            />
            {search ? (
              <button className="search-clear" onClick={() => setSearch('')} aria-label="Hapus pencarian peta">
                <X size={13} />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {msg ? <div className="alert alert-info" style={{ marginBottom: 10 }} role="status" aria-live="polite">{msg}</div> : null}

      <div className="map-wrap">
        <div className="map-canvas">
          {basemap === 'schematic' ? (
            <SchematicMap parcels={filtered} selectedId={selectedId} onSelect={setSelectedId} overlaps={showOverlaps ? overlaps : []} />
          ) : null}
          {basemap === 'esri' || basemap === 'osm' ? (
            <ArcGisMap
              mode={basemap}
              parcels={filtered}
              sites={sites}
              selectedId={selectedId}
              onSelect={setSelectedId}
              focusSiteId={siteId !== 'all' && !search.trim() && !mapPreset ? siteId : undefined}
              overlaps={showOverlaps ? overlaps : []}
              showSites
              paddingLeft={filtersOpen ? 290 : 0}
              editParcelId={editId}
              revision={revision}
              onGeometryEdited={handleGeometryEdited}
              onEditCancel={() => { setEditId(null); setSketchControls(null); setRevision((v) => v + 1); }}
              onSketchReady={setSketchControls}
              referenceLayers={referenceLayers}
              onViewReady={setMapView}
              fitToken={fitToken}
            />
          ) : null}
          {basemap === 'google' ? (
            <GoogleMap parcels={filtered} selectedId={selectedId} onSelect={setSelectedId} fitToken={fitToken} onFallback={() => setBasemap('esri')} />
          ) : null}
        </div>

        {filtered.length === 0 ? (
          <div className="map-empty">
            <div className="card card-pad" style={{ maxWidth: 360, textAlign: 'center' }}>
              <div style={{ fontWeight: 800, marginBottom: 4 }}>Tidak ada persil cocok</div>
              <div className="tiny muted" style={{ marginBottom: 12 }}>
                {mapPreset ? `Tidak ada bidang pada filter “${mapPreset.label}”.` : 'Ubah kata kunci atau reset filter untuk menampilkan persil.'}
              </div>
              <button className="btn btn-primary btn-sm" onClick={resetFilters}>Reset filter</button>
            </div>
          </div>
        ) : null}

        {!filtersOpen ? (
          <button className="btn btn-sm map-filter-fab" onClick={() => setFiltersOpen(true)} aria-expanded={false}>
            <SlidersHorizontal size={14} /> Filter
            {filterCount > 0 ? <span className="badge" style={{ background: '#166534', color: '#fff', borderColor: '#166534' }}>{filterCount}</span> : null}
          </button>
        ) : null}

        {filtersOpen ? <div className="map-sheet-backdrop" onClick={() => setFiltersOpen(false)} /> : null}

        <div className={`map-panel ${filtersOpen ? 'open' : 'closed'}`}>
          <div className="card">
            <div className="card-hd" style={{ padding: '10px 12px' }}>
              <span className="card-title" style={{ fontSize: 12.5 }}><SlidersHorizontal size={13} style={{ display: 'inline', marginRight: 6 }} />Filter status</span>
              <div className="row" style={{ gap: 4 }}>
                {filterCount ? (
                  <button className="btn btn-sm btn-ghost" onClick={resetFilters}>Reset</button>
                ) : null}
                <button className="btn btn-ghost btn-icon" style={{ width: 28, height: 28 }} onClick={() => setFiltersOpen(false)} title="Sembunyikan filter" aria-label="Sembunyikan filter">
                  <ChevronLeft size={15} />
                </button>
              </div>
            </div>
            <div style={{ padding: '6px 12px 10px', maxHeight: 330, overflow: 'auto' }}>
              {STATUSES.filter((s) => s.key !== 'DIBATALKAN').map((s) => {
                const n = counts.get(s.key) ?? 0;
                return (
                  <label key={s.key} className="row" style={{ padding: '4px 0', fontSize: 12, cursor: 'pointer', gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={statuses.has(s.key)}
                      onChange={() => toggleStatus(s.key)}
                      style={{ accentColor: s.color }}
                    />
                    <span style={{ width: 7, height: 7, borderRadius: 2, background: s.color }} />
                    <span style={{ flex: 1, color: n ? 'var(--text)' : 'var(--muted-2)' }}>{s.short}</span>
                    <span className="num tiny muted">{n}</span>
                  </label>
                );
              })}
            </div>
            <div style={{ padding: '8px 12px 12px', borderTop: '1px solid var(--border)' }}>
              <label className="tiny muted" style={{ display: 'block', fontWeight: 700, marginBottom: 5 }} htmlFor="map-source">
                Sumber geometri
              </label>
              <select
                id="map-source"
                className="select"
                style={{ width: '100%', height: 32, fontSize: 12 }}
                value={source}
                onChange={(e) => setSource(e.target.value as 'all' | 'eest' | 'estimate')}
              >
                <option value="all">Semua sumber</option>
                <option value="eest">EEST/RBI 50K</option>
                <option value="estimate">Estimasi</option>
              </select>
            </div>
          </div>

          <div className="card card-pad">
            <div className="tiny muted" style={{ fontWeight: 700, marginBottom: 6 }}>Ringkasan tampilan</div>
            <div className="row-between tiny"><span className="muted">Luas</span><strong>{fmtHa(filtered.reduce((s, p) => s + p.areaSurvey, 0), 1)}</strong></div>
            <div className="row-between tiny" style={{ marginTop: 4 }}><span className="muted">Selesai</span><strong>{filtered.filter((p) => p.status === 'SELESAI' || p.status === 'PELEPASAN').length}</strong></div>
            <div className="row-between tiny" style={{ marginTop: 4 }}><span className="muted">Rata-rata progres</span><strong>{fmtPct(filtered.length ? filtered.reduce((s, p) => s + p.progress, 0) / filtered.length : 0, 0)}</strong></div>
          </div>
        </div>

        <div className="map-tools">
          <div className="seg" style={{ boxShadow: 'var(--shadow)' }}>
            {BASEMAPS.map((b) => (
              <button
                key={b.id}
                className={basemap === b.id ? 'active' : ''}
                onClick={() => setBasemap(b.id)}
                aria-pressed={basemap === b.id}
              >
                {b.label}
              </button>
            ))}
          </div>
          {mergeIds.size >= 2 && can('geometry.edit') ? (
            <button className="btn btn-sm btn-primary" onClick={doMerge} disabled={busy} title="Gabungkan bidang terpilih">
              <GitMerge size={14} /> Gabungkan ({mergeIds.size})
            </button>
          ) : null}
          {selectedId && (basemap === 'esri' || basemap === 'osm') && can('geometry.edit') ? (
            <button className="btn btn-icon" onClick={() => setSplitId(selectedId)} title="Split persil" aria-label="Split persil">
              <Scissors size={15} />
            </button>
          ) : null}
          <button
            className={`btn btn-icon ${showOverlaps ? 'btn-primary' : ''}`}
            onClick={() => setShowOverlaps((v) => !v)}
            disabled={!overlaps.length || basemap === 'google'}
            title={overlaps.length ? `Tumpang tindih (${overlaps.length})` : 'Tidak ada tumpang tindih'}
            aria-pressed={showOverlaps}
          >
            <AlertTriangle size={15} />
          </button>
          <button className={`btn btn-icon ${showTable ? 'btn-primary' : ''}`} onClick={() => setShowTable((v) => !v)} title="Tabel atribut" aria-label="Tabel atribut" aria-pressed={showTable}>
            <Table2 size={15} />
          </button>
          <button className="btn btn-icon" onClick={() => setLayersOpen(true)} title="Layer referensi" aria-label="Layer referensi">
            <Layers size={15} />
          </button>
          <button
            className="btn btn-icon"
            title="Cetak peta"
            aria-label="Cetak peta"
            onClick={async () => {
              try {
                const shot = await mapView?.takeScreenshot?.({ format: 'png' });
                if (!shot?.dataUrl) { notify('Cetak peta tersedia pada mode Esri/OSM.'); return; }
                const a = document.createElement('a');
                a.href = shot.dataUrl;
                a.download = `peta-${new Date().toISOString().slice(0, 10)}.png`;
                a.click();
              } catch {
                notify('Gagal mencetak peta.');
              }
            }}
          >
            <Printer size={15} />
          </button>
        </div>

        {legendOpen ? (
          <div className="map-legend">
            <div className="card" style={{ padding: '8px 10px' }}>
              <div className="row-between" style={{ marginBottom: 5 }}>
                <span className="tiny muted" style={{ fontWeight: 700 }}>Legenda</span>
                <button className="btn btn-ghost btn-icon" style={{ width: 22, height: 22 }} onClick={() => setLegendOpen(false)} title="Sembunyikan legenda" aria-label="Sembunyikan legenda">
                  <ChevronDown size={13} />
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {STATUSES.filter((s) => counts.get(s.key)).map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    className="row-between legend-filter"
                    aria-pressed={statuses.has(s.key)}
                    title={`Filter status ${s.label}`}
                    onClick={() => toggleStatus(s.key)}
                  >
                    <span className="row" style={{ gap: 6, minWidth: 0 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: s.color, flex: '0 0 auto' }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.label}</span>
                    </span>
                    <strong className="num">{counts.get(s.key)}</strong>
                  </button>
                ))}
                {showOverlaps && overlaps.length ? (
                  <div className="row-between" style={{ gap: 8, fontSize: 10.5, color: '#991b1b' }}>
                    <span className="row" style={{ gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: '#b91c1c', flex: '0 0 auto' }} />
                      Tumpang tindih
                    </span>
                    <strong className="num">{overlaps.length}</strong>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <button className="btn btn-sm map-legend-pill" onClick={() => setLegendOpen(true)} aria-expanded={false}>
            Legenda
          </button>
        )}

        <div className="map-note">
          {basemap === 'esri' ? 'Esri World Imagery' : basemap === 'osm' ? '© OpenStreetMap contributors' : basemap === 'google' ? '© Google' : 'Skematik'}
        </div>

        {showTable ? (
          <div className="card" style={{ position: 'absolute', left: 12, right: 12, bottom: 12, maxHeight: 240, overflow: 'auto', zIndex: 12 }}>
            <div className="row-between" style={{ padding: '9px 12px', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontWeight: 700, fontSize: 12.5 }}>
                Tabel atribut
                <span className="tiny muted" style={{ fontWeight: 500, marginLeft: 8 }}>
                  {Math.min(tableLimit, filtered.length)} dari {filtered.length}
                </span>
              </span>
              <button className="btn btn-sm btn-ghost" onClick={() => setShowTable(false)} aria-label="Tutup tabel atribut"><X size={13} /></button>
            </div>
            <table className="table">
              <thead>
                <tr><th style={{ width: 28 }}></th><th>Kode</th><th>Pemilik</th><th>Desa</th><th style={{ textAlign: 'right' }}>Luas</th><th>Status</th><th style={{ minWidth: 100 }}>Progres</th></tr>
              </thead>
              <tbody>
                {filtered.slice(0, tableLimit).map((p) => (
                  <tr
                    key={p.id}
                    tabIndex={0}
                    style={{ cursor: 'pointer', background: mergeIds.has(p.id) ? '#f0fdf4' : undefined }}
                    onClick={() => setSelectedId(p.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(p.id); } }}
                  >
                    <td onClick={(e) => e.stopPropagation()}>
                      {can('geometry.edit') ? (
                        <input type="checkbox" checked={mergeIds.has(p.id)} onChange={() => toggleMerge(p.id)} aria-label={`Pilih ${p.code} untuk merge`} />
                      ) : null}
                    </td>
                    <td className="mono">{p.code}</td>
                    <td>{p.ownerName}</td>
                    <td>{p.village}</td>
                    <td className="num" style={{ textAlign: 'right' }}>{fmtHa(p.areaSurvey, 1)}</td>
                    <td><StatusChip status={p.status} /></td>
                    <td>
                      <div className="row" style={{ gap: 6 }}>
                        <div style={{ flex: 1 }}><ProgressBar value={p.progress} color={STATUS_MAP[p.status].color} height={5} /></div>
                        <span className="tiny num" style={{ width: 30, textAlign: 'right' }}>{p.progress}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length > tableLimit ? (
              <div style={{ padding: 10, textAlign: 'center', borderTop: '1px solid var(--border)' }}>
                <button className="btn btn-sm" onClick={() => setTableLimit((n) => n + 300)}>
                  Muat 300 lagi ({filtered.length - tableLimit} tersisa)
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {selectedId ? (
          <div className="drawer-backdrop" style={{ position: 'absolute', zIndex: 14 }} onClick={() => setSelectedId(null)} />
        ) : null}
        {selectedId ? (
          <ParcelDrawer
            parcelId={selectedId}
            onClose={() => setSelectedId(null)}
            onEditGeometry={() => startEdit(selectedId)}
            onSplit={() => setSplitId(selectedId)}
          />
        ) : null}

        {editId ? (
          <div className="map-editbar">
            <span className="row" style={{ gap: 6, fontSize: 12, fontWeight: 600 }}><Pencil size={14} /> Mode edit geometri</span>
            <span className="tiny muted">Tarik titik/garis pada peta, lalu klik Selesai.</span>
            <button className="btn btn-sm btn-primary" disabled={!sketchControls || busy} onClick={() => sketchControls?.complete()}>Selesai</button>
            <button className="btn btn-sm" onClick={cancelEdit}>Batal</button>
          </div>
        ) : null}
      </div>

      {splitId && splitTarget ? (
        <div className="modal-backdrop" onClick={() => setSplitId(null)}>
          <div className="card" role="dialog" aria-modal="true" aria-label="Split persil" style={{ width: 440, maxWidth: '94vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="card-hd">
              <div>
                <div className="card-title">Split persil</div>
                <div className="card-sub">{splitTarget.code} · {fmtHa(splitTarget.areaSurvey)}</div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setSplitId(null)} aria-label="Tutup"><X size={16} /></button>
            </div>
            <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span className="tiny muted">Arah potong</span>
                <select className="select" value={splitAxis} onChange={(e) => setSplitAxis(e.target.value as 'vertical' | 'horizontal')}>
                  <option value="vertical">Barat–Timur (vertikal)</option>
                  <option value="horizontal">Utara–Selatan (horizontal)</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span className="tiny muted">Posisi potong: {Math.round(splitRatio * 100)}%</span>
                <input type="range" min={20} max={80} value={Math.round(splitRatio * 100)} onChange={(e) => setSplitRatio(Number(e.target.value) / 100)} />
              </label>
              <div className="alert alert-info" style={{ fontSize: 11.5 }}>
                Perkiraan luas: <strong>{fmtHa(splitTarget.areaGeom * splitRatio)}</strong> dan <strong>{fmtHa(splitTarget.areaGeom * (1 - splitRatio))}</strong>.
                Induk akan diarsipkan; anak mewarisi status, atribut, dan dokumen.
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
                <button className="btn btn-sm" onClick={() => setSplitId(null)}>Batal</button>
                <button className="btn btn-primary btn-sm" disabled={busy} onClick={doSplit}>Split sekarang</button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {layersOpen ? <ReferenceLayersPanel onClose={() => setLayersOpen(false)} /> : null}
    </div>
  );
}
