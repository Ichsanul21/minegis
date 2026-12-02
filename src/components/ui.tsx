import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { fmtHa, fmtInt, fmtPct } from '../lib/format';
import { STATUS_MAP } from '../lib/constants';
import type { ParcelStatus } from '../lib/types';
import type { ReactNode } from 'react';

export function StatusChip({ status, withLabel = true }: { status: ParcelStatus; withLabel?: boolean }) {
  const def = STATUS_MAP[status];
  return (
    <span className="chip" style={{ background: def.soft, color: def.text, borderColor: def.color + '33' }}>
      <span className="chip-dot" style={{ background: def.color }} />
      {withLabel ? def.short : null}
    </span>
  );
}

export function ProgressBar({
  value, color = 'var(--primary-600)', height = 6, label,
}: {
  value: number;
  color?: string;
  height?: number;
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className="progress"
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(safe)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? 'Progres'}
    >
      <span style={{ width: `${safe}%`, background: color }} />
    </div>
  );
}

export function KpiCard({
  label, value, foot, accent, icon, spark,
}: {
  label: string;
  value: ReactNode;
  foot?: ReactNode;
  accent?: string;
  icon?: ReactNode;
  spark?: number[];
}) {
  return (
    <div className="card kpi">
      <div className="kpi-label">
        {icon}
        {label}
      </div>
      <div className="kpi-value" style={accent ? { color: accent } : undefined}>{value}</div>
      <div className="kpi-foot">
        {spark && spark.length > 1 ? <Sparkline values={spark} color={accent ?? 'var(--primary-600)'} /> : null}
        <span>{foot}</span>
      </div>
    </div>
  );
}

export function Sparkline({ values, color = 'var(--primary-600)', width = 56, height = 18 }: { values: number[]; color?: string; width?: number; height?: number }) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * width;
    const y = height - ((v - min) / span) * height;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ overflow: 'visible' }} aria-hidden>
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon ? <div className="empty-icon">{icon}</div> : null}
      <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: 3 }}>{title}</div>
      {hint ? <div className="tiny" style={{ maxWidth: 420, margin: '0 auto' }}>{hint}</div> : null}
      {action ? <div style={{ marginTop: 14 }}>{action}</div> : null}
    </div>
  );
}

export function SectionHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="section-hd">
      <div>
        <div className="section-title">{title}</div>
        {sub ? <div className="section-sub">{sub}</div> : null}
      </div>
      {right}
    </div>
  );
}

export function Donut({
  data, size = 168, thickness = 18, centerLabel, centerValue, onSelect,
}: {
  data: { status: ParcelStatus; count: number }[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
  onSelect?: (status: ParcelStatus) => void;
}) {
  const [active, setActive] = useState<ParcelStatus | null>(null);
  const total = data.reduce((s, d) => s + d.count, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const activeItem = data.find((d) => d.status === active && d.count > 0);

  return (
    <div className="chart-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Sebaran status persil">
        <title>{data.filter((d) => d.count > 0).map((d) => `${STATUS_MAP[d.status].label}: ${d.count}`).join(', ')}</title>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef2f6" strokeWidth={thickness} />
          {data.filter((d) => d.count > 0).map((d) => {
            const len = (d.count / Math.max(1, total)) * c;
            const isActive = active === d.status;
            const label = `${STATUS_MAP[d.status].label}: ${fmtInt(d.count)} persil (${fmtPct((d.count / Math.max(1, total)) * 100, 1)})`;
            const el = (
              <circle
                key={d.status}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={STATUS_MAP[d.status].color}
                strokeWidth={thickness + (isActive ? 4 : 0)}
                strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                tabIndex={onSelect ? 0 : undefined}
                role={onSelect ? 'button' : undefined}
                aria-label={onSelect ? `${label}. Klik untuk memfilter peta.` : label}
                style={onSelect ? { cursor: 'pointer', outlineOffset: 3 } : undefined}
                onPointerEnter={() => setActive(d.status)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(d.status)}
                onBlur={() => setActive(null)}
                onClick={() => onSelect?.(d.status)}
                onKeyDown={(e) => {
                  if (!onSelect) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(d.status);
                  }
                }}
              />
            );
            offset += len;
            return el;
          })}
        </g>
        <text x={size / 2} y={size / 2 - 2} textAnchor="middle" style={{ fontFamily: 'Plus Jakarta Sans', fontSize: 24, fontWeight: 700, fill: 'var(--text)' }}>
          {centerValue ?? fmtInt(total)}
        </text>
        <text x={size / 2} y={size / 2 + 16} textAnchor="middle" style={{ fontSize: 10.5, fill: 'var(--muted)' }}>
          {centerLabel ?? 'persil'}
        </text>
      </svg>
      {activeItem ? (
        <div className="chart-tip chart-tip-center" role="status">
          <strong>{STATUS_MAP[activeItem.status].label}</strong>
          <span>{fmtInt(activeItem.count)} persil · {fmtPct((activeItem.count / Math.max(1, total)) * 100, 1)}</span>
        </div>
      ) : null}
    </div>
  );
}

export function SCurve({ data, height = 240 }: { data: { month: string; plan: number; actual: number }[]; height?: number }) {
  const [active, setActive] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const h = height;
  const padL = w < 360 ? 46 : 44;
  const padR = 8;
  const padT = 12;
  const padB = 26;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setW(Math.max(240, Math.round(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = Math.max(...data.map((d) => Math.max(d.plan, d.actual)), 1) * 1.06;
  const x = (i: number) => padL + (i / Math.max(1, data.length - 1)) * (w - padL - padR);
  const y = (v: number) => h - padB - (v / max) * (h - padT - padB);
  const line = (key: 'plan' | 'actual') => data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(' ');
  const area = `${line('actual')} L${x(data.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const grid = [0, 0.25, 0.5, 0.75, 1];
  const activeData = active != null ? data[active] : undefined;
  const showLabel = (i: number) => (
    w >= 420
    || (w >= 340 ? i % 2 === 0 : i % 3 === 0)
    || i === data.length - 1
  );

  const pickIndex = (clientX: number, target: SVGSVGElement) => {
    const rect = target.getBoundingClientRect();
    const vx = ((clientX - rect.left) / Math.max(1, rect.width)) * w;
    return data.reduce((best, _d, i) => (Math.abs(x(i) - vx) < Math.abs(x(best) - vx) ? i : best), 0);
  };

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!data.length) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setActive((i) => {
        const cur = i ?? 0;
        const next = e.key === 'ArrowRight' ? cur + 1 : cur - 1;
        return Math.max(0, Math.min(data.length - 1, next));
      });
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(data.length - 1);
    } else if (e.key === 'Escape') {
      setActive(null);
    }
  };

  return (
    <div className="chart-wrap" data-testid="scurve" ref={wrapRef}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width="100%"
        height={h}
        role="img"
        aria-label="Kurva S rencana vs realisasi. Gunakan panah kiri/kanan untuk membaca nilai per bulan."
        tabIndex={0}
        style={{ display: 'block' }}
        onPointerMove={(e) => setActive(pickIndex(e.clientX, e.currentTarget))}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        <title>Kurva S rencana vs realisasi</title>
        {grid.map((g) => (
          <g key={g}>
            <line x1={padL} x2={w - padR} y1={y(max * g)} y2={y(max * g)} stroke="#eef2f6" strokeWidth="1" />
            <text x={padL - 6} y={y(max * g) + 3} textAnchor="end" style={{ fontSize: 10.5, fill: 'var(--muted)' }}>
              {fmtHa(max * g, 0)}
            </text>
          </g>
        ))}
        <path d={area} fill="rgba(22,101,52,.08)" />
        <path d={line('plan')} fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeDasharray="5 4" />
        <path d={line('actual')} fill="none" stroke="#166534" strokeWidth="2.4" strokeLinecap="round" />
        {active != null ? (
          <line
            x1={x(active)} x2={x(active)}
            y1={padT} y2={h - padB}
            stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 3"
          />
        ) : null}
        {data.map((d, i) => (
          <g key={d.month}>
            <circle cx={x(i)} cy={y(d.actual)} r={active === i ? 4 : 2.6} fill="#166534" stroke={active === i ? '#fff' : 'none'} strokeWidth={active === i ? 1.5 : 0} />
            {active === i ? (
              <circle cx={x(i)} cy={y(d.plan)} r={4} fill="#94a3b8" stroke="#fff" strokeWidth={1.5} />
            ) : null}
            {showLabel(i) ? (
              <text x={x(i)} y={h - 8} textAnchor="middle" style={{ fontSize: 10.5, fill: active === i ? 'var(--text)' : 'var(--muted)' }}>{d.month}</text>
            ) : null}
          </g>
        ))}
      </svg>
      {activeData ? (
        <div className="chart-tip chart-tip-center chart-tip-inside" role="status" data-testid="scurve-tip">
          <strong>{activeData.month}</strong>
          <span><i style={{ background: '#94a3b8' }} /> Rencana {fmtHa(activeData.plan, 0)}</span>
          <span><i style={{ background: '#166534' }} /> Realisasi {fmtHa(activeData.actual, 0)}</span>
          <span className="muted">Selisih {fmtHa(activeData.actual - activeData.plan, 0)}</span>
        </div>
      ) : null}
      <table className="sr-only">
        <caption>Data Kurva S rencana vs realisasi</caption>
        <thead><tr><th>Bulan</th><th>Rencana</th><th>Realisasi</th></tr></thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}><td>{d.month}</td><td>{fmtHa(d.plan, 0)}</td><td>{fmtHa(d.actual, 0)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LegendDot({
  color, label, value, onClick,
}: { color: string; label: string; value?: string; onClick?: () => void }) {
  const content = (
    <>
      <span style={{ width: 8, height: 8, borderRadius: 2, background: color, flex: '0 0 auto' }} />
      <span style={{ color: 'var(--muted)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      {value ? <span style={{ fontWeight: 600 }}>{value}</span> : null}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="row legend-filter"
        style={{ gap: 7, fontSize: 11.5, padding: '2px 4px' }}
        title={`Filter ${label}`}
      >
        {content}
      </button>
    );
  }
  return <div className="row" style={{ gap: 7, fontSize: 11.5 }}>{content}</div>;
}

export function Gauge({ value }: { value: number }) {
  return (
    <div className="row" style={{ gap: 8 }}>
      <ProgressBar value={value} />
      <span className="num tiny" style={{ fontWeight: 700, minWidth: 38, textAlign: 'right' }}>{fmtPct(value)}</span>
    </div>
  );
}
