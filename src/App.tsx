import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { AppProvider, useApp } from './lib/context';
import { ensureSettings } from './lib/db';
import { ensureSeed, ensurePenajamData } from './lib/seed';
import { Layout } from './components/Layout';
import { AppGuards } from './components/AppGuards';
import { BrandWatermark } from './components/BrandWatermark';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { MapPage } from './features/map/MapPage';
import { ShpPage } from './features/shp/ShpPage';
import { DocsPage } from './features/docs/DocsPage';
import { UsersPage } from './features/users/UsersPage';
import { AuditPage } from './features/audit/AuditPage';
import { SettingsPage } from './features/settings/SettingsPage';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('App error', error, info); }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 40, fontFamily: 'Inter, sans-serif' }}>
          <h2 style={{ marginBottom: 8 }}>Terjadi kesalahan pada tampilan</h2>
          <p style={{ color: '#64748b', fontSize: 13 }}>{this.state.error.message}</p>
          <button className="btn" style={{ marginTop: 12 }} onClick={() => window.location.reload()}>Muat ulang</button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Shell() {
  const { page } = useApp();
  switch (page) {
    case 'dashboard': return <DashboardPage />;
    case 'map': return <MapPage />;
    case 'shp': return <ShpPage />;
    case 'docs': return <DocsPage />;
    case 'users': return <UsersPage />;
    case 'audit': return <AuditPage />;
    case 'settings': return <SettingsPage />;
    default: return <DashboardPage />;
  }
}

function Splash({ error }: { error?: string }) {
  return (
    <div style={{
      height: '100vh', display: 'grid', placeItems: 'center',
      background: 'radial-gradient(1200px 600px at 20% 0%, #ecfdf3, #f6f7f9 60%)',
    }}>
      <div style={{ textAlign: 'center', maxWidth: 420, padding: 24 }}>
        <img
          src={`${import.meta.env.BASE_URL}brand/alenkosa-lockup.png`}
          alt="Alenkosa"
          style={{ width: 230, maxWidth: '80vw', height: 'auto', margin: '0 auto 16px', display: 'block' }}
        />
        <div style={{ fontFamily: 'Plus Jakarta Sans', fontWeight: 800, fontSize: 20 }}>MineGIS</div>
        <div style={{ color: '#64748b', fontSize: 12.5, marginTop: 4 }}>Monitoring Land Acquisition</div>
        {error ? (
          <>
            <div className="alert alert-danger" style={{ marginTop: 16, textAlign: 'left' }}>{error}</div>
            <button className="btn" style={{ marginTop: 12 }} onClick={() => window.location.reload()}>Coba lagi</button>
          </>
        ) : (
          <div style={{ color: '#94a3b8', fontSize: 12, marginTop: 18 }}>Menyiapkan data lokal…</div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;
    ensureSeed()
      .then(() => ensureSettings())
      .then(() => ensurePenajamData())
      .then(() => { if (!cancelled) setReady(true); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Gagal menyiapkan data.'); });
    return () => { cancelled = true; };
  }, []);

  if (!ready) return <Splash error={error} />;

  return (
    <ErrorBoundary>
      <AppProvider>
        <AppGuards />
        <Layout>
          <Shell />
        </Layout>
        <BrandWatermark />
      </AppProvider>
    </ErrorBoundary>
  );
}
