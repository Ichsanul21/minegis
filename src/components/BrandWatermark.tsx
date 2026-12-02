import { useEffect, useMemo, useState } from 'react';

const IP_CACHE_KEY = 'minegis.clientIp';
const DEVICE_KEY = 'minegis.deviceId';

function readDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const next = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_KEY, next);
    return next;
  } catch {
    return 'unknown';
  }
}

function formatDeviceTime(date: Date): { stamp: string; gmt: string; zone: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const hours = Math.floor(Math.abs(offset) / 60);
  const minutes = Math.abs(offset) % 60;
  const gmt = `GMT${sign}${hours}${minutes ? `:${pad(minutes)}` : ''}`;
  const stamp = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch { /* ignore */ }
  return { stamp, gmt, zone };
}

async function fetchWithTimeout(url: string, timeoutMs = 2500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { cache: 'no-store', signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export function BrandWatermark() {
  const [ip, setIp] = useState<string>(() => {
    try { return sessionStorage.getItem(IP_CACHE_KEY) ?? ''; } catch { return ''; }
  });
  const [now, setNow] = useState(() => new Date());
  const [deviceId] = useState(readDeviceId);

  useEffect(() => {
    let cancelled = false;
    const resolveIp = async () => {
      if (ip) return;
      try {
        const response = await fetchWithTimeout('/whoami');
        if (response.ok) {
          const data = await response.json() as { ip?: string };
          if (data.ip) {
            if (!cancelled) setIp(data.ip);
            try { sessionStorage.setItem(IP_CACHE_KEY, data.ip); } catch { /* ignore */ }
            return;
          }
        }
      } catch { /* fall through */ }
      try {
        const response = await fetchWithTimeout('https://api.ipify.org?format=json');
        if (response.ok) {
          const data = await response.json() as { ip?: string };
          if (data.ip) {
            if (!cancelled) setIp(data.ip);
            try { sessionStorage.setItem(IP_CACHE_KEY, data.ip); } catch { /* ignore */ }
          }
        }
      } catch { /* leave empty */ }
      if (!cancelled) setIp('tidak tersedia');
    };
    void resolveIp();
    return () => { cancelled = true; };
  }, [ip]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { stamp, gmt, zone } = formatDeviceTime(now);
  const device = deviceId.slice(0, 8).toUpperCase();
  const base = import.meta.env.BASE_URL || '/';
  const logo = `${base}brand/alenkosa-icon-white.png`;
  const meta = `IP ${ip || 'memuat…'} · DEV ${device}`;
  const time = `${stamp} ${gmt}${zone ? ` · ${zone}` : ''}`;

  const brandItems = useMemo(() => Array.from({ length: 5 }, (_, i) => (
    <span className="wm-item" key={`brand-${i}`}>
      <img src={logo} alt="" />
      <b>ALENKOSA</b>
      <i>{meta}</i>
    </span>
  )), [logo, meta]);

  const timeItems = useMemo(() => Array.from({ length: 5 }, (_, i) => (
    <span className="wm-item" key={`time-${i}`}>
      <img src={logo} alt="" />
      <b>ALENKOSA</b>
      <i>{time}</i>
    </span>
  )), [logo, time]);

  return (
    <div className="brand-watermark" aria-hidden="true">
      <div className="wm-band wm-band-a">
        <div className="wm-track">
          {brandItems}
          {brandItems}
        </div>
      </div>
      <div className="wm-band wm-band-b">
        <div className="wm-track wm-track-reverse">
          {timeItems}
          {timeItems}
        </div>
      </div>
    </div>
  );
}
