import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle, Check, CheckCheck, Download, Layers, RotateCcw, Upload, X, ArrowRight,
} from 'lucide-react';
import { db } from '../../lib/db';
import { useApp } from '../../lib/context';
import { changeLabel, createDraftFromImport, publishVersion, rollbackVersion, setAllDecisions, setDecision } from '../../lib/datasets';
import { downloadExcelTemplate, parseImportFiles } from '../../lib/importers';
import { fmtDate, fmtHa, fmtInt, relativeDays } from '../../lib/format';
import { EmptyState, SectionHeader } from '../../components/ui';
import { SchematicMap } from '../map/SchematicMap';
import { ArcGisMap } from '../map/ArcGisMap';
import { detectInvalidGeometries, detectOverlaps } from '../../lib/quality';
import type { DatasetChange, DatasetVersion, Parcel } from '../../lib/types';

const MAX_FILE_BYTES = 10 * 1024 ** 3;
const MAX_BROWSER_PARSE_BYTES = 200 * 1024 * 1024;
const LARGE_FILE_BYTES = 80 * 1024 * 1024;
const MAX_FEATURES = 20_000;

export function ShpPage() {
  const { siteId, actor, role, can } = useApp();
  const sites = useLiveQuery(() => db.sites.orderBy('name').toArray(), []) ?? [];
  const [targetSite, setTargetSite] = useState(siteId !== 'all' ? siteId : '');
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [previewMode, setPreviewMode] = useState<'before' | 'after' | 'combined'>('after');
  const [previewEngine, setPreviewEngine] = useState<'schematic' | 'esri'>('schematic');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [changeLimit, setChangeLimit] = useState(200);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (siteId !== 'all') setTargetSite(siteId);
    else if (!targetSite && sites[0]) setTargetSite(sites[0].id);
  }, [siteId, sites, targetSite]);

  const versions = useLiveQuery(
    async () => {
      if (!targetSite) return [];
      const list = await db.datasetVersions.where('siteId').equals(targetSite).toArray();
      return list.sort((a, b) => b.versionNo - a.versionNo);
    },
    [targetSite],
  ) ?? [];

  const activeVersion = useMemo<DatasetVersion | undefined>(
    () => versions.find((v) => v.id === selectedVersionId) ?? versions.find((v) => v.status === 'draft') ?? versions.find((v) => v.status === 'published') ?? versions[0],
    [versions, selectedVersionId],
  );

  const changes = useLiveQuery(
    async () => {
      if (!activeVersion) return [];
      const list = await db.datasetChanges.where('versionId').equals(activeVersion.id).toArray();
      return list;
    },
    [activeVersion?.id],
  ) ?? [];

  const siteParcels = useLiveQuery(
    async () => (targetSite ? db.parcels.where('siteId').equals(targetSite).toArray() : []),
    [targetSite],
  ) ?? [];

  const preview = useMemo(() => {
    const current = siteParcels.filter((p) => !p.archived);
    if (!activeVersion || activeVersion.status !== 'draft') {
      return { parcels: current, colors: {} as Record<string, string>, overlaps: [], invalid: [], ghostIds: new Set<string>() };
    }
    const byId = new Map(current.map((p) => [p.id, { ...p }]));
    const newParcels: Parcel[] = [];
    const colors: Record<string, string> = {};
    const now = new Date().toISOString();

    for (const c of changes) {
      if (c.changeType === 'UNCHANGED' || c.changeType === 'CONFLICT') continue;
      if (c.changeType === 'MISSING') {
        if (c.decision === 'accept' && c.parcelId) byId.delete(c.parcelId);
        continue;
      }
      if (c.changeType === 'NEW') {
        if (c.decision !== 'accept' || !c.newData.geometry) continue;
        const id = `preview-${c.code}`;
        const area = c.newData.areaGeom ?? 0;
        newParcels.push({
          id,
          siteId: activeVersion.siteId,
          code: c.code,
          certNo: '',
          rightType: 'Lainnya',
          ownerId: '',
          ownerName: c.newData.ownerName ?? 'Pemilik baru',
          village: c.newData.village ?? '',
          district: c.newData.district ?? '',
          areaDoc: c.newData.areaDoc ?? area,
          areaSurvey: c.newData.areaSurvey ?? area,
          areaGeom: area,
          status: 'IDENTIFIKASI',
          progress: 5,
          value: 0,
          geometry: c.newData.geometry,
          geomSource: 'Preview import',
          accuracy: 0.5,
          createdAt: now,
          updatedAt: now,
        });
        colors[id] = '#15803d';
        continue;
      }
      if (!c.parcelId) continue;
      const existing = byId.get(c.parcelId);
      if (!existing || c.decision !== 'accept') continue;
      if (c.changeType === 'GEOMETRY' && c.newData.geometry) {
        existing.geometry = c.newData.geometry;
        existing.areaGeom = c.newData.areaGeom ?? existing.areaGeom;
        existing.areaSurvey = existing.areaGeom;
        colors[c.parcelId] = '#1d4ed8';
      } else if (c.changeType === 'ATTRIBUTE') {
        if (c.newData.ownerName) existing.ownerName = String(c.newData.ownerName);
        if (c.newData.village) existing.village = String(c.newData.village);
        if (c.newData.district) existing.district = String(c.newData.district);
        if (c.newData.certNo) existing.certNo = String(c.newData.certNo);
        if (c.newData.rightType) existing.rightType = String(c.newData.rightType);
        if (typeof c.newData.areaDoc === 'number') existing.areaDoc = c.newData.areaDoc;
        colors[c.parcelId] = '#6d28d9';
      }
    }

    const after = [...byId.values(), ...newParcels];
    const overlaps = detectOverlaps(after);
    const invalid = detectInvalidGeometries(after);

    if (previewMode === 'before') {
      const beforeColors: Record<string, string> = {};
      for (const c of changes) {
        if (c.changeType === 'MISSING' && c.parcelId) beforeColors[c.parcelId] = '#b91c1c';
      }
      return { parcels: current, colors: beforeColors, overlaps: [], invalid: [], ghostIds: new Set<string>() };
    }

    if (previewMode === 'combined') {
      const accepted = changes.filter((c) => (
        c.decision === 'accept' && c.changeType !== 'UNCHANGED' && c.changeType !== 'CONFLICT'
      ));
      const acceptedIds = new Set(accepted.map((c) => c.parcelId).filter((id): id is string => Boolean(id)));
      const base = current.map((p) => ({ ...p, id: `base-${p.id}` }));
      const baseColors: Record<string, string> = {};
      const ghostBaseIds = new Set<string>();
      for (const p of base) baseColors[p.id] = '#94a3b8';
      for (const c of accepted) {
        if (!c.parcelId) continue;
        const baseId = `base-${c.parcelId}`;
        ghostBaseIds.add(baseId);
        if (c.changeType === 'MISSING') baseColors[baseId] = '#b91c1c';
        else if (c.changeType === 'GEOMETRY') baseColors[baseId] = '#bfdbfe';
      }
      const afterChanged = after.filter((p) => p.id.startsWith('preview-') || acceptedIds.has(p.id));
      return {
        parcels: [...base, ...afterChanged],
        colors: { ...baseColors, ...colors },
        overlaps,
        invalid,
        ghostIds: ghostBaseIds,
      };
    }

    return { parcels: after, colors, overlaps, invalid, ghostIds: new Set<string>() };
  }, [siteParcels, changes, activeVersion, previewMode]);

  const site = sites.find((s) => s.id === targetSite);
  const canUpload = can('dataset.upload');
  const canPublish = can('dataset.publish');
  const isDraft = activeVersion?.status === 'draft';
  const conflictsPending = changes.some((c) => c.changeType === 'CONFLICT' && c.decision === 'pending');
  const unchangedCount = changes.filter((c) => c.changeType === 'UNCHANGED').length;
  const visibleChanges = showUnchanged ? changes : changes.filter((c) => c.changeType !== 'UNCHANGED');

  const notify = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 4000); };

  useEffect(() => {
    setChangeLimit(200);
  }, [activeVersion?.id]);

  const handleFiles = async (files: File[]) => {
    if (!targetSite) { notify('Pilih site terlebih dahulu.'); return; }
    if (!files.length) { notify('Pilih minimal satu file.'); return; }
    const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
    if (totalBytes > MAX_FILE_BYTES) { notify('Ukuran file melebihi 10 GB.'); return; }
    if (totalBytes > MAX_BROWSER_PARSE_BYTES) {
      notify(`Total file ${(totalBytes / 1024 ** 2).toFixed(0)} MB terlalu besar untuk diproses di browser (risiko out of memory). Batas parse browser 200 MB. Untuk file besar, gunakan pipeline offline (folder shp/ + npm run data:penajam) atau backend.`);
      return;
    }
    if (totalBytes > LARGE_FILE_BYTES) {
      notify(`Total file ${(totalBytes / 1024 ** 2).toFixed(0)} MB — proses memori bisa lambat. Jika gagal, pecah file.`);
    }
    const shpFile = files.find((f) => f.name.toLowerCase().endsWith('.shp'));
    const sourceName = files.length === 1
      ? files[0].name
      : (shpFile?.name ?? files.find((f) => f.name.toLowerCase().endsWith('.zip'))?.name ?? files[0].name);
    setBusy(true);
    try {
      const parsed = await parseImportFiles(files);
      if (!parsed.features.length) {
        throw new Error('Tidak ada fitur dengan kolom kode/NIB. Jika ini layer referensi (batas/land cover), gunakan Peta → Layer referensi.');
      }
      if (parsed.features.length > MAX_FEATURES) throw new Error(`Maksimal ${MAX_FEATURES.toLocaleString('id-ID')} fitur per import.`);
      const version = await createDraftFromImport({
        siteId: targetSite, sourceName, features: parsed.features, actor, role,
      });
      setSelectedVersionId(version.id);
      setWarnings(parsed.warnings);
      notify(`Draft v${version.versionNo} dibuat dari ${fmtInt(parsed.features.length)} fitur.${parsed.warnings.length ? ` ${parsed.warnings.length} peringatan.` : ''}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Import gagal.';
      setWarnings([]);
      notify(totalBytes > MAX_BROWSER_PARSE_BYTES ? `${msg} File besar: gunakan pipeline offline/backend.` : msg);
    } finally {
      setBusy(false);
      setDrag(false);
    }
  };

  const doPublish = async () => {
    if (!activeVersion) return;
    const warn = preview.overlaps.length
      ? ` Pratinjau memiliki ${preview.overlaps.length} tumpang tindih — periksa sebelum melanjutkan.`
      : '';
    if (!confirm(`Publish v${activeVersion.versionNo}? Perubahan geometri/atribut akan diterapkan; status dan progres tidak berubah.${warn}`)) return;
    setBusy(true);
    try {
      const res = await publishVersion(activeVersion.id, actor, role);
      notify(`v${activeVersion.versionNo} dipublish (${res.applied} perubahan).`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Publish gagal.');
    } finally {
      setBusy(false);
    }
  };

  const doRollback = async () => {
    if (!activeVersion) return;
    if (!confirm(`Rollback v${activeVersion.versionNo}? Perubahan akan dibalik ke kondisi sebelumnya.`)) return;
    setBusy(true);
    try {
      await rollbackVersion(activeVersion.id, actor, role);
      notify(`v${activeVersion.versionNo} di-rollback.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Rollback gagal.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Update SHP</h1>
          <div className="tiny muted">Pembaruan dataset berversi: unggah, review diff, publish, rollback.</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className="select" aria-label="Pilih site dataset" value={targetSite} onChange={(e) => { setTargetSite(e.target.value); setSelectedVersionId(null); }}>
            <option value="">Pilih site…</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button className="btn btn-sm" onClick={downloadExcelTemplate}><Download size={13} /> Template Excel</button>
        </div>
      </div>

      {msg ? <div className="alert alert-info" style={{ marginBottom: 12 }} role="status" aria-live="polite">{msg}</div> : null}

      {warnings.length ? (
        <details className="alert alert-warn" style={{ marginBottom: 12, display: 'block' }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{warnings.length} peringatan saat membaca file</summary>
          <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
            {warnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </details>
      ) : null}

      {!targetSite ? (
        <div className="card"><EmptyState icon={<Layers size={18} />} title="Pilih site" hint="Dataset SHP dikelola per site." /></div>
      ) : (
        <>
          <div className="grid g6">
            <div className="card span2">
              <div className="card-hd">
                <div>
                  <div className="card-title">Versi dataset — {site?.name}</div>
                  <div className="card-sub">{versions.length} versi tersimpan</div>
                </div>
                {canUpload ? (
                  <button className="btn btn-sm btn-primary" onClick={() => fileRef.current?.click()} disabled={busy}>
                    <Upload size={13} /> {busy ? 'Memproses…' : 'Unggah'}
                  </button>
                ) : null}
              </div>
              <div style={{ padding: 8 }}>
                {versions.length === 0 ? <EmptyState icon={<Layers size={18} />} title="Belum ada versi" hint="Unggah SHP pertama untuk site ini." /> : null}
                {versions.map((v) => {
                  const active = v.id === activeVersion?.id;
                  return (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVersionId(v.id)}
                      style={{
                        width: '100%', textAlign: 'left', background: active ? 'var(--primary-50)' : 'transparent',
                        border: `1px solid ${active ? '#bbf7d0' : 'transparent'}`, borderRadius: 9, padding: '9px 10px',
                        display: 'flex', alignItems: 'center', gap: 9, marginBottom: 2,
                      }}
                    >
                      <span style={{ fontWeight: 700, fontSize: 12.5 }}>v{v.versionNo}</span>
                      <span className={`badge`} style={
                        v.status === 'published'
                          ? { background: '#f0fdf4', color: '#166534', borderColor: '#bbf7d0' }
                          : v.status === 'draft'
                            ? { background: '#fffbeb', color: '#92400e', borderColor: '#fde68a' }
                            : undefined
                      }>{v.status === 'published' ? 'Aktif' : v.status === 'draft' ? 'Draft' : 'Arsip'}</span>
                      <span className="tiny muted" style={{ marginLeft: 'auto' }}>{fmtDate(v.publishedAt ?? v.createdAt)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="card span4">
              {!activeVersion ? (
                <EmptyState icon={<Upload size={18} />} title="Unggah dataset SHP" hint="Format: ZIP (shp/dbf/shx/prj), atau pilih .shp + .dbf + .prj + .cpg sekaligus; GeoJSON; Excel atribut." />
              ) : (
                <>
                  <div className="card-hd">
                    <div>
                      <div className="card-title">
                        v{activeVersion.versionNo} — {activeVersion.status === 'draft' ? 'Review perubahan' : activeVersion.status === 'published' ? 'Versi aktif' : 'Arsip'}
                      </div>
                      <div className="card-sub">
                        {activeVersion.sourceName} · {fmtDate(activeVersion.createdAt)} · dibuat {activeVersion.createdBy}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      {activeVersion.status === 'draft' && canPublish ? (
                        <button className="btn btn-primary btn-sm" onClick={doPublish} disabled={busy || conflictsPending}>
                          <CheckCheck size={13} /> Publish
                        </button>
                      ) : null}
                      {activeVersion.status === 'published' && canPublish ? (
                        <button className="btn btn-sm btn-danger" onClick={doRollback} disabled={busy}>
                          <RotateCcw size={13} /> Rollback
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                      <Stat label="Baru" value={activeVersion.stats.new} color="#15803d" />
                      <Stat label="Geometri" value={activeVersion.stats.geometry} color="#1d4ed8" />
                      <Stat label="Atribut" value={activeVersion.stats.attribute} color="#6d28d9" />
                      <Stat label="Hilang" value={activeVersion.stats.missing} color="#b91c1c" />
                      <Stat label="Konflik" value={activeVersion.stats.conflict} color="#b45309" />
                      <Stat label="Tetap" value={activeVersion.stats.unchanged} color="#64748b" />
                    </div>

                    {conflictsPending ? (
                      <div className="alert alert-warn">
                        <AlertTriangle size={15} />
                        <span>{changes.filter((c) => c.changeType === 'CONFLICT' && c.decision === 'pending').length} konflik kunci belum diputuskan. Selesaikan sebelum publish.</span>
                      </div>
                    ) : null}

                    {activeVersion.status === 'draft' && activeVersion.note ? (
                      <div className="alert alert-warn">
                        <AlertTriangle size={15} />
                        <span>{activeVersion.note}</span>
                      </div>
                    ) : null}

                    {isDraft && canPublish ? (
                      <div className="row" style={{ gap: 6 }}>
                        <button className="btn btn-sm" onClick={() => { if (confirm('Terima semua perubahan pada draft ini?')) setAllDecisions(activeVersion.id, 'accept'); }}><Check size={13} /> Terima semua</button>
                        <button className="btn btn-sm" onClick={() => { if (confirm('Tolak semua perubahan pada draft ini?')) setAllDecisions(activeVersion.id, 'reject'); }}><X size={13} /> Tolak semua</button>
                        <label className="tiny muted row" style={{ gap: 5, marginLeft: 'auto', cursor: 'pointer' }}>
                          <input type="checkbox" checked={showUnchanged} onChange={(e) => setShowUnchanged(e.target.checked)} />
                          Tampilkan tidak berubah ({unchangedCount})
                        </label>
                      </div>
                    ) : null}

                    <div className="alert alert-ok" style={{ fontSize: 11.5 }}>
                      SHP tidak menimpa status, progres, nilai, atau dokumen. Hanya geometri dan atribut sumber yang diperbarui.
                    </div>
                  </div>
                </>
              )}

              {activeVersion?.status === 'draft' ? (
                <div style={{ padding: 12, borderTop: '1px solid var(--border)' }}>
                  <div className="row-between" style={{ marginBottom: 8 }}>
                    <div>
                      <div className="card-title" style={{ fontSize: 12.5 }}>Pratinjau perubahan</div>
                      <div className="card-sub">Warna menunjukkan jenis perubahan</div>
                    </div>
                    <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <div className="seg" aria-label="Mode pratinjau">
                        <button className={previewMode === 'before' ? 'active' : ''} onClick={() => setPreviewMode('before')}>Sebelum</button>
                        <button className={previewMode === 'after' ? 'active' : ''} onClick={() => setPreviewMode('after')}>Sesudah</button>
                        <button className={previewMode === 'combined' ? 'active' : ''} onClick={() => setPreviewMode('combined')}>Gabungan</button>
                      </div>
                      <div className="seg" aria-label="Basemap pratinjau">
                        <button className={previewEngine === 'schematic' ? 'active' : ''} onClick={() => setPreviewEngine('schematic')}>Skematik</button>
                        <button className={previewEngine === 'esri' ? 'active' : ''} onClick={() => setPreviewEngine('esri')}>Esri</button>
                      </div>
                    </div>
                  </div>
                  <div style={{ height: 280, position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)' }}>
                    {previewEngine === 'schematic' ? (
                      <SchematicMap parcels={preview.parcels} selectedId={null} onSelect={() => {}} colorById={preview.colors} ghostIds={preview.ghostIds} />
                    ) : (
                      <ArcGisMap
                        mode="esri"
                        parcels={preview.parcels}
                        sites={site ? [site] : []}
                        selectedId={null}
                        onSelect={() => {}}
                        compact
                        colorById={preview.colors}
                        ghostIds={preview.ghostIds}
                      />
                    )}
                  </div>
                  <div className="row" style={{ gap: 10, marginTop: 7, flexWrap: 'wrap', fontSize: 10.5 }}>
                    <span className="row" style={{ gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: '#15803d' }} /> Baru</span>
                    <span className="row" style={{ gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: '#1d4ed8' }} /> Geometri</span>
                    <span className="row" style={{ gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: '#6d28d9' }} /> Atribut</span>
                    <span className="row" style={{ gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: '#b91c1c' }} /> Hilang</span>
                    <span className="row" style={{ gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: '#94a3b8' }} /> Tetap</span>
                    {previewMode === 'combined' ? (
                      <span className="row" style={{ gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 2, border: '1.5px dashed #64748b' }} /> Sebelum</span>
                    ) : null}
                  </div>
                  {preview.overlaps.length ? (
                    <div className="alert alert-warn" style={{ marginTop: 8, fontSize: 11.5 }}>
                      <AlertTriangle size={14} />
                      <span>{preview.overlaps.length} tumpang tindih terdeteksi pada pratinjau. Publish akan meminta konfirmasi.</span>
                    </div>
                  ) : null}
                  {preview.invalid.length ? (
                    <div className="alert alert-danger" style={{ marginTop: 8, fontSize: 11.5 }}>
                      <AlertTriangle size={14} />
                      <span>{preview.invalid.length} geometri tidak valid pada pratinjau.</span>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {activeVersion ? (
                <>
                  {activeVersion.status !== 'draft' ? (
                    <div className="card-pad tiny muted" style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
                      Riwayat perubahan versi ini (hanya baca). Gunakan Rollback untuk membatalkan perubahan versi aktif.
                    </div>
                  ) : null}
                  <div className="table-wrap" style={{ maxHeight: 380 }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Kode</th>
                          <th>Perubahan</th>
                          <th>Detail</th>
                          <th style={{ textAlign: 'right' }}>Keputusan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleChanges.length === 0 ? (
                          <tr><td colSpan={4}><div className="empty">{activeVersion.status === 'draft' ? 'Tidak ada perubahan.' : 'Detail baris perubahan tidak tersimpan untuk versi ini.'}</div></td></tr>
                        ) : visibleChanges.slice(0, changeLimit).map((c) => (
                          <tr key={c.id}>
                            <td className="mono">{c.code}</td>
                            <td><ChangeBadge change={c} /></td>
                            <td className="tiny muted">
                              {c.changeType === 'GEOMETRY' && c.areaDelta != null ? (
                                <span>{c.areaDelta >= 0 ? '+' : ''}{fmtHa(c.areaDelta)}</span>
                              ) : c.changeType === 'NEW' ? (
                                <span>{fmtHa(c.newData.areaGeom ?? 0)}</span>
                              ) : c.changeType === 'MISSING' ? (
                                <span>diarsipkan</span>
                              ) : c.changeType === 'ATTRIBUTE' ? (
                                <span>{Object.keys(c.newData).filter((k) => !['code', 'geometry', 'areaGeom'].includes(k)).join(', ')}</span>
                              ) : c.note ?? '—'}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              {isDraft && c.changeType !== 'UNCHANGED' ? (
                                <DecisionToggle
                                  value={c.decision}
                                  onChange={(d) => setDecision(c.id!, d)}
                                  pending={c.changeType === 'CONFLICT'}
                                />
                              ) : (
                                <span className="tiny muted">{c.decision === 'accept' ? 'diterima' : c.decision === 'reject' ? 'ditolak' : 'pending'}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {visibleChanges.length > changeLimit ? (
                    <div style={{ padding: 10, textAlign: 'center', borderTop: '1px solid var(--border)' }}>
                      <button className="btn btn-sm" onClick={() => setChangeLimit((n) => n + 200)}>
                        Muat 200 lagi ({visibleChanges.length - changeLimit} tersisa)
                      </button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>

          <div className="card" style={{ marginTop: 14, padding: 14 }}>
            <SectionHeader title="Unggah versi baru" sub="Maks 10 GB; parse browser dibatasi 200 MB / 20.000 fitur." />
            {canUpload ? (
              <div
                className={`drop ${drag ? 'drag' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  const fs = Array.from(e.dataTransfer.files ?? []);
                  if (fs.length) handleFiles(fs);
                }}
                onDragEnter={(e) => e.preventDefault()}
              >
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
                  <Upload size={22} />
                </div>
                <div style={{ fontWeight: 600, color: 'var(--text)' }}>Tarik file ke sini atau pilih file</div>
                <div className="tiny" style={{ marginTop: 3 }}>ZIP SHP, atau pilih .shp + .dbf + .prj + .cpg sekaligus</div>
                <div className="tiny muted" style={{ marginTop: 2 }}>GeoJSON · Excel/CSV atribut</div>
                <button className="btn btn-primary btn-sm" style={{ marginTop: 10 }} onClick={() => fileRef.current?.click()} disabled={busy}>
                  {busy ? 'Memproses file…' : 'Pilih file'}
                </button>
                <input
                  ref={fileRef} type="file" className="hidden" multiple
                  accept=".zip,.shp,.dbf,.shx,.prj,.cpg,.geojson,.json,.xlsx,.xls,.csv"
                  onChange={(e) => {
                    const fs = Array.from(e.target.files ?? []);
                    if (fs.length) handleFiles(fs);
                    e.target.value = '';
                  }}
                />
              </div>
            ) : (
              <div className="alert alert-info">Peran Anda tidak memiliki izin mengunggah dataset. Gunakan pemilih peran untuk pratinjau Data Steward.</div>
            )}
            {activeVersion?.status === 'published' ? (
              <div className="tiny muted" style={{ marginTop: 8 }}>Versi aktif dipublish {relativeDays(activeVersion.publishedAt)} oleh {activeVersion.publishedBy ?? '—'}.</div>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <span className="chip" style={{ background: '#fff', borderColor: 'var(--border)', color: 'var(--text)' }}>
      <span className="chip-dot" style={{ background: color }} /> {label} <strong>{fmtInt(value)}</strong>
    </span>
  );
}

function ChangeBadge({ change }: { change: DatasetChange }) {
  const map: Record<string, { bg: string; fg: string }> = {
    NEW: { bg: '#f0fdf4', fg: '#166534' },
    GEOMETRY: { bg: '#eff6ff', fg: '#1e40af' },
    ATTRIBUTE: { bg: '#f5f3ff', fg: '#5b21b6' },
    MISSING: { bg: '#fef2f2', fg: '#991b1b' },
    CONFLICT: { bg: '#fffbeb', fg: '#92400e' },
    UNCHANGED: { bg: '#f8fafc', fg: '#64748b' },
  };
  const c = map[change.changeType];
  return <span className="chip" style={{ background: c.bg, color: c.fg }}>{changeLabel(change.changeType)}</span>;
}

function DecisionToggle({ value, onChange, pending }: { value: string; onChange: (d: 'accept' | 'reject') => void; pending: boolean }) {
  return (
    <span className="seg" style={{ padding: 2 }}>
      <button
        className={value === 'accept' ? 'active' : ''}
        style={value === 'accept' ? { color: '#166534' } : undefined}
        onClick={() => onChange('accept')}
        aria-label="Terima perubahan"
        title="Terima"
      >
        <Check size={12} />
      </button>
      <button
        className={value === 'reject' ? 'active' : ''}
        style={value === 'reject' ? { color: '#991b1b' } : undefined}
        onClick={() => onChange('reject')}
        aria-label="Tolak perubahan"
        title="Tolak"
      >
        <X size={12} />
      </button>
      {pending && value === 'pending' ? <span className="tiny" style={{ padding: '0 4px', color: '#b45309' }}>!</span> : null}
    </span>
  );
}
