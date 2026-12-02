import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { X, FileText, CheckCircle2, ShieldCheck, Upload, ExternalLink, Pencil, Save, History, FolderOpen } from 'lucide-react';
import { db } from '../../lib/db';
import { useApp } from '../../lib/context';
import { nextStatuses, restoreParcelGeometry, setDocumentStatus, transitionParcel, updateParcelAttributes, uploadDocument } from '../../lib/actions';
import { DOC_TYPES, DOC_RULES, RIGHT_TYPES, STATUS_MAP } from '../../lib/constants';
import { fmtDate, fmtDateTime, fmtHa, fmtIDRFull, fmtPct, relativeDays } from '../../lib/format';
import type { DocStatus, DocumentRec, ParcelStatus } from '../../lib/types';
import { StatusChip, ProgressBar, EmptyState } from '../../components/ui';

export function ParcelDrawer({ parcelId, onClose, onEditGeometry, onSplit }: {
  parcelId: string;
  onClose: () => void;
  onEditGeometry?: () => void;
  onSplit?: () => void;
}) {
  const { can, actor, role, setPage, setFocusDocParcelId } = useApp();
  const parcel = useLiveQuery(() => db.parcels.get(parcelId), [parcelId]);
  const site = useLiveQuery(async () => (parcel ? db.sites.get(parcel.siteId) : undefined), [parcel?.siteId]);
  const history = useLiveQuery(
    () => db.statusHistory.where('parcelId').equals(parcelId).toArray().then((h) => h.sort((a, b) => b.at.localeCompare(a.at))),
    [parcelId],
  ) ?? [];
  const docs = useLiveQuery(
    () => db.documents.where('parcelId').equals(parcelId).toArray().then((d) => d.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))),
    [parcelId],
  ) ?? [];
  const geomHistory = useLiveQuery(
    () => db.parcelGeomHistory.where('parcelId').equals(parcelId).toArray().then((h) => h.sort((a, b) => b.at.localeCompare(a.at))),
    [parcelId],
  ) ?? [];

  const [tab, setTab] = useState<'summary' | 'history' | 'docs' | 'geom'>('summary');
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ ownerName: '', village: '', district: '', certNo: '', rightType: '', areaDoc: 0, value: 0 });
  const [toStatus, setToStatus] = useState<ParcelStatus | ''>('');
  const [note, setNote] = useState('');
  const [overrideDocs, setOverrideDocs] = useState(false);
  const [docType, setDocType] = useState(DOC_TYPES[0]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const drawerRef = useRef<HTMLElement>(null);
  const msgTimer = useRef<number | null>(null);

  const flash = (m: string) => {
    setMsg(m);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(''), 4500);
  };

  useEffect(() => () => {
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]):not(.hidden), select:not([disabled]), textarea:not([disabled]), a[href]',
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const first = drawerRef.current?.querySelector<HTMLElement>('button:not([disabled])');
    first?.focus();
  }, [parcelId]);

  useEffect(() => {
    if (!parcel) return;
    setForm({
      ownerName: parcel.ownerName,
      village: parcel.village,
      district: parcel.district,
      certNo: parcel.certNo,
      rightType: parcel.rightType,
      areaDoc: parcel.areaDoc,
      value: parcel.value,
    });
    setToStatus('');
    setNote('');
  }, [parcel?.id]);

  if (!parcel) return null;
  const def = STATUS_MAP[parcel.status];
  const canEdit = can('parcel.edit');
  const canTransition = can('parcel.edit');
  const required = DOC_RULES[parcel.status];
  const presentTypes = new Set(docs.map((d) => d.type));
  const verifiedTypes = new Set(docs.filter((d) => d.status === 'verified' || d.status === 'approved').map((d) => d.type));
  const missing = required.filter((t) => !presentTypes.has(t));
  const areaDiff = parcel.areaSurvey - parcel.areaDoc;
  const areaPct = parcel.areaDoc ? (areaDiff / parcel.areaDoc) * 100 : 0;

  const saveEdit = async () => {
    if (!form.ownerName.trim()) { flash('Nama pemilik wajib diisi.'); return; }
    if (!Number.isFinite(form.areaDoc) || form.areaDoc < 0) { flash('Luas surat tidak boleh negatif.'); return; }
    if (!Number.isFinite(form.value) || form.value < 0) { flash('Nilai tidak boleh negatif.'); return; }
    setBusy(true);
    try {
      await updateParcelAttributes({ parcel, patch: form, actor, role });
      setEdit(false);
      flash('Atribut tersimpan.');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setBusy(false);
    }
  };

  const doTransition = async () => {
    if (!toStatus) return;
    setBusy(true);
    try {
      await transitionParcel({ parcel, to: toStatus, actor, role, note: note || undefined, override: overrideDocs });
      setToStatus('');
      setNote('');
      setOverrideDocs(false);
      flash('Status diperbarui.');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Gagal mengubah status.');
    } finally {
      setBusy(false);
    }
  };

  const openDoc = (doc: DocumentRec) => {
    if (!doc.blob) {
      flash('File contoh tidak disertakan pada data seed.');
      return;
    }
    const url = URL.createObjectURL(doc.blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const onUpload = async (file: File) => {
    setBusy(true);
    try {
      await uploadDocument({ parcel, type: docType, file, actor, role });
      flash(`Dokumen ${docType} diunggah.`);
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Gagal mengunggah.');
    } finally {
      setBusy(false);
    }
  };

  const docAction = async (doc: DocumentRec, status: DocStatus) => {
    setBusy(true);
    try {
      await setDocumentStatus({ doc, status, actor, role });
      flash(status === 'verified' ? 'Dokumen diverifikasi.' : 'Dokumen disetujui.');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Gagal mengubah status dokumen.');
    } finally {
      setBusy(false);
    }
  };

  const restoreGeom = async (historyId: number) => {
    const reason = window.prompt('Alasan restore geometri', 'Kembalikan ke versi sebelumnya');
    if (!reason) return;
    setBusy(true);
    try {
      await restoreParcelGeometry({ parcel, historyId, actor, role, reason });
      flash('Geometri dipulihkan.');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Gagal restore geometri.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="drawer" ref={drawerRef} role="dialog" aria-modal="true" aria-label={`Detail persil ${parcel.code}`}>
      <div className="drawer-hd">
        <div>
          <div className="row" style={{ gap: 7 }}>
            <span style={{ fontWeight: 800, fontSize: 14 }}>{parcel.code}</span>
            <StatusChip status={parcel.status} />
          </div>
          <div className="tiny muted" style={{ marginTop: 3 }}>
            {site?.name} &middot; {parcel.village}, {parcel.district}
          </div>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Tutup detail persil"><X size={17} /></button>
      </div>

      <div className="tabs" style={{ padding: '0 8px' }} role="tablist" aria-label="Bagian detail persil">
        <button role="tab" aria-selected={tab === 'summary'} className={tab === 'summary' ? 'active' : ''} onClick={() => setTab('summary')}>Ringkasan</button>
        <button role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Riwayat ({history.length})</button>
        <button role="tab" aria-selected={tab === 'geom'} className={tab === 'geom' ? 'active' : ''} onClick={() => setTab('geom')}>Geometri ({geomHistory.length})</button>
        <button role="tab" aria-selected={tab === 'docs'} className={tab === 'docs' ? 'active' : ''} onClick={() => setTab('docs')}>Dokumen ({docs.length})</button>
      </div>

      <div className="drawer-bd" role="tabpanel">
        {msg ? <div className="alert alert-info" style={{ marginBottom: 12 }} role="status" aria-live="polite">{msg}</div> : null}

        {tab === 'summary' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div className="row-between tiny muted" style={{ marginBottom: 5 }}>
                <span>Progres tahap</span><strong>{fmtPct(parcel.progress, 0)}</strong>
              </div>
              <ProgressBar value={parcel.progress} color={def.color} />
            </div>

            <div className="grid g2" style={{ gap: 8 }}>
              <Metric label="Luas surat" value={fmtHa(parcel.areaDoc)} />
              <Metric label="Luas ukur" value={fmtHa(parcel.areaSurvey)} />
              <Metric label="Luas geometri" value={fmtHa(parcel.areaGeom)} />
              <Metric label="Nilai" value={fmtIDRFull(parcel.value)} />
            </div>

            <div className={Math.abs(areaPct) > 5 ? 'alert alert-warn' : 'alert alert-ok'} style={{ fontSize: 12 }}>
              Selisih luas ukur vs surat: {areaDiff >= 0 ? '+' : ''}{fmtHa(areaDiff)} ({fmtPct(areaPct)})
            </div>

            {!edit ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <Row label="Pemilik" value={parcel.ownerName} />
                <Row label="Sertifikat" value={parcel.certNo || '—'} />
                <Row label="Jenis hak" value={parcel.rightType} />
                <Row label="Desa / Kecamatan" value={`${parcel.village} / ${parcel.district}`} />
                <Row label="Sumber geometri" value={`${parcel.geomSource} (±${parcel.accuracy} m)`} />
                <Row label="Diperbarui" value={`${fmtDate(parcel.updatedAt)} (${relativeDays(parcel.updatedAt)})`} />
                {canEdit ? (
                  <button className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setEdit(true)}>
                    <Pencil size={13} /> Edit atribut
                  </button>
                ) : null}
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {can('geometry.edit') && onEditGeometry ? (
                    <button className="btn btn-sm" onClick={onEditGeometry}><Pencil size={13} /> Edit geometri</button>
                  ) : null}
                  {can('geometry.edit') && onSplit ? (
                    <button className="btn btn-sm" onClick={onSplit}>Split</button>
                  ) : null}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Field label="Pemilik"><input className="input" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} /></Field>
                <div className="grid g2" style={{ gap: 8 }}>
                  <Field label="Desa"><input className="input" value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} /></Field>
                  <Field label="Kecamatan"><input className="input" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} /></Field>
                </div>
                <div className="grid g2" style={{ gap: 8 }}>
                  <Field label="Sertifikat"><input className="input" value={form.certNo} onChange={(e) => setForm({ ...form, certNo: e.target.value })} /></Field>
                  <Field label="Jenis hak">
                    <select className="select" value={form.rightType} onChange={(e) => setForm({ ...form, rightType: e.target.value })}>
                      {RIGHT_TYPES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </Field>
                </div>
                <div className="grid g2" style={{ gap: 8 }}>
                  <Field label="Luas surat (m²)"><input className="input" type="number" value={form.areaDoc} onChange={(e) => setForm({ ...form, areaDoc: Number(e.target.value) })} /></Field>
                  <Field label="Nilai (Rp)"><input className="input" type="number" min={0} value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} /></Field>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn btn-primary btn-sm" disabled={busy} onClick={saveEdit}><Save size={13} /> Simpan</button>
                  <button className="btn btn-sm" onClick={() => setEdit(false)}>Batal</button>
                </div>
              </div>
            )}

            {canTransition ? (
              <div className="card" style={{ padding: 12, background: 'var(--surface-2)' }}>
                <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 8 }}>Ubah status</div>
                <select className="select" style={{ width: '100%' }} value={toStatus} onChange={(e) => setToStatus(e.target.value as ParcelStatus)} aria-label="Pilih status berikutnya">
                  <option value="">Pilih status berikutnya…</option>
                  {nextStatuses(parcel.status).map((s) => <option key={s} value={s}>{STATUS_MAP[s].label}</option>)}
                </select>
                <input className="input" style={{ width: '100%', marginTop: 7 }} placeholder="Catatan (opsional)" value={note} onChange={(e) => setNote(e.target.value)} />
                <button className="btn btn-primary btn-sm" style={{ marginTop: 8 }} disabled={!toStatus || busy} onClick={doTransition}>
                  Terapkan perubahan status
                </button>
                {role === 'admin' ? (
                  <label className="row tiny muted" style={{ gap: 6, marginTop: 8 }}>
                    <input type="checkbox" checked={overrideDocs} onChange={(e) => setOverrideDocs(e.target.checked)} />
                    Override dokumen (Administrator)
                  </label>
                ) : null}
                <button
                  className="btn btn-sm btn-ghost" style={{ marginTop: 4 }}
                  onClick={() => { setFocusDocParcelId(parcel.id); setPage('docs'); onClose(); }}
                >
                  Lengkapi dokumen persil ini
                </button>
              </div>
            ) : null}

            <div>
              <div className="row-between" style={{ marginBottom: 6 }}>
                <span style={{ fontWeight: 700, fontSize: 12.5 }}>Kelengkapan dokumen tahap ini</span>
                <span className="tiny muted">{required.length - missing.length}/{required.length}</span>
              </div>
              {required.length === 0 ? <div className="tiny muted">Belum ada dokumen wajib pada tahap ini.</div> : null}
              {required.map((t) => (
                <div key={t} className="check-item">
                  {verifiedTypes.has(t)
                    ? <CheckCircle2 size={14} color="#15803d" />
                    : presentTypes.has(t)
                      ? <CheckCircle2 size={14} color="#1d4ed8" />
                      : <span style={{ width: 14, height: 14, borderRadius: '50%', border: '1.5px solid #cbd5e1' }} />}
                  <span style={{ flex: 1 }}>{t}</span>
                  {!presentTypes.has(t) ? <span className="badge" style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}>kurang</span> : !verifiedTypes.has(t) ? <span className="badge" style={{ color: '#1e40af', background: '#eff6ff', borderColor: '#bfdbfe' }}>belum verifikasi</span> : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {tab === 'history' ? (
          <div>
            {history.length === 0 ? <EmptyState icon={<History size={18} />} title="Belum ada riwayat" /> : null}
            {history.map((h) => (
              <div key={h.id} style={{ display: 'flex', gap: 10, paddingBottom: 14 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: STATUS_MAP[h.to].color, marginTop: 4 }} />
                  <span style={{ width: 1, flex: 1, background: 'var(--border)', marginTop: 4 }} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {h.from ? `${STATUS_MAP[h.from].short} → ` : ''}{STATUS_MAP[h.to].label}
                  </div>
                  <div className="tiny muted">{fmtDateTime(h.at)} · {h.actor}</div>
                  {h.note ? <div className="tiny" style={{ marginTop: 3, color: 'var(--text)' }}>{h.note}</div> : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'geom' ? (
          <div>
            <div className="row" style={{ gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              {can('geometry.edit') && onEditGeometry ? (
                <button className="btn btn-sm" onClick={onEditGeometry}><Pencil size={13} /> Edit geometri</button>
              ) : null}
              {can('geometry.edit') && onSplit ? (
                <button className="btn btn-sm" onClick={onSplit}>Split persil</button>
              ) : null}
            </div>
            <div className="alert alert-info" style={{ fontSize: 11.5, marginBottom: 10 }}>
              Setiap perubahan geometri dicatat. Restore akan memvalidasi ulang terhadap overlap, batas site, dan self-intersection.
            </div>
            {geomHistory.length === 0 ? (
              <EmptyState title="Belum ada perubahan geometri" hint="Riwayat muncul setelah geometri diedit, split, merge, atau restore." />
            ) : geomHistory.map((h) => (
              <div key={h.id} className="row-between" style={{ padding: '9px 0', borderBottom: '1px solid #f1f5f9', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="badge">{h.changeType}</span>
                    <strong style={{ fontSize: 12 }}>{fmtHa(h.areaGeom)}</strong>
                  </div>
                  <div className="tiny muted">{fmtDateTime(h.at)} · {h.actor}</div>
                  <div className="tiny" style={{ marginTop: 2 }}>{h.reason}</div>
                </div>
                {can('geometry.edit') ? (
                  <button className="btn btn-sm" disabled={busy} onClick={() => restoreGeom(h.id!)}>Restore</button>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'docs' ? (
          <div>
            {can('document.upload') ? (
              <div className="card" style={{ padding: 12, marginBottom: 12 }}>
                <div className="tiny" style={{ fontWeight: 700, marginBottom: 6 }}>Unggah dokumen (versi baru)</div>
                <div className="row" style={{ gap: 6 }}>
                  <select className="select" value={docType} onChange={(e) => setDocType(e.target.value)} style={{ flex: 1 }} aria-label="Jenis dokumen">
                    {DOC_TYPES.map((t) => <option key={t}>{t}</option>)}
                  </select>
                  <button className="btn btn-sm" onClick={() => fileRef.current?.click()} disabled={busy}>
                    <Upload size={13} /> Pilih file
                  </button>
                </div>
                <input
                  ref={fileRef} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUpload(f);
                    e.target.value = '';
                  }}
                />
              </div>
            ) : null}

            {docs.length === 0 ? <EmptyState icon={<FolderOpen size={18} />} title="Belum ada dokumen" hint="Dokumen yang diunggah akan tersimpan di perangkat ini." /> : null}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {docs.map((d) => (
                <div key={d.id} className="doc-item">
                  <FileText size={17} color="var(--muted)" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.type}</span>
                      <span className="badge">v{d.version}</span>
                    </div>
                    <div className="tiny muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {d.fileName} · {relativeDays(d.uploadedAt)}
                    </div>
                    <div className="row" style={{ gap: 4, marginTop: 4 }}>
                      <span className="chip" style={{
                        background: d.status === 'approved' ? '#f0fdf4' : d.status === 'verified' ? '#eff6ff' : '#f8fafc',
                        color: d.status === 'approved' ? '#166534' : d.status === 'verified' ? '#1e40af' : '#64748b',
                        borderColor: 'var(--border)',
                      }}>{d.status === 'approved' ? 'Disetujui' : d.status === 'verified' ? 'Terverifikasi' : 'Diunggah'}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <button className="btn btn-sm btn-ghost" onClick={() => openDoc(d)} title="Buka" aria-label={`Buka ${d.type}`}><ExternalLink size={13} /></button>
                    {d.status === 'uploaded' && can('document.verify') ? (
                      <button className="btn btn-sm" onClick={() => docAction(d, 'verified')} disabled={busy} aria-label={`Verifikasi ${d.type}`} title="Verifikasi"><ShieldCheck size={13} /></button>
                    ) : null}
                    {d.status === 'verified' && can('document.approve') ? (
                      <button className="btn btn-sm" onClick={() => docAction(d, 'approved')} disabled={busy} aria-label={`Setujui ${d.type}`} title="Setujui"><CheckCircle2 size={13} /></button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="card" style={{ padding: '9px 11px', boxShadow: 'none', background: 'var(--surface-2)' }}>
      <div className="tiny muted">{label}</div>
      <div style={{ fontWeight: 700, fontSize: 12.5, marginTop: 2 }}>{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="row-between" style={{ gap: 12, fontSize: 12.5 }}>
      <span className="muted">{label}</span>
      <span style={{ fontWeight: 600, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span className="tiny muted">{label}</span>
      {children}
    </label>
  );
}

