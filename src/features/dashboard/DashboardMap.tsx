import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, X, MapPin, Building2, Home, ChevronDown } from 'lucide-react';
import { ArcGisMap } from '../map/ArcGisMap';
import { ParcelDrawer } from '../parcels/ParcelDrawer';
import { StatusChip, ProgressBar } from '../../components/ui';
import { useApp } from '../../lib/context';
import { STATUS_MAP, STATUSES } from '../../lib/constants';
import { fmtHa, fmtPct, fmtInt } from '../../lib/format';
import { isRealized } from '../../lib/metrics';
import type { Parcel, Site } from '../../lib/types';

type Popup =
  | { kind: 'parcel'; id: string; x: number; y: number }
  | { kind: 'site'; id: string; x: number; y: number }
  | { kind: 'village'; name: string; x: number; y: number };

export function DashboardMap({
  parcels, sites, siteId,
}: {
  parcels: Parcel[];
  sites: Site[];
  siteId: string;
}) {
  const { setPage, setSiteId, setFocusParcelId, setSearch } = useApp();
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [legendOpen, setLegendOpen] = useState(() => !window.matchMedia('(max-width: 560px)').matches);

  useEffect(() => {
    if (!popup) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPopup(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popup]);

  useEffect(() => {
    const t = setTimeout(() => setReady(true), 450);
    return () => clearTimeout(t);
  }, []);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of parcels) map.set(p.status, (map.get(p.status) ?? 0) + 1);
    return map;
  }, [parcels]);

  const activeSites = siteId === 'all' ? sites : sites.filter((s) => s.id === siteId);

  const openParcel = (id: string, point?: { x: number; y: number }) => {
    setPopup({ kind: 'parcel', id, x: point?.x ?? 40, y: point?.y ?? 40 });
  };
  const openSite = (id: string, point?: { x: number; y: number }) => {
    const s = sites.find((x) => x.id === id);
    if (!s) return;
    setPopup({ kind: 'site', id, x: point?.x ?? 40, y: point?.y ?? 40 });
  };
  const openVillage = (name: string, point?: { x: number; y: number }) => {
    setPopup({ kind: 'village', name, x: point?.x ?? 40, y: point?.y ?? 40 });
  };

  const parcel = popup?.kind === 'parcel' ? parcels.find((p) => p.id === popup.id) : undefined;
  const site = popup?.kind === 'site' ? sites.find((s) => s.id === popup.id) : undefined;
  const villageParcels = popup?.kind === 'village' ? parcels.filter((p) => p.village === popup.name) : [];

  const width = container.current?.clientWidth ?? 640;
  const height = container.current?.clientHeight ?? 340;
  const popupLeft = popup ? Math.max(10, Math.min(popup.x + 14, width - 286)) : 0;
  const popupTop = popup ? Math.max(10, Math.min(popup.y + 14, height - 214)) : 0;

  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="card-hd" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div>
          <div className="card-title">Peta progres</div>
          <div className="card-sub">{siteId === 'all' ? 'Klik persil atau site; pilih site untuk melihat desa' : 'Klik persil atau desa untuk ringkasan'}</div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {siteId !== 'all' ? (
            <button className="chip" style={{ background: '#f0fdf4', color: '#166534', borderColor: '#bbf7d0' }} onClick={() => setSiteId('all')}>
              {sites.find((s) => s.id === siteId)?.name ?? 'Site'} <X size={11} />
            </button>
          ) : (
            <span className="badge">Semua site</span>
          )}
          <button className="btn btn-sm" onClick={() => setPage('map')}>Buka peta <ArrowUpRight size={13} /></button>
        </div>
      </div>

      <div ref={container} style={{ position: 'relative', height: 340, background: '#dfe8e1' }}>
        {ready ? (
          <ArcGisMap
            mode="esri"
            parcels={parcels}
            sites={activeSites}
            selectedId={popup?.kind === 'parcel' ? popup.id : null}
            onSelect={openParcel}
            onSiteClick={openSite}
            onVillageClick={openVillage}
            onViewChange={() => setPopup(null)}
            compact
            showSites
            showVillages={siteId !== 'all'}
            focusSiteId={siteId !== 'all' ? siteId : undefined}
          />
        ) : (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'linear-gradient(160deg,#eef5ef,#e3ece6)' }}>
            <div className="tiny muted">Menyiapkan citra satelit…</div>
          </div>
        )}

        <div className="dashboard-map-legend">
          <div className="row-between" style={{ marginBottom: legendOpen ? 4 : 0 }}>
            <div className="tiny muted" style={{ fontWeight: 700 }}>Status persil</div>
            <button
              className="btn btn-ghost btn-icon"
              style={{ width: 20, height: 20 }}
              onClick={() => setLegendOpen((v) => !v)}
              aria-expanded={legendOpen}
              aria-label={legendOpen ? 'Sembunyikan legenda status' : 'Tampilkan legenda status'}
            >
              <ChevronDown size={12} style={{ transform: legendOpen ? 'none' : 'rotate(-90deg)' }} />
            </button>
          </div>
          {legendOpen ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {STATUSES.filter((s) => counts.get(s.key)).map((s) => (
                <div key={s.key} className="row-between" style={{ fontSize: 9.5, gap: 8 }}>
                  <span className="row" style={{ gap: 5, minWidth: 0 }}>
                    <span style={{ width: 7, height: 7, borderRadius: 2, background: s.color, flex: '0 0 auto' }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.label}</span>
                  </span>
                  <strong className="num">{counts.get(s.key)}</strong>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="dashboard-map-note">Esri World Imagery</div>

        {popup ? (
          <div
            className="card dashboard-popup"
            style={{ position: 'absolute', left: popupLeft, top: popupTop, width: 276, zIndex: 20 }}
          >
            <button className="btn btn-ghost btn-icon" style={{ position: 'absolute', top: 4, right: 4, width: 28, height: 28 }} onClick={() => setPopup(null)} aria-label="Tutup">
              <X size={13} />
            </button>

            {parcel ? (
              <div style={{ padding: 12 }}>
                <div className="row" style={{ gap: 6 }}>
                  <MapPin size={13} color="var(--muted)" />
                  <span className="mono" style={{ fontSize: 11, fontWeight: 700 }}>{parcel.code}</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 13, marginTop: 5 }}>{parcel.ownerName}</div>
                <div className="tiny muted">{parcel.village}, {parcel.district}</div>
                <div className="row" style={{ gap: 6, marginTop: 7, flexWrap: 'wrap' }}>
                  <StatusChip status={parcel.status} />
                  <span className="chip" style={{ background: '#f8fafc', color: 'var(--muted)', borderColor: 'var(--border)' }}>{fmtHa(parcel.areaSurvey, 2)}</span>
                </div>
                <div style={{ marginTop: 8 }}>
                  <div className="row-between tiny muted" style={{ marginBottom: 3 }}><span>Progres</span><strong>{fmtPct(parcel.progress, 0)}</strong></div>
                  <ProgressBar value={parcel.progress} color={STATUS_MAP[parcel.status].color} height={5} />
                </div>
                <div className="row" style={{ gap: 6, marginTop: 10 }}>
                  <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => { setDrawerId(parcel.id); setPopup(null); }}>Detail</button>
                  <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => { setFocusParcelId(parcel.id); setPage('map'); }}>
                    Buka di Peta
                  </button>
                </div>
              </div>
            ) : null}

            {site ? (
              <div style={{ padding: 12 }}>
                <div className="row" style={{ gap: 6 }}>
                  <Building2 size={13} color="var(--muted)" />
                  <span style={{ fontWeight: 700, fontSize: 12.5 }}>{site.name}</span>
                </div>
                <div className="tiny muted">{site.code}</div>
                <SiteStats site={site} parcels={parcels.filter((p) => p.siteId === site.id)} />
                <div className="row" style={{ gap: 6, marginTop: 10 }}>
                  <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => { setSiteId(site.id); setPopup(null); }}>Filter dashboard</button>
                  <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => { setSiteId(site.id); setPage('map'); }}>Buka peta</button>
                </div>
              </div>
            ) : null}

            {popup.kind === 'village' ? (
              <div style={{ padding: 12 }}>
                <div className="row" style={{ gap: 6 }}>
                  <Home size={13} color="var(--muted)" />
                  <span style={{ fontWeight: 700, fontSize: 12.5 }}>{popup.name}</span>
                </div>
                <div className="tiny muted">{villageParcels.length} persil</div>
                <VillageStats parcels={villageParcels} />
                <div className="row" style={{ gap: 6, marginTop: 10 }}>
                  <button className="btn btn-sm" style={{ flex: 1 }} onClick={() => setPopup(null)}>Tutup</button>
                  <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => { setSearch(popup.name); setPage('map'); }}>Buka peta</button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {drawerId ? (
        <div className="drawer-backdrop" onClick={() => setDrawerId(null)}>
          <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 380, maxWidth: '100%' }} onClick={(e) => e.stopPropagation()}>
            <ParcelDrawer parcelId={drawerId} onClose={() => setDrawerId(null)} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SiteStats({ site, parcels }: { site: Site; parcels: Parcel[] }) {
  const active = parcels.filter((p) => !p.archived && p.status !== 'DIBATALKAN');
  const total = active.reduce((s, p) => s + p.areaSurvey, 0);
  const real = active.filter(isRealized).reduce((s, p) => s + p.areaSurvey, 0);
  const pct = site.targetArea ? (real / site.targetArea) * 100 : 0;
  return (
    <div style={{ marginTop: 8 }}>
      <div className="row-between tiny"><span className="muted">Luas</span><strong>{fmtHa(total, 1)}</strong></div>
      <div className="row-between tiny" style={{ marginTop: 3 }}><span className="muted">Realisasi</span><strong>{fmtHa(real, 1)}</strong></div>
      <div className="row-between tiny" style={{ marginTop: 3 }}><span className="muted">Capaian</span><strong>{fmtPct(pct)}</strong></div>
      <div className="row-between tiny" style={{ marginTop: 3 }}><span className="muted">Persil</span><strong>{fmtInt(active.length)}</strong></div>
      <div style={{ marginTop: 7 }}><ProgressBar value={pct} /></div>
    </div>
  );
}

function VillageStats({ parcels }: { parcels: Parcel[] }) {
  const active = parcels.filter((p) => !p.archived && p.status !== 'DIBATALKAN');
  const total = active.reduce((s, p) => s + p.areaSurvey, 0);
  const real = active.filter(isRealized).reduce((s, p) => s + p.areaSurvey, 0);
  const avg = active.length ? active.reduce((s, p) => s + p.progress, 0) / active.length : 0;
  return (
    <div style={{ marginTop: 8 }}>
      <div className="row-between tiny"><span className="muted">Luas</span><strong>{fmtHa(total, 1)}</strong></div>
      <div className="row-between tiny" style={{ marginTop: 3 }}><span className="muted">Realisasi</span><strong>{fmtHa(real, 1)}</strong></div>
      <div className="row-between tiny" style={{ marginTop: 3 }}><span className="muted">Progres rata-rata</span><strong>{fmtPct(avg, 0)}</strong></div>
      <div style={{ marginTop: 7 }}><ProgressBar value={avg} /></div>
    </div>
  );
}
