import { useMemo, useRef, useState } from 'react';
import { parcelsBBox } from '../../lib/geo';
import { STATUS_MAP } from '../../lib/constants';
import type { Parcel } from '../../lib/types';
import type { OverlapPair } from '../../lib/quality';

export function SchematicMap({
  parcels, selectedId, onSelect, overlaps = [], colorById, ghostIds,
}: {
  parcels: Parcel[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  overlaps?: OverlapPair[];
  colorById?: Record<string, string>;
  ghostIds?: Set<string>;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number; px: number; py: number } | null>(null);

  const W = 1000;
  const H = 700;

  const paths = useMemo(() => {
    if (!parcels.length) return [];
    const [minX, minY, maxX, maxY] = parcelsBBox(parcels);
    const spanX = maxX - minX || 0.001;
    const spanY = maxY - minY || 0.001;
    const scale = Math.min((W - 80) / spanX, (H - 80) / spanY);
    const offX = (W - spanX * scale) / 2;
    const offY = (H - spanY * scale) / 2;
    return parcels.map((p) => {
      const rings = p.geometry.type === 'Polygon' ? p.geometry.coordinates : p.geometry.coordinates.flat();
      let d = '';
      for (const ring of rings) {
        ring.forEach(([x, y], i) => {
          const px = offX + (x - minX) * scale;
          const py = H - (offY + (y - minY) * scale);
          d += `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
        });
        d += 'Z';
      }
      return { parcel: p, d };
    });
  }, [parcels]);

  const overlapPaths = useMemo(() => {
    if (!overlaps.length || !parcels.length) return [];
    const [minX, minY, maxX, maxY] = parcelsBBox(parcels);
    const spanX = maxX - minX || 0.001;
    const spanY = maxY - minY || 0.001;
    const scale = Math.min((W - 80) / spanX, (H - 80) / spanY);
    const offX = (W - spanX * scale) / 2;
    const offY = (H - spanY * scale) / 2;
    return overlaps.map((o, idx) => {
      const g = o.geometry;
      const rings = g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
      let d = '';
      for (const ring of rings) {
        ring.forEach(([x, y], i) => {
          const px = offX + (x - minX) * scale;
          const py = H - (offY + (y - minY) * scale);
          d += `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
        });
        d += 'Z';
      }
      return { d, key: `${o.a.id}-${o.b.id}-${idx}` };
    });
  }, [overlaps, parcels]);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.6, Math.min(6, z * (e.deltaY > 0 ? 0.9 : 1.1))));
  };

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <svg
        ref={svgRef}
        className="map-svg"
        viewBox={`0 0 ${W} ${H}`}
        onWheel={onWheel}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          setDrag({ x: e.clientX, y: e.clientY, px: pan.x, py: pan.y });
        }}
        onMouseMove={(e) => {
          if (!drag) return;
          setPan({ x: drag.px + (e.clientX - drag.x), y: drag.py + (e.clientY - drag.y) });
        }}
        onMouseUp={() => setDrag(null)}
        onMouseLeave={() => setDrag(null)}
        onPointerDown={(e) => {
          if (e.pointerType !== 'touch') return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag({ x: e.clientX, y: e.clientY, px: pan.x, py: pan.y });
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'touch' || !drag) return;
          setPan({ x: drag.px + (e.clientX - drag.x), y: drag.py + (e.clientY - drag.y) });
        }}
        onPointerUp={(e) => {
          if (e.pointerType === 'touch') setDrag(null);
        }}
        style={{ background: 'linear-gradient(160deg,#eef5ef,#e3ece6)', cursor: drag ? 'grabbing' : 'grab' }}
      >
      <defs>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#00000008" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#grid)" />
      <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`} style={{ transformOrigin: 'center' }}>
        {[...paths]
          .sort((a, b) => Number(ghostIds?.has(a.parcel.id)) - Number(ghostIds?.has(b.parcel.id)))
          .map(({ parcel, d }) => {
          const def = STATUS_MAP[parcel.status];
          const selected = parcel.id === selectedId;
          const fill = colorById?.[parcel.id] ?? def.color;
          const ghost = ghostIds?.has(parcel.id);
          return (
            <path
              key={parcel.id}
              d={d}
              className="parcel"
              fill={ghost ? 'none' : fill}
              fillOpacity={ghost ? 0 : selected ? 0.9 : 0.55}
              stroke={ghost ? fill : selected ? '#0f172a' : '#ffffff'}
              strokeWidth={ghost ? 2 : selected ? 2.4 : 1}
              strokeDasharray={ghost ? '5 3' : undefined}
              style={ghost ? { pointerEvents: 'none' } : undefined}
              onClick={ghost ? undefined : (e) => { e.stopPropagation(); onSelect(parcel.id); }}
            >
              <title>{`${parcel.code} · ${parcel.ownerName} · ${ghost ? 'Sebelum' : def.label}`}</title>
            </path>
          );
        })}
        {overlapPaths.map(({ d, key }) => (
          <path
            key={key}
            d={d}
            fill="#b91c1c"
            fillOpacity={0.32}
            stroke="#7f1d1d"
            strokeWidth={1.4}
            strokeDasharray="4 3"
            style={{ pointerEvents: 'none' }}
          />
        ))}
      </g>
      <g style={{ pointerEvents: 'none' }}>
        <rect x={12} y={H - 44} width={220} height={30} rx={7} fill="#ffffffcc" />
        <text x={24} y={H - 24} style={{ fontSize: 11, fill: '#334155' }}>
          Mode skematik · data persil klien
        </text>
      </g>
      </svg>
      <div className="schematic-zoom">
        <button type="button" onClick={() => setZoom((z) => Math.min(6, z * 1.2))} aria-label="Perbesar peta">+</button>
        <button type="button" onClick={() => setZoom((z) => Math.max(0.6, z / 1.2))} aria-label="Perkecil peta">−</button>
        <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} aria-label="Reset zoom peta">⟲</button>
      </div>
    </div>
  );
}
