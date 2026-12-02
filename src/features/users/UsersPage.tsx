import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Plus, ShieldCheck, UserPlus, X } from 'lucide-react';
import { db, logAudit } from '../../lib/db';
import { PERMISSIONS, useApp } from '../../lib/context';
import { ROLE_DEFS } from '../../lib/constants';
import { relativeDays } from '../../lib/format';
import { uid } from '../../lib/geo';
import type { AppUser, Role } from '../../lib/types';

const ROLES: Role[] = ['executive', 'pmo', 'steward', 'surveyor', 'admin'];

const PERM_LABELS: Record<string, string> = {
  'dataset.upload': 'Unggah SHP',
  'dataset.review': 'Review diff SHP',
  'dataset.publish': 'Publish / rollback SHP',
  'document.upload': 'Unggah dokumen',
  'document.verify': 'Verifikasi dokumen',
  'document.approve': 'Setujui dokumen',
  'parcel.edit': 'Ubah atribut persil',
  'geometry.edit': 'Ubah geometri',
  'user.manage': 'Kelola pengguna',
  'data.reset': 'Reset data',
  'report.export': 'Ekspor laporan',
};

export function UsersPage() {
  const { can, actor, role } = useApp();
  const users = useLiveQuery(() => db.users.toArray(), []) ?? [];
  const sites = useLiveQuery(() => db.sites.toArray(), []) ?? [];
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'executive' as Role, site: 'all' });
  const [formError, setFormError] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const updateUser = async (u: AppUser, patch: Partial<AppUser>) => {
    try {
      await db.users.update(u.id, patch);
      await logAudit({
        actor, role, action: 'user.update', entity: 'user', entityId: u.id,
        detail: Object.keys(patch).map((k) => `${k}=${String((patch as any)[k])}`).join(', '),
      });
      setMsg('Perubahan pengguna tersimpan.');
    } catch (e) {
      setMsg(e instanceof Error ? `Gagal menyimpan: ${e.message}` : 'Gagal menyimpan perubahan pengguna.');
    }
  };

  const addUser = async () => {
    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    if (!name || !email) { setFormError('Nama dan email wajib diisi.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setFormError('Format email tidak valid.'); return; }
    if (users.some((u) => u.email.toLowerCase() === email)) { setFormError('Email sudah terdaftar.'); return; }
    setFormError('');
    const user: AppUser = {
      id: uid('u-'),
      name,
      email,
      role: form.role,
      siteIds: form.site === 'all' ? 'all' : [form.site],
      active: true,
      lastActiveAt: new Date().toISOString(),
    };
    try {
      await db.users.put(user);
      await logAudit({ actor, role, action: 'user.create', entity: 'user', entityId: user.id, detail: `${user.name} (${user.role})` });
      setOpen(false);
      setFormError('');
      setForm({ name: '', email: '', role: 'executive', site: 'all' });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Gagal menyimpan pengguna.');
    }
  };

  const manage = can('user.manage');

  return (
    <div>
      <div className="row-between" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 800 }}>Pengguna &amp; Peran</h1>
          <div className="tiny muted">Kelola akun, peran, dan cakupan akses per site.</div>
        </div>
        {manage ? (
          <button className="btn btn-primary btn-sm" onClick={() => { setFormError(''); setOpen(true); }}><UserPlus size={14} /> Tambah pengguna</button>
        ) : null}
      </div>

      {msg ? <div className={`alert ${msg.startsWith('Gagal') ? 'alert-danger' : 'alert-ok'}`} style={{ marginBottom: 12 }} role="status" aria-live="polite">{msg}</div> : null}

      <div className="card">
        <div className="card-hd">
          <div>
            <div className="card-title">Daftar pengguna</div>
            <div className="card-sub">{users.length} akun terdaftar</div>
          </div>
          <ShieldCheck size={16} color="var(--muted)" />
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Peran</th>
                <th>Akses site</th>
                <th>Status</th>
                <th>Terakhir aktif</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="row" style={{ gap: 8 }}>
                      <div className="avatar">{u.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</div>
                      <span style={{ fontWeight: 600 }}>{u.name}</span>
                    </div>
                  </td>
                  <td className="muted">{u.email}</td>
                  <td>
                    {manage ? (
                      <select
                        className="select" style={{ height: 30, fontSize: 12 }}
                        value={u.role}
                        onChange={(e) => updateUser(u, { role: e.target.value as Role })}
                      >
                        {ROLES.map((r) => <option key={r} value={r}>{ROLE_DEFS[r].short}</option>)}
                      </select>
                    ) : <span className="badge">{ROLE_DEFS[u.role].short}</span>}
                  </td>
                  <td className="tiny muted">
                    {u.siteIds === 'all' ? 'Semua site' : u.siteIds.map((id) => sites.find((s) => s.id === id)?.name ?? id).join(', ')}
                  </td>
                  <td>
                    <button
                      disabled={!manage}
                      className="chip"
                      onClick={() => updateUser(u, { active: !u.active })}
                      aria-pressed={u.active}
                      aria-label={`${u.active ? 'Nonaktifkan' : 'Aktifkan'} ${u.name}`}
                      style={{
                        background: u.active ? '#f0fdf4' : '#f8fafc',
                        color: u.active ? '#166534' : '#64748b',
                        borderColor: u.active ? '#bbf7d0' : 'var(--border)',
                      }}
                    >
                      <span className="chip-dot" style={{ background: u.active ? '#15803d' : '#94a3b8' }} />
                      {u.active ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </td>
                  <td className="tiny muted">{u.lastActiveAt ? relativeDays(u.lastActiveAt) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-hd">
          <div>
            <div className="card-title">Matriks izin per peran</div>
            <div className="card-sub">Ringkasan kemampuan setiap peran pada antarmuka</div>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Kemampuan</th>
                {ROLES.map((r) => <th key={r} style={{ textAlign: 'center' }}>{ROLE_DEFS[r].short}</th>)}
              </tr>
            </thead>
            <tbody>
              {Object.entries(PERM_LABELS).map(([perm, label]) => (
                <tr key={perm}>
                  <td>{label}</td>
                  {ROLES.map((r) => (
                    <td key={r} style={{ textAlign: 'center' }}>
                      {PERMISSIONS[r].includes(perm as any)
                        ? <Check size={14} color="#15803d" />
                        : <X size={13} color="#cbd5e1" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {!manage ? (
        <div className="alert alert-info" style={{ marginTop: 12 }}>
          Hanya Administrator yang dapat mengubah pengguna. Ganti peran untuk mengelola.
        </div>
      ) : null}

      {open ? (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="card" role="dialog" aria-modal="true" aria-label="Tambah pengguna" style={{ width: 420, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
            <div className="card-hd">
              <div className="card-title">Tambah pengguna</div>
              <button className="btn btn-ghost btn-icon" onClick={() => setOpen(false)} aria-label="Tutup"><X size={16} /></button>
            </div>
            <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {formError ? <div className="alert alert-danger">{formError}</div> : null}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="tiny muted">Nama</span>
                <input className="input" autoFocus value={form.name} onChange={(e) => { setForm({ ...form, name: e.target.value }); setFormError(''); }} aria-invalid={Boolean(formError && !form.name.trim())} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="tiny muted">Email</span>
                <input className="input" type="email" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setFormError(''); }} aria-invalid={Boolean(formError)} />
              </label>
              <div className="grid g2" style={{ gap: 9 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="tiny muted">Peran</span>
                  <select className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_DEFS[r].short}</option>)}
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="tiny muted">Akses site</span>
                  <select className="select" value={form.site} onChange={(e) => setForm({ ...form, site: e.target.value })}>
                    <option value="all">Semua site</option>
                    {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button className="btn btn-sm" onClick={() => setOpen(false)}>Batal</button>
                <button className="btn btn-primary btn-sm" onClick={addUser}><Plus size={13} /> Simpan</button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
