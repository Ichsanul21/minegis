export const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
export const nf = new Intl.NumberFormat('id-ID');
export const nf1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function pickFormatter(digits: number): Intl.NumberFormat {
  if (digits <= 0) return nf0;
  if (digits === 1) return nf1;
  return nf2;
}

export function fmtInt(n: number | null | undefined): string {
  return nf.format(Math.round(n ?? 0));
}

export function fmtHa(m2: number | null | undefined, digits = 2): string {
  const ha = (m2 ?? 0) / 10_000;
  return `${pickFormatter(digits).format(ha)} ha`;
}

export function fmtPct(n: number | null | undefined, digits = 1): string {
  return `${pickFormatter(digits).format(n ?? 0)}%`;
}

export function fmtIDR(n: number | null | undefined): string {
  const v = n ?? 0;
  if (v >= 1_000_000_000) return `Rp ${nf2.format(v / 1_000_000_000)} M`;
  if (v >= 1_000_000) return `Rp ${nf1.format(v / 1_000_000)} jt`;
  return `Rp ${nf.format(v)}`;
}

export function fmtIDRFull(n: number | null | undefined): string {
  return `Rp ${nf.format(Math.round(n ?? 0))}`;
}

export function fmtDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function monthLabel(month: number): string {
  return new Date(2026, month, 1).toLocaleDateString('id-ID', { month: 'short' });
}

export function daysBetween(a: string | Date, b: string | Date = new Date()): number {
  const da = typeof a === 'string' ? new Date(a) : a;
  const db = typeof b === 'string' ? new Date(b) : b;
  return Math.floor((db.getTime() - da.getTime()) / 86_400_000);
}

export function relativeDays(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = daysBetween(iso);
  if (d <= 0) return 'hari ini';
  if (d === 1) return '1 hari lalu';
  if (d < 30) return `${d} hari lalu`;
  const m = Math.floor(d / 30);
  return `${m} bulan lalu`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
}
