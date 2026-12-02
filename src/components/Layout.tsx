import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  LayoutDashboard, Map as MapIcon, Layers, FolderOpen, Users, History, Search,
  RefreshCw, ShieldCheck, Settings as SettingsIcon, WifiOff, X, Menu,
} from 'lucide-react';
import { db } from '../lib/db';
import { useApp } from '../lib/context';
import { ROLE_DEFS } from '../lib/constants';
import { reseed } from '../lib/seed';
import type { PageId, Role } from '../lib/types';
import { ExportMenu } from './ExportMenu';
import { NotificationBell } from './NotificationBell';
import { GlobalSearch } from './GlobalSearch';

const NAV: { id: PageId; label: string; icon: ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
  { id: 'map', label: 'Peta', icon: <MapIcon size={17} /> },
  { id: 'shp', label: 'Update SHP', icon: <Layers size={17} /> },
  { id: 'docs', label: 'Dokumen', icon: <FolderOpen size={17} /> },
  { id: 'users', label: 'Pengguna & Peran', icon: <Users size={17} /> },
  { id: 'audit', label: 'Riwayat Aktivitas', icon: <History size={17} /> },
  { id: 'settings', label: 'Pengaturan', icon: <SettingsIcon size={17} /> },
];

export function Layout({ children }: { children: ReactNode }) {
  const {
    page, setPage, siteId, setSiteId, role, setRole, can, actor,
    mapPreset, setMapPreset, docsFilter, setDocsFilter,
  } = useApp();
  const sites = useLiveQuery(() => db.sites.toArray(), []) ?? [];
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [resetting, setResetting] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const [mobileMore, setMobileMore] = useState(false);
  const contentRef = useRef<HTMLElement>(null);

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
    setMobileMore(false);
  }, [page]);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (siteId !== 'all' && sites.length > 0 && !sites.some((s) => s.id === siteId)) {
      setSiteId('all');
    }
  }, [siteId, sites, setSiteId]);

  useEffect(() => {
    if (page !== 'settings' || can('settings.manage')) return;
    setPage('dashboard');
  }, [page, can, setPage]);

  useEffect(() => {
    if (page !== 'map' && mapPreset) setMapPreset(null);
    if (page !== 'docs' && docsFilter) setDocsFilter(null);
  }, [page, mapPreset, setMapPreset, docsFilter, setDocsFilter]);

  useEffect(() => {
    if (!mobileSearch) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileSearch(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileSearch]);

  useEffect(() => {
    if (!mobileMore) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileMore(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMore]);

  const onReset = async () => {
    if (!confirm('Reset seluruh data lokal ke data contoh? Tindakan ini tidak dapat dibatalkan.')) return;
    setResetting(true);
    try {
      await reseed();
      window.location.reload();
    } catch (e) {
      setResetting(false);
      alert(e instanceof Error ? `Reset gagal: ${e.message}` : 'Reset gagal.');
    }
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <img src={`${import.meta.env.BASE_URL}brand/alenkosa-icon-white.png`} alt="" />
          </div>
          <div className="brand-text">
            <div className="brand-name">MineGIS</div>
            <div className="brand-sub">by Alenkosa</div>
          </div>
        </div>
        <nav className="nav">
          <div className="nav-label">Monitoring</div>
          {NAV.slice(0, 4).map((item) => (
            <button
              key={item.id}
              className={`nav-item ${page === item.id ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
              title={item.label}
              aria-current={page === item.id ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
          <div className="nav-label">Administrasi</div>
          {NAV.slice(4).filter((item) => item.id !== 'settings' || can('settings.manage')).map((item) => (
            <button
              key={item.id}
              className={`nav-item ${page === item.id ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
              title={item.label}
              aria-current={page === item.id ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span>Data tersimpan lokal</span>
          </div>
          {can('data.reset') ? (
            <button className="nav-item" onClick={onReset} disabled={resetting} style={{ padding: '7px 8px', fontSize: 11.5 }}>
              <RefreshCw size={14} /> <span>{resetting ? 'Memuat data…' : 'Reset data contoh'}</span>
            </button>
          ) : null}
          <div className="brand-credit">
            <img src={`${import.meta.env.BASE_URL}brand/alenkosa-icon-white.png`} alt="" />
            <span>Powered by Alenkosa</span>
          </div>
          <div style={{ marginTop: 8, fontSize: 10, color: '#8fb3a0' }}>MineGIS v1.0</div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <img className="brand-mobile" src={`${import.meta.env.BASE_URL}brand/alenkosa-icon.png`} alt="Alenkosa" />
          <select className="select" value={siteId} onChange={(e) => setSiteId(e.target.value)} aria-label="Pilih site">
            <option value="all">Semua site</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>

          <button
            className="btn btn-ghost btn-icon mobile-search-btn"
            onClick={() => setMobileSearch(true)}
            aria-label="Buka pencarian"
            title="Cari"
          >
            <Search size={16} />
          </button>

          <div className="topbar-search">
            <GlobalSearch />
          </div>

          <div style={{ marginLeft: 'auto' }} className="row">
            <NotificationBell />
            <ExportMenu />
            <div className="row" style={{ gap: 0, border: '1px solid var(--border)', borderRadius: 9, overflow: 'hidden' }}>
              <div className="avatar" style={{ margin: '3px 3px 3px 6px', width: 26, height: 26 }}>
                {actor.split(' ').map((p) => p[0]).slice(0, 2).join('')}
              </div>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="select"
                style={{ border: 0, height: 34, paddingLeft: 6, fontSize: 12, fontWeight: 600, background: 'transparent' }}
                aria-label="Ganti peran"
                title="Ganti peran"
              >
                {(Object.keys(ROLE_DEFS) as Role[]).map((r) => (
                  <option key={r} value={r}>{ROLE_DEFS[r].short}</option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main className="content" ref={contentRef}>
          {!online ? (
            <div className="alert alert-warn" style={{ marginBottom: 12 }}>
              <WifiOff size={15} />
              <span>Mode offline: data lokal tetap tersedia. Basemap satelit membutuhkan koneksi.</span>
            </div>
          ) : null}
          {role === 'executive' ? (
            <div className="alert alert-info" style={{ marginBottom: 14 }}>
              <ShieldCheck size={15} />
              <span>Tampilan eksekutif: ringkasan progres dan pengecualian. Gunakan pemilih peran untuk pratinjau peran lain.</span>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <nav className="mobile-bottom-nav" aria-label="Navigasi utama">
        {NAV.slice(0, 4).map((item) => (
          <button
            key={item.id}
            className={`mobile-nav-item ${page === item.id ? 'active' : ''}`}
            onClick={() => setPage(item.id)}
            aria-current={page === item.id ? 'page' : undefined}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
        <button
          className={`mobile-nav-item ${['users', 'audit', 'settings'].includes(page) ? 'active' : ''}`}
          onClick={() => setMobileMore(true)}
          aria-expanded={mobileMore}
        >
          <Menu size={17} />
          <span>Lainnya</span>
        </button>
      </nav>

      {mobileMore ? (
        <>
          <div className="mobile-more-backdrop" onClick={() => setMobileMore(false)} />
          <div className="mobile-more-sheet" role="dialog" aria-modal="true" aria-label="Menu lainnya">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <img src={`${import.meta.env.BASE_URL}brand/alenkosa-lockup.png`} alt="Alenkosa" style={{ width: 132, height: 'auto' }} />
              <button className="btn btn-ghost btn-icon" onClick={() => setMobileMore(false)} aria-label="Tutup menu">
                <X size={16} />
              </button>
            </div>
            <div className="mobile-more-list">
              {NAV.slice(4).filter((item) => item.id !== 'settings' || can('settings.manage')).map((item) => (
                <button
                  key={item.id}
                  className={`mobile-more-item ${page === item.id ? 'active' : ''}`}
                  onClick={() => { setPage(item.id); setMobileMore(false); }}
                  aria-current={page === item.id ? 'page' : undefined}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
              {can('data.reset') ? (
                <button className="mobile-more-item danger" onClick={onReset} disabled={resetting}>
                  <RefreshCw size={17} />
                  <span>{resetting ? 'Memuat data…' : 'Reset data contoh'}</span>
                </button>
              ) : null}
            </div>
          </div>
        </>
      ) : null}


      {mobileSearch ? (
        <div className="mobile-search-overlay" role="dialog" aria-modal="true" aria-label="Pencarian global">
          <div className="mobile-search-panel">
            <div className="row-between" style={{ marginBottom: 10 }}>
              <strong style={{ fontSize: 13 }}>Pencarian</strong>
              <button className="btn btn-ghost btn-icon" onClick={() => setMobileSearch(false)} aria-label="Tutup pencarian">
                <X size={16} />
              </button>
            </div>
            <GlobalSearch autoFocus onNavigate={() => setMobileSearch(false)} />
          </div>
        </div>
      ) : null}

      {resetting ? (
        <div className="modal-backdrop" style={{ zIndex: 120 }}>
          <div className="card card-pad" style={{ textAlign: 'center', minWidth: 280 }}>
            <div style={{ fontWeight: 800, marginBottom: 4 }}>Memuat data contoh…</div>
            <div className="tiny muted">Menyiapkan kecamatan, persil, dokumen, dan layer referensi. Jangan tutup halaman.</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
