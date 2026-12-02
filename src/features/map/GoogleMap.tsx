import { useEffect, useRef, useState } from 'react';
import { parcelsBBox, toFeatureCollection } from '../../lib/geo';
import { STATUS_MAP } from '../../lib/constants';
import type { Parcel } from '../../lib/types';

declare global {
  interface Window { google?: any }
}

let googlePromise: Promise<void> | null = null;

function loadGoogleMaps(key: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve();
  if (googlePromise) return googlePromise;
  googlePromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Gagal memuat Google Maps. Periksa API key atau koneksi.'));
    document.head.appendChild(script);
  });
  return googlePromise;
}

export function GoogleMap({
  parcels, selectedId, onSelect, fitToken, onFallback,
}: {
  parcels: Parcel[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  fitToken?: string;
  onFallback?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const dataRef = useRef<any>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'nokey'>('loading');
  const [error, setError] = useState('');
  const key = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim();

  useEffect(() => {
    let cancelled = false;
    if (!key) {
      setStatus('nokey');
      return;
    }
    setStatus('loading');

    (async () => {
      try {
        await loadGoogleMaps(key);
        if (cancelled || !container.current) return;
        const google = window.google;
        const [minX, minY, maxX, maxY] = parcels.length ? parcelsBBox(parcels) : [116.8, -1.35, 116.98, -1.18];
        const map = new google.maps.Map(container.current, {
          center: { lat: (minY + maxY) / 2, lng: (minX + maxX) / 2 },
          zoom: 12,
          mapTypeId: 'hybrid',
          disableDefaultUI: true,
          zoomControl: true,
          fullscreenControl: true,
          clickableIcons: false,
        });
        const data = new google.maps.Data({ map });
        dataRef.current = data;
        mapRef.current = map;

        data.addListener('click', (event: any) => {
          const id = event.feature?.getProperty('parcelId');
          if (id) selectRef.current(id);
        });

        setStatus('ready');
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Gagal memuat Google Maps.');
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      const data = dataRef.current;
      if (data) {
        try {
          window.google?.maps?.event?.clearInstanceListeners(data);
          data.setMap(null);
        } catch { /* ignore */ }
      }
      dataRef.current = null;
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    const data = dataRef.current;
    if (!data || status !== 'ready') return;
    const existing: any[] = [];
    data.forEach((feature: any) => existing.push(feature));
    existing.forEach((feature) => data.remove(feature));
    if (!parcels.length) return;
    const fc = toFeatureCollection(parcels);
    data.addGeoJson(fc);
    data.forEach((feature: any) => {
      const statusKey = feature.getProperty('status');
      const def = STATUS_MAP[statusKey as keyof typeof STATUS_MAP] ?? STATUS_MAP.IDENTIFIKASI;
      const selected = feature.getProperty('parcelId') === selectedId;
      data.overrideStyle(feature, {
        fillColor: def.color,
        fillOpacity: selected ? 0.75 : 0.4,
        strokeColor: selected ? '#0f172a' : '#ffffff',
        strokeWeight: selected ? 2.2 : 0.8,
        strokeOpacity: selected ? 1 : 0.85,
        zIndex: selected ? 10 : 1,
      });
    });
  }, [parcels, selectedId, status]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== 'ready' || !parcels.length) return;
    const [minX, minY, maxX, maxY] = parcelsBBox(parcels);
    const bounds = new window.google.maps.LatLngBounds(
      { lat: minY, lng: minX },
      { lat: maxY, lng: maxX },
    );
    map.fitBounds(bounds, 36);
    if (parcels.length === 1) map.setZoom(Math.min(map.getZoom() ?? 14, 15));
  }, [parcels, status, fitToken]);

  if (status === 'nokey') {
    return (
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 24, background: '#e8efe9' }}>
        <div className="card card-pad" style={{ maxWidth: 420 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Mode Google memerlukan API key</div>
          <div className="tiny muted" style={{ lineHeight: 1.6 }}>
            Tambahkan <code>VITE_GOOGLE_MAPS_API_KEY</code> pada file <code>.env.local</code>, lalu muat ulang aplikasi.
            API key dibatasi per domain dan kuota bulanan. Tanpa key, gunakan mode Esri atau Skematik.
          </div>
          {onFallback ? (
            <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={onFallback}>Gunakan mode Esri</button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      {status === 'loading' ? (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(248,250,252,.72)' }}>
          <div className="tiny muted">Memuat basemap Google…</div>
        </div>
      ) : null}
      {status === 'error' ? (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(248,250,252,.92)', padding: 24 }}>
          <div className="card card-pad" style={{ maxWidth: 380 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Basemap Google tidak dapat dimuat</div>
            <div className="tiny muted">{error}</div>
            {onFallback ? (
              <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={onFallback}>Gunakan mode Esri</button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
