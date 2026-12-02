import { useEffect, useRef, useState } from 'react';
import '@arcgis/core/assets/esri/themes/light/main.css';
import { convex, featureCollection, point } from '@turf/turf';
import { parcelsBBox } from '../../lib/geo';
import { STATUS_MAP } from '../../lib/constants';
import type { Parcel, Site, Geometry, ReferenceLayer } from '../../lib/types';
import type { OverlapPair } from '../../lib/quality';

const ESRI_IMAGERY_SERVICE = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer';
const OSM_TILES = 'https://tile.openstreetmap.org/{level}/{col}/{row}.png';

function hexToRgba(hex: string, alpha: number): [number, number, number, number] {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return [r, g, b, alpha];
}

function computeFitZoom(parcels: Parcel[], width: number, height: number, paddingLeft = 0): number {
  if (!parcels.length) return 12;
  const [minX, minY, maxX, maxY] = parcelsBBox(parcels);
  const lat = (minY + maxY) / 2;
  const cos = Math.cos((lat * Math.PI) / 180);
  const spanX = Math.max(200, (maxX - minX) * 111_320 * cos);
  const spanY = Math.max(200, (maxY - minY) * 110_540);
  const w = Math.max(240, width - paddingLeft);
  const h = Math.max(200, height);
  const zx = Math.log2((156_543 * cos * w) / (spanX * 1.12));
  const zy = Math.log2((156_543 * cos * h) / (spanY * 1.12));
  return Math.max(9, Math.min(17, Math.min(zx, zy)));
}

export function ArcGisMap({
  mode, parcels, sites = [], selectedId, onSelect, onSiteClick, onVillageClick,
  onViewChange, compact = false, showSites = false, showVillages = false, focusSiteId,
  overlaps = [], paddingLeft = 0, editParcelId, onGeometryEdited, onEditCancel, onSketchReady, revision = 0, referenceLayers = [], onViewReady, fitToken,
  colorById,
  ghostIds,
}: {
  mode: 'esri' | 'osm';
  parcels: Parcel[];
  sites?: Site[];
  selectedId: string | null;
  onSelect: (id: string, point?: { x: number; y: number }) => void;
  onSiteClick?: (siteId: string, point?: { x: number; y: number }) => void;
  onVillageClick?: (village: string, point?: { x: number; y: number }) => void;
  onViewChange?: () => void;
  compact?: boolean;
  showSites?: boolean;
  showVillages?: boolean;
  focusSiteId?: string;
  overlaps?: OverlapPair[];
  paddingLeft?: number;
  editParcelId?: string | null;
  onGeometryEdited?: (id: string, geometry: Geometry) => void;
  onEditCancel?: () => void;
  onSketchReady?: (controls: { complete: () => void; cancel: () => void }) => void;
  revision?: number;
  referenceLayers?: ReferenceLayer[];
  onViewReady?: (view: any) => void;
  fitToken?: string;
  colorById?: Record<string, string>;
  ghostIds?: Set<string>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const viewRef = useRef<any>(null);
  const parcelsLayerRef = useRef<any>(null);
  const sitesLayerRef = useRef<any>(null);
  const villagesLayerRef = useRef<any>(null);
  const qualityLayerRef = useRef<any>(null);
  const referenceLayerRef = useRef<any>(null);
  const selectRef = useRef(onSelect);
  const siteClickRef = useRef(onSiteClick);
  const villageClickRef = useRef(onVillageClick);
  const viewChangeRef = useRef(onViewChange);
  const parcelsRef = useRef(parcels);
  const sitesRef = useRef(sites);
  const editCbRef = useRef(onGeometryEdited);
  const editCancelRef = useRef(onEditCancel);
  const sketchReadyRef = useRef(onSketchReady);
  const viewReadyRef = useRef(onViewReady);
  selectRef.current = onSelect;
  siteClickRef.current = onSiteClick;
  villageClickRef.current = onVillageClick;
  viewChangeRef.current = onViewChange;
  parcelsRef.current = parcels;
  sitesRef.current = sites;
  editCbRef.current = onGeometryEdited;
  editCancelRef.current = onEditCancel;
  sketchReadyRef.current = onSketchReady;
  viewReadyRef.current = onViewReady;
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [hover, setHover] = useState<{ x: number; y: number; title: string; sub: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');

    (async () => {
      try {
        const [MapMod, ViewMod, BasemapMod, TileMod, CachedTileMod, GraphicsMod, configMod] = await Promise.all([
          import('@arcgis/core/Map.js'),
          import('@arcgis/core/views/MapView.js'),
          import('@arcgis/core/Basemap.js'),
          import('@arcgis/core/layers/WebTileLayer.js'),
          import('@arcgis/core/layers/TileLayer.js'),
          import('@arcgis/core/layers/GraphicsLayer.js'),
          import('@arcgis/core/config.js'),
        ]);
        if (cancelled || !container.current) return;

        const Map = MapMod.default;
        const MapView = ViewMod.default;
        const Basemap = BasemapMod.default;
        const WebTileLayer = TileMod.default;
        const TileLayer = CachedTileMod.default;
        const GraphicsLayer = GraphicsMod.default;
        const esriConfig = configMod.default;

        const apiKey = (import.meta.env.VITE_ARCGIS_API_KEY as string | undefined)?.trim();
        if (apiKey) esriConfig.apiKey = apiKey;

        let basemap: any;
        if (mode === 'osm') {
          basemap = new Basemap({
            baseLayers: [new WebTileLayer({
              urlTemplate: OSM_TILES,
              copyright: '© OpenStreetMap contributors',
            })],
            title: 'OpenStreetMap',
          });
        } else if (apiKey) {
          basemap = 'arcgis-imagery';
        } else {
          basemap = new Basemap({
            baseLayers: [new TileLayer({
              url: ESRI_IMAGERY_SERVICE,
              copyright: 'Esri, Maxar, Earthstar Geographics',
            })],
            title: 'World Imagery',
          });
        }

        const [minX, minY, maxX, maxY] = parcels.length
          ? parcelsBBox(parcels)
          : [116.8, -1.35, 116.98, -1.18];
        const center: [number, number] = [(minX + maxX) / 2, (minY + maxY) / 2];

        const map = new Map({ basemap });
        const sitesLayer = new GraphicsLayer({ title: 'Site' });
        const referenceLayer = new GraphicsLayer({ title: 'Referensi' });
        const parcelsLayer = new GraphicsLayer({ title: 'Persil' });
        const qualityLayer = new GraphicsLayer({ title: 'Tumpang tindih' });
        const villagesLayer = new GraphicsLayer({ title: 'Desa' });
        map.add(sitesLayer);
        map.add(referenceLayer);
        map.add(parcelsLayer);
        map.add(qualityLayer);
        map.add(villagesLayer);

        const view = new MapView({
          container: container.current,
          map,
          center,
          zoom: focusSiteId ? 14 : computeFitZoom(parcels, container.current.clientWidth, container.current.clientHeight, paddingLeft),
          constraints: { snapToZoom: false },
          popup: compact ? undefined : { dockEnabled: true, dockOptions: { buttonEnabled: false, breakpoint: false } },
        });
        view.padding = { left: paddingLeft, top: 8, right: 8, bottom: 8 };

        view.when(() => {
          if (cancelled) return;
          parcelsLayerRef.current = parcelsLayer;
          sitesLayerRef.current = sitesLayer;
          villagesLayerRef.current = villagesLayer;
          qualityLayerRef.current = qualityLayer;
          referenceLayerRef.current = referenceLayer;
          viewRef.current = view;
          setStatus('ready');
          viewReadyRef.current?.(view);
        }).catch((e: unknown) => {
          setError(e instanceof Error ? e.message : 'Gagal memuat peta Esri.');
          setStatus('error');
        });

        view.on('click', async (event: any) => {
          try {
            const hit = await view.hitTest(event);
            const results = hit.results as any[];
            for (const result of results) {
              const attrs = result.graphic?.attributes;
              if (!attrs) continue;
              if (attrs.kind === 'village' && attrs.village) {
                villageClickRef.current?.(attrs.village, { x: event.x, y: event.y });
                return;
              }
              if (attrs.kind === 'site' && attrs.siteId) {
                siteClickRef.current?.(attrs.siteId, { x: event.x, y: event.y });
                return;
              }
              if (attrs.parcelId) {
                selectRef.current(attrs.parcelId, { x: event.x, y: event.y });
                return;
              }
            }
            viewChangeRef.current?.();
          } catch { /* ignore */ }
        });

        const notifyViewChange = () => viewChangeRef.current?.();
        view.on('drag', notifyViewChange);
        view.on('mouse-wheel', notifyViewChange);

        viewRef.current = view;
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Gagal memuat ArcGIS SDK.');
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      try { viewRef.current?.destroy(); } catch { /* ignore */ }
      viewRef.current = null;
      parcelsLayerRef.current = null;
      sitesLayerRef.current = null;
      villagesLayerRef.current = null;
      qualityLayerRef.current = null;
      referenceLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, compact]);

  useEffect(() => {
    const view = viewRef.current;
    const layer = parcelsLayerRef.current;
    if (!view || !layer || status !== 'ready' || compact) return;
    let last = 0;
    let pending = false;
    const onMove = (event: any) => {
      const now = Date.now();
      if (pending || now - last < 70) return;
      last = now;
      pending = true;
      view.hitTest(event, { include: layer }).then((hit: any) => {
        const graphic = (hit.results as any[]).find((r) => r.graphic?.attributes?.parcelId)?.graphic;
        if (!graphic) { setHover(null); return; }
        const a = graphic.attributes;
        setHover({
          x: Math.min(event.x + 14, (container.current?.clientWidth ?? 900) - 210),
          y: Math.min(event.y + 14, (container.current?.clientHeight ?? 420) - 90),
          title: `${a.Kode} · ${a.Status}`,
          sub: `${a.Pemilik} · ${a.Luas}`,
        });
      }).catch(() => setHover(null)).finally(() => { pending = false; });
    };
    const clear = () => setHover(null);
    const handle = view.on('pointer-move', onMove);
    const el = container.current;
    el?.addEventListener('pointerleave', clear);
    return () => {
      try { handle.remove(); } catch { /* ignore */ }
      el?.removeEventListener('pointerleave', clear);
    };
  }, [status, compact]);

  useEffect(() => {
    const view = viewRef.current;
    const layer = parcelsLayerRef.current;
    if (!view || !layer || status !== 'ready' || !editParcelId) return;
    let sketch: any;
    let cancelled = false;
    (async () => {
      try {
        const mod = await import('@arcgis/core/widgets/Sketch/SketchViewModel.js');
        if (cancelled) return;
        const SketchViewModel = mod.default;
        const graphic = layer.graphics.toArray().find((g: any) => g.attributes?.parcelId === editParcelId);
        if (!graphic) {
          editCancelRef.current?.();
          return;
        }
        sketch = new SketchViewModel({ view, layer });
        sketch.on('update', (e: any) => {
          if (e.state === 'complete') {
            const rings = e.graphics?.[0]?.geometry?.rings;
            if (rings?.length) {
              const geometry: Geometry = { type: 'Polygon', coordinates: rings as number[][][] };
              editCbRef.current?.(editParcelId, geometry);
            }
            try { sketch.destroy(); } catch { /* ignore */ }
          } else if (e.state === 'cancel') {
            editCancelRef.current?.();
            try { sketch.destroy(); } catch { /* ignore */ }
          }
        });
        sketch.update(graphic);
        sketchReadyRef.current?.({
          complete: () => { try { sketch.complete(); } catch { /* ignore */ } },
          cancel: () => { try { sketch.cancel(); } catch { /* ignore */ } },
        });
      } catch {
        editCancelRef.current?.();
      }
    })();
    return () => {
      cancelled = true;
      try { sketch?.destroy(); } catch { /* ignore */ }
    };
  }, [editParcelId, status]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || status !== 'ready') return;
    const site = focusSiteId ? sitesRef.current.find((s) => s.id === focusSiteId) : undefined;
    if (site) {
      view.goTo({ center: site.center, zoom: 14 }, { animate: true }).catch(() => {});
    } else {
      const list = parcelsRef.current;
      if (!list.length) return;
      const [minX, minY, maxX, maxY] = list.length ? parcelsBBox(list) : [116.8, -1.35, 116.98, -1.18];
      const w = container.current?.clientWidth ?? 900;
      const h = container.current?.clientHeight ?? 420;
      view.goTo({
        center: [(minX + maxX) / 2, (minY + maxY) / 2],
        zoom: computeFitZoom(list, w, h, paddingLeft),
      }, { animate: true }).catch(() => {});
    }
  }, [focusSiteId, status, paddingLeft, fitToken]);

  useEffect(() => {
    const layer = parcelsLayerRef.current;
    if (!layer || status !== 'ready') return;
    layer.removeAll();
    (async () => {
      const [GraphicMod, FillMod, LineMod] = await Promise.all([
        import('@arcgis/core/Graphic.js'),
        import('@arcgis/core/symbols/SimpleFillSymbol.js'),
        import('@arcgis/core/symbols/SimpleLineSymbol.js'),
      ]);
      if (!layerRefValid(layer)) return;
      const Graphic = GraphicMod.default;
      const SimpleFillSymbol = FillMod.default;
      const SimpleLineSymbol = LineMod.default;
      const ordered = [...parcels].sort(
        (a, b) => Number(ghostIds?.has(a.id)) - Number(ghostIds?.has(b.id)),
      );
      for (const p of ordered) {
        const def = STATUS_MAP[p.status];
        const selected = p.id === selectedId;
        const fillColor = colorById?.[p.id] ?? def.color;
        const ghost = ghostIds?.has(p.id);
        const rings = p.geometry.type === 'Polygon' ? p.geometry.coordinates : p.geometry.coordinates.flat();
        const graphic = new Graphic({
          geometry: { type: 'polygon', rings, spatialReference: { wkid: 4326 } } as any,
          symbol: new SimpleFillSymbol({
            color: ghost ? [0, 0, 0, 0] : hexToRgba(fillColor, selected ? 0.8 : 0.42),
            outline: new SimpleLineSymbol({
              color: hexToRgba(ghost ? fillColor : selected ? '#0f172a' : '#ffffff', ghost ? 1 : selected ? 1 : 0.85),
              width: ghost ? 2 : selected ? 2.2 : 0.8,
              style: ghost ? 'dash' : 'solid',
            }),
          }),
          attributes: {
            kind: 'parcel',
            parcelId: p.id,
            Kode: p.code,
            Pemilik: p.ownerName,
            Status: def.label,
            Luas: `${(p.areaSurvey / 10000).toFixed(2)} ha`,
          },
          ...(compact ? {} : {
            popupTemplate: {
              title: p.code,
              content: `Pemilik: ${p.ownerName}<br/>Status: ${def.label}<br/>Luas: ${(p.areaSurvey / 10000).toFixed(2)} ha`,
            },
          }),
        });
        layer.add(graphic);
      }
    })();
  }, [parcels, selectedId, status, compact, revision, colorById, ghostIds]);

  useEffect(() => {
    const layer = qualityLayerRef.current;
    if (!layer || status !== 'ready') return;
    layer.removeAll();
    if (!overlaps.length) return;
    (async () => {
      const [GraphicMod, FillMod, LineMod] = await Promise.all([
        import('@arcgis/core/Graphic.js'),
        import('@arcgis/core/symbols/SimpleFillSymbol.js'),
        import('@arcgis/core/symbols/SimpleLineSymbol.js'),
      ]);
      if (!layerRefValid(layer)) return;
      const Graphic = GraphicMod.default;
      const SimpleFillSymbol = FillMod.default;
      const SimpleLineSymbol = LineMod.default;
      for (const o of overlaps) {
        const g = o.geometry;
        const rings = g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
        layer.add(new Graphic({
          geometry: { type: 'polygon', rings, spatialReference: { wkid: 4326 } } as any,
          symbol: new SimpleFillSymbol({
            color: [185, 28, 28, 0.32],
            outline: new SimpleLineSymbol({ color: [127, 29, 29, 0.95], width: 1.6, style: 'dash' }),
          }),
          attributes: {
            kind: 'overlap',
            title: `${o.a.code} ↔ ${o.b.code}`,
            detail: `Tumpang tindih ${(o.area / 10000).toFixed(2)} ha (${o.pct.toFixed(1)}%)`,
          },
          ...(compact ? {} : {
            popupTemplate: {
              title: `${o.a.code} ↔ ${o.b.code}`,
              content: `Tumpang tindih: ${(o.area / 10000).toFixed(2)} ha (${o.pct.toFixed(1)}% dari bidang terkecil)`,
            },
          }),
        }));
      }
    })();
  }, [overlaps, status, compact]);

  useEffect(() => {
    const layer = referenceLayerRef.current;
    if (!layer || status !== 'ready') return;
    layer.removeAll();
    const visible = referenceLayers.filter((l) => l.visible);
    if (!visible.length) return;
    (async () => {
      const [GraphicMod, FillMod, LineMod] = await Promise.all([
        import('@arcgis/core/Graphic.js'),
        import('@arcgis/core/symbols/SimpleFillSymbol.js'),
        import('@arcgis/core/symbols/SimpleLineSymbol.js'),
      ]);
      const Graphic = GraphicMod.default;
      const SimpleFillSymbol = FillMod.default;
      const SimpleLineSymbol = LineMod.default;
      if (!layerRefValid(layer)) return;
      for (const ref of visible) {
        const data = ref.data as any;
        const features = data?.type === 'FeatureCollection'
          ? data.features
          : data?.type === 'Feature'
            ? [data]
            : data?.type
              ? [{ type: 'Feature', properties: {}, geometry: data }]
              : [];
        const fill = new SimpleFillSymbol({
          color: hexToRgba(ref.color, 0.08),
          outline: new SimpleLineSymbol({ color: hexToRgba(ref.color, 0.9), width: 1.4, style: 'dash' }),
        });
        const line = new SimpleLineSymbol({ color: hexToRgba(ref.color, 0.9), width: 1.6 });
        for (const f of features) {
          const g = f?.geometry;
          if (!g) continue;
          if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
            const rings = g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
            layer.add(new Graphic({
              geometry: { type: 'polygon', rings, spatialReference: { wkid: 4326 } } as any,
              symbol: fill,
              attributes: { kind: 'reference', name: ref.name },
            }));
          } else if (g.type === 'LineString' || g.type === 'MultiLineString') {
            const paths = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
            layer.add(new Graphic({
              geometry: { type: 'polyline', paths, spatialReference: { wkid: 4326 } } as any,
              symbol: line,
              attributes: { kind: 'reference', name: ref.name },
            }));
          }
        }
      }
    })();
  }, [referenceLayers, status]);

  useEffect(() => {
    if (status !== 'ready') return;
    const sitesLayer = sitesLayerRef.current;
    const villagesLayer = villagesLayerRef.current;
    if (!sitesLayer || !villagesLayer) return;

    sitesLayer.removeAll();
    villagesLayer.removeAll();
    if (!showSites && !showVillages) return;

    (async () => {
      const [GraphicMod, TextMod, FillMod, LineMod] = await Promise.all([
        import('@arcgis/core/Graphic.js'),
        import('@arcgis/core/symbols/TextSymbol.js'),
        import('@arcgis/core/symbols/SimpleFillSymbol.js'),
        import('@arcgis/core/symbols/SimpleLineSymbol.js'),
      ]);
      const Graphic = GraphicMod.default;
      const TextSymbol = TextMod.default;
      const SimpleFillSymbol = FillMod.default;
      const SimpleLineSymbol = LineMod.default;
      if (!layerRefValid(sitesLayer) || !layerRefValid(villagesLayer)) return;

      if (showSites) {
        for (const site of sites) {
          const pts = parcels
            .filter((p) => p.siteId === site.id)
            .flatMap((p) => {
              const rings = p.geometry.type === 'Polygon' ? p.geometry.coordinates : p.geometry.coordinates.flat();
              return rings.flat().map(([x, y]) => point([x, y]));
            });
          if (pts.length < 3) continue;
          const hull = convex(featureCollection(pts));
          if (!hull) continue;
          const coords = hull.geometry.coordinates[0];
          sitesLayer.add(new Graphic({
            geometry: { type: 'polygon', rings: hull.geometry.coordinates, spatialReference: { wkid: 4326 } } as any,
            symbol: new SimpleFillSymbol({
              color: [22, 101, 52, 0.04],
              outline: new SimpleLineSymbol({ color: [22, 101, 52, 0.75], width: 1.4, style: 'dash' }),
            }),
            attributes: { kind: 'site', siteId: site.id },
          }));
          const cx = coords.reduce((s, c) => s + c[0], 0) / coords.length;
          const maxY = Math.max(...coords.map((c) => c[1]));
          sitesLayer.add(new Graphic({
            geometry: { type: 'point', x: cx, y: maxY + 0.006, spatialReference: { wkid: 4326 } } as any,
            symbol: new TextSymbol({
              text: site.name,
              color: '#f8fafc',
              haloColor: '#0f172a',
              haloSize: 1.6,
              font: { size: 11, weight: 'bold' },
            }),
            attributes: { kind: 'site', siteId: site.id },
          }));
        }
      }

      if (showVillages) {
        const groups = new Map<string, Parcel[]>();
        for (const p of parcels) {
          const list = groups.get(p.village) ?? [];
          list.push(p);
          groups.set(p.village, list);
        }
        for (const [village, list] of groups) {
          let sx = 0, sy = 0;
          for (const p of list) {
            const b = parcelsBBox([p]);
            sx += (b[0] + b[2]) / 2;
            sy += (b[1] + b[3]) / 2;
          }
          const cx = sx / list.length;
          const cy = sy / list.length;
          villagesLayer.add(new Graphic({
            geometry: { type: 'point', x: cx, y: cy, spatialReference: { wkid: 4326 } } as any,
            symbol: new TextSymbol({
              text: village,
              color: '#0f172a',
              haloColor: '#ffffff',
              haloSize: 1.8,
              font: { size: 9, weight: 'bold' },
            }),
            attributes: { kind: 'village', village },
          }));
        }
      }
    })();
  }, [parcels, sites, status, showSites, showVillages]);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      {hover ? (
        <div className="map-hover-tip" style={{ left: hover.x, top: hover.y }} role="tooltip">
          <strong>{hover.title}</strong>
          <span>{hover.sub}</span>
        </div>
      ) : null}
      {status === 'loading' ? (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(248,250,252,.72)' }}>
          <div className="tiny muted">Memuat basemap {mode === 'esri' ? 'Esri' : 'OSM'}…</div>
        </div>
      ) : null}
      {status === 'error' ? (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(248,250,252,.92)', padding: 24 }}>
          <div className="card card-pad" style={{ maxWidth: 380 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Basemap tidak dapat dimuat</div>
            <div className="tiny muted">{error || 'Periksa koneksi atau API key.'} Coba mode Skematik.</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function layerRefValid(layer: any): boolean {
  try {
    return Boolean(layer && !layer.destroyed);
  } catch {
    return false;
  }
}
