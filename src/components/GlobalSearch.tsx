import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FileText, MapPin, Search, X } from 'lucide-react';
import { db } from '../lib/db';
import { useApp } from '../lib/context';
import { STATUS_MAP } from '../lib/constants';
import { fmtHa } from '../lib/format';

interface Hit {
  kind: 'parcel' | 'doc';
  id: string;
  parcelId: string;
  title: string;
  sub: string;
}

export function GlobalSearch({ autoFocus = false, onNavigate }: { autoFocus?: boolean; onNavigate?: () => void }) {
  const { setPage, setFocusParcelId, setFocusDocParcelId, setMapPreset, setDocsFilter, setSearch } = useApp();
  const parcels = useLiveQuery(() => db.parcels.toArray(), []) ?? [];
  const documents = useLiveQuery(() => db.documents.toArray(), []) ?? [];
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const hits = useMemo<Hit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const parcelHits = parcels
      .filter((p) => !p.archived)
      .filter((p) => [p.code, p.ownerName, p.village, p.district, p.certNo]
        .some((v) => (v ?? '').toLowerCase().includes(q)))
      .slice(0, 6)
      .map((p) => ({
        kind: 'parcel' as const,
        id: p.id,
        parcelId: p.id,
        title: `${p.code} · ${p.ownerName}`,
        sub: `${p.village}, ${p.district} · ${STATUS_MAP[p.status].label} · ${fmtHa(p.areaSurvey)}`,
      }));
    const byId = new Map(parcels.map((p) => [p.id, p]));
    const docHits = documents
      .filter((d) => [d.fileName, d.type, d.parcelId]
        .some((v) => (v ?? '').toLowerCase().includes(q)))
      .slice(0, 3)
      .map((d) => ({
        kind: 'doc' as const,
        id: d.id,
        parcelId: d.parcelId,
        title: `${d.type} · v${d.version}`,
        sub: `${byId.get(d.parcelId)?.code ?? d.parcelId} · ${d.fileName}`,
      }));
    return [...parcelHits, ...docHits];
  }, [query, parcels, documents]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  const choose = (hit: Hit) => {
    setOpen(false);
    setQuery('');
    setSearch('');
    setMapPreset(null);
    setDocsFilter(null);
    if (hit.kind === 'parcel') {
      setFocusParcelId(hit.parcelId);
      setPage('map');
    } else {
      setFocusDocParcelId(hit.parcelId);
      setDocsFilter('all');
      setPage('docs');
    }
    onNavigate?.();
  };

  const clear = () => {
    setQuery('');
    setOpen(false);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(0, hits.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      if (open && hits[active]) {
        e.preventDefault();
        choose(hits[active]);
      } else if (query.trim()) {
        e.preventDefault();
        setMapPreset(null);
        setSearch(query.trim());
        setPage('map');
        setOpen(false);
        onNavigate?.();
      }
    } else if (e.key === 'Escape') {
      clear();
      inputRef.current?.blur();
    }
  };

  const showResults = open && query.trim().length > 0;

  return (
    <div className="global-search" ref={rootRef}>
      <div className="search">
        <Search size={14} />
        <input
          ref={inputRef}
          className="input"
          placeholder="Cari kode, pemilik, desa, sertifikat…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          aria-label="Pencarian global"
          aria-expanded={showResults}
          aria-controls="global-search-results"
          role="combobox"
          aria-autocomplete="list"
        />
        {query ? (
          <button className="search-clear" onClick={clear} aria-label="Hapus pencarian" type="button">
            <X size={13} />
          </button>
        ) : null}
      </div>

      {showResults ? (
        <div className="search-results" id="global-search-results" role="listbox">
          {hits.length === 0 ? (
            <div className="search-empty">Tidak ada hasil untuk “{query.trim()}”.</div>
          ) : hits.map((hit, i) => (
            <button
              key={`${hit.kind}-${hit.id}`}
              type="button"
              role="option"
              aria-selected={i === active}
              className={`search-result ${i === active ? 'active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(hit)}
            >
              {hit.kind === 'parcel' ? <MapPin size={15} /> : <FileText size={15} />}
              <span style={{ minWidth: 0 }}>
                <span className="search-result-title">{hit.title}</span>
                <span className="search-result-sub">{hit.sub}</span>
              </span>
              <span className="search-result-kind">{hit.kind === 'parcel' ? 'Persil' : 'Dokumen'}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
