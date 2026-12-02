import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CheckCircle2, FileText, FolderOpen, Search, ShieldCheck, Upload, ExternalLink, Download,
} from 'lucide-react';
import { db } from '../../lib/db';
import { useApp } from '../../lib/context';
import { DOC_RULES, DOC_TYPES, STATUS_MAP } from '../../lib/constants';
import { fmtDate, fmtPct, relativeDays } from '../../lib/format';
import { setDocumentStatus, uploadDocument } from '../../lib/actions';
import { StatusChip, ProgressBar, EmptyState } from '../../components/ui';
import type { DocStatus, DocumentRec } from '../../lib/types';

export function DocsPage() {
  const {
    siteId, setSiteId, actor, role, can, focusDocParcelId, setFocusDocParcelId,
    docsFilter, setDocsFilter,
  } = useApp();
  const parcels = useLiveQuery(() => db.parcels.toArray(), []) ?? [];
  const documents = useLiveQuery(() => db.documents.toArray(), []) ?? [];
  const sites = useLiveQuery(() => db.sites.orderBy('name').toArray(), []) ?? [];
  const [query, setQuery] = useState('');
  const [completeness, setCompleteness] = useState<'all' | 'missing' | 'complete'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [uploadType, setUploadType] = useState(DOC_TYPES[0]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const allActive = useMemo(() => parcels.filter((p) => !p.archived), [parcels]);

  const missingByParcel = useMemo(() => {
    const docsByParcel = new Map<string, Set<string>>();
    for (const d of documents) {
      const set = docsByParcel.get(d.parcelId) ?? new Set<string>();
      set.add(d.type);
      docsByParcel.set(d.parcelId, set);
    }
    const map = new Map<string, number>();
    for (const p of allActive) {
      const required = DOC_RULES[p.status];
      const present = docsByParcel.get(p.id) ?? new Set<string>();
      map.set(p.id, required.filter((t) => !present.has(t)).length);
    }
    return map;
  }, [allActive, documents]);

  const siteCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of allActive) map.set(p.siteId, (map.get(p.siteId) ?? 0) + 1);
    return map;
  }, [allActive]);

  const scoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allActive
      .filter((p) => siteId === 'all' || p.siteId === siteId)
      .filter((p) => {
        const miss = missingByParcel.get(p.id) ?? 0;
        if (completeness === 'missing') return miss > 0;
        if (completeness === 'complete') return miss === 0;
        return true;
      })
      .filter((p) => !q || [p.code, p.ownerName, p.village, p.certNo].some((v) => (v ?? '').toLowerCase().includes(q)))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [allActive, siteId, completeness, missingByParcel, query]);

  useEffect(() => {
    if (selectedId && scoped.some((p) => p.id === selectedId)) return;
    setSelectedId(scoped[0]?.id ?? null);
  }, [scoped, selectedId]);

  useEffect(() => {
    if (!focusDocParcelId) return;
    setSelectedId(focusDocParcelId);
    setSelectedDocId(null);
    setFocusDocParcelId(null);
  }, [focusDocParcelId, setFocusDocParcelId]);

  useEffect(() => {
    if (!docsFilter) return;
    setCompleteness(docsFilter);
    setDocsFilter(null);
  }, [docsFilter, setDocsFilter]);

  const parcel = parcels.find((p) => p.id === selectedId);
  const docs = useMemo(
    () => documents.filter((d) => d.parcelId === selectedId).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
    [documents, selectedId],
  );
  const selectedDoc = docs.find((d) => d.id === selectedDocId) ?? docs[0];
  const required = parcel ? DOC_RULES[parcel.status] : [];
  const present = new Set(docs.map((d) => d.type));
  const verified = new Set(docs.filter((d) => d.status === 'verified' || d.status === 'approved').map((d) => d.type));
  const missing = required.filter((t) => !present.has(t));
  const completenessPct = required.length ? ((required.length - missing.length) / required.length) * 100 : 100;

  const notify = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 3500); };

  const onUpload = async (file: File) => {
    if (!parcel) return;
    setBusy(true);
    try {
      const rec = await uploadDocument({ parcel, type: uploadType, file, actor, role });
      setSelectedDocId(rec.id);
      notify(`${uploadType} v${rec.version} diunggah.`);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal mengunggah.');
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (doc: DocumentRec, status: DocStatus) => {
    setBusy(true);
    try {
      await setDocumentStatus({ doc, status, actor, role });
      notify(`Dokumen ${status === 'verified' ? 'diverifikasi' : 'disetujui'}.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Dokumen Persil</h1>
          <div className="tiny muted">Kelengkapan dihitung dari dokumen wajib yang sudah diunggah; transisi status juga memerlukan verifikasi.</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <label className="row tiny muted" style={{ gap: 6 }}>
            Site
            <select className="select" value={siteId} onChange={(e) => setSiteId(e.target.value)} aria-label="Filter site">
              <option value="all">Semua site ({allActive.length})</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({siteCounts.get(s.id) ?? 0})</option>
              ))}
            </select>
          </label>
          <label className="row tiny muted" style={{ gap: 6 }}>
            Kelengkapan
            <select
              className="select"
              value={completeness}
              onChange={(e) => setCompleteness(e.target.value as 'all' | 'missing' | 'complete')}
              aria-label="Filter kelengkapan"
            >
              <option value="all">Semua</option>
              <option value="missing">Kurang dokumen</option>
              <option value="complete">Lengkap</option>
            </select>
          </label>
        </div>
      </div>

      {msg ? <div className="alert alert-info" style={{ marginBottom: 12 }} role="status" aria-live="polite">{msg}</div> : null}

      <div className="docs-grid">
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="card-hd" style={{ padding: 12 }}>
            <div className="search" style={{ width: '100%' }}>
              <Search size={14} />
              <input className="input" style={{ width: '100%' }} placeholder="Cari persil…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          <div style={{ maxHeight: 'calc(100vh - 230px)', overflow: 'auto' }}>
            {scoped.length === 0 ? <EmptyState title="Tidak ada persil" hint="Sesuaikan site, kelengkapan, atau pencarian." /> : scoped.map((p) => {
              const miss = missingByParcel.get(p.id) ?? 0;
              return (
                <button
                  key={p.id}
                  onClick={() => { setSelectedId(p.id); setSelectedDocId(null); }}
                  style={{
                    width: '100%', textAlign: 'left', padding: '9px 12px', border: 0,
                    borderBottom: '1px solid #f1f5f9',
                    background: p.id === selectedId ? 'var(--primary-50)' : 'transparent',
                  }}
                >
                  <div className="row-between">
                    <span className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{p.code}</span>
                    {miss > 0 ? <span className="badge" style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}>-{miss}</span> : <CheckCircle2 size={13} color="#15803d" />}
                  </div>
                  <div className="tiny muted" style={{ marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.ownerName}</div>
                  <div style={{ marginTop: 5 }}><ProgressBar value={p.progress} color={STATUS_MAP[p.status].color} height={4} /></div>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          {!parcel ? (
            <div className="card"><EmptyState icon={<FolderOpen size={18} />} title="Pilih persil" hint="Pilih persil di kiri untuk melihat dokumen." /></div>
          ) : (
            <>
              <div className="card card-pad">
                <div className="row-between">
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <span style={{ fontWeight: 800 }}>{parcel.code}</span>
                      <StatusChip status={parcel.status} />
                    </div>
                    <div className="tiny muted" style={{ marginTop: 3 }}>{parcel.ownerName} · {parcel.village}, {parcel.district}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="tiny muted">Kelengkapan</div>
                    <div style={{ fontWeight: 800, fontSize: 16 }}>{fmtPct(completenessPct, 0)}</div>
                  </div>
                </div>
                <div style={{ marginTop: 10 }}><ProgressBar value={completenessPct} /></div>
              </div>

              <div className="card">
                <div className="card-hd">
                  <div>
                    <div className="card-title">Checklist tahap — {STATUS_MAP[parcel.status].short}</div>
                    <div className="card-sub">{required.length - missing.length}/{required.length} dokumen wajib lengkap</div>
                  </div>
                </div>
                <div className="card-pad">
                  {required.length === 0 ? <div className="tiny muted">Tidak ada dokumen wajib pada tahap ini.</div> : null}
                  {required.map((t) => (
                    <div key={t} className="check-item">
                      {verified.has(t) ? <CheckCircle2 size={14} color="#15803d" /> : present.has(t) ? <CheckCircle2 size={14} color="#1d4ed8" /> : <span style={{ width: 14, height: 14, borderRadius: '50%', border: '1.5px solid #cbd5e1' }} />}
                      <span style={{ flex: 1 }}>{t}</span>
                      {!present.has(t) ? <span className="badge" style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}>kurang</span> : !verified.has(t) ? <span className="badge" style={{ color: '#1e40af', background: '#eff6ff', borderColor: '#bfdbfe' }}>belum verifikasi</span> : null}
                    </div>
                  ))}
                </div>
              </div>

              {can('document.upload') ? (
                <div className="card card-pad">
                  <div className="tiny" style={{ fontWeight: 700, marginBottom: 7 }}>Unggah dokumen</div>
                  <div className="row" style={{ gap: 6 }}>
                    <select className="select" value={uploadType} onChange={(e) => setUploadType(e.target.value)} style={{ flex: 1 }} aria-label="Jenis dokumen yang diunggah">
                      {DOC_TYPES.map((t) => <option key={t}>{t}</option>)}
                    </select>
                    <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => fileRef.current?.click()}>
                      <Upload size={13} /> Pilih file
                    </button>
                  </div>
                  <input
                    ref={fileRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ''; }}
                  />
                </div>
              ) : null}

              <div className="card">
                <div className="card-hd">
                  <div className="card-title">Dokumen tersimpan</div>
                  <span className="tiny muted">{docs.length} file</span>
                </div>
                <div style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {docs.length === 0 ? <EmptyState icon={<FolderOpen size={18} />} title="Belum ada dokumen" /> : null}
                  {docs.map((d) => (
                    <button
                      key={d.id}
                      className="doc-item"
                      onClick={() => setSelectedDocId(d.id)}
                      style={{ textAlign: 'left', borderColor: selectedDoc?.id === d.id ? '#86efac' : 'var(--border)' }}
                    >
                      <FileText size={16} color="var(--muted)" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="row" style={{ gap: 6 }}>
                          <span style={{ fontWeight: 600, fontSize: 12.5 }}>{d.type}</span>
                          <span className="badge">v{d.version}</span>
                          <span className="chip" style={{
                            background: d.status === 'approved' ? '#f0fdf4' : d.status === 'verified' ? '#eff6ff' : '#f8fafc',
                            color: d.status === 'approved' ? '#166534' : d.status === 'verified' ? '#1e40af' : '#64748b',
                            borderColor: 'var(--border)',
                          }}>{d.status === 'approved' ? 'Disetujui' : d.status === 'verified' ? 'Terverifikasi' : 'Diunggah'}</span>
                        </div>
                        <div className="tiny muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.fileName} · {relativeDays(d.uploadedAt)}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="card" style={{ position: 'sticky', top: 0 }}>
          <div className="card-hd">
            <div className="card-title">Pratinjau</div>
            {selectedDoc?.blob ? (
              <button className="btn btn-sm btn-ghost" onClick={() => openDoc(selectedDoc)} aria-label="Buka dokumen di tab baru"><ExternalLink size={13} /></button>
            ) : null}
          </div>
          {!selectedDoc ? (
            <EmptyState icon={<FileText size={18} />} title="Pilih dokumen" hint="Pratinjau PDF/gambar akan tampil di sini." />
          ) : (
            <div>
              <DocPreview doc={selectedDoc} />
              <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 12.5 }}>{selectedDoc.type} <span className="badge">v{selectedDoc.version}</span></div>
                <div className="tiny muted">{selectedDoc.fileName}</div>
                <div className="tiny muted">Diunggah {fmtDate(selectedDoc.uploadedAt)} oleh {selectedDoc.uploadedBy}</div>
                {selectedDoc.note ? <div className="tiny">{selectedDoc.note}</div> : null}
                <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                  {selectedDoc.status === 'uploaded' && can('document.verify') ? (
                    <button className="btn btn-sm" disabled={busy} onClick={() => setStatus(selectedDoc, 'verified')}><ShieldCheck size={13} /> Verifikasi</button>
                  ) : null}
                  {selectedDoc.status === 'verified' && can('document.approve') ? (
                    <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => setStatus(selectedDoc, 'approved')}><CheckCircle2 size={13} /> Setujui</button>
                  ) : null}
                  {selectedDoc.blob ? (
                    <button className="btn btn-sm" onClick={() => saveDoc(selectedDoc)}><Download size={13} /> Unduh</button>
                  ) : (
                    <span className="tiny muted">File contoh tidak disertakan.</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function openDoc(doc: DocumentRec): void {
  if (!doc.blob) return;
  const url = URL.createObjectURL(doc.blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function saveDoc(doc: DocumentRec): void {
  if (!doc.blob) return;
  const url = URL.createObjectURL(doc.blob);
  const a = document.createElement('a');
  a.href = url; a.download = doc.fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function DocPreview({ doc }: { doc: DocumentRec }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!doc.blob) { setUrl(null); return; }
    const u = URL.createObjectURL(doc.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [doc.id, doc.blob]);

  if (!url) {
    return (
      <div style={{ height: 220, display: 'grid', placeItems: 'center', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
        <div className="tiny muted" style={{ textAlign: 'center' }}>
          <FileText size={26} style={{ marginBottom: 6, opacity: .4 }} />
          <div>Pratinjau tidak tersedia</div>
        </div>
      </div>
    );
  }
  if (doc.mime.startsWith('image/')) {
    return <img src={url} alt={doc.fileName} style={{ width: '100%', maxHeight: 280, objectFit: 'contain', background: '#f1f5f9', borderBottom: '1px solid var(--border)' }} />;
  }
  if (doc.mime === 'application/pdf') {
    return <iframe src={url} title={doc.fileName} style={{ width: '100%', height: 300, border: 0, borderBottom: '1px solid var(--border)' }} />;
  }
  return (
    <div style={{ height: 200, display: 'grid', placeItems: 'center', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
      <button className="btn btn-sm" onClick={() => openDoc(doc)}>Buka file</button>
    </div>
  );
}
