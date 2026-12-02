import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PageId, Role } from './types';

export type Permission =
  | 'dataset.upload'
  | 'dataset.review'
  | 'dataset.publish'
  | 'document.upload'
  | 'document.verify'
  | 'document.approve'
  | 'parcel.edit'
  | 'geometry.edit'
  | 'user.manage'
  | 'data.reset'
  | 'settings.manage'
  | 'report.export';

export const PERMISSIONS: Record<Role, Permission[]> = {
  admin: [
    'dataset.upload', 'dataset.review', 'dataset.publish', 'document.upload',
    'document.verify', 'document.approve', 'parcel.edit', 'geometry.edit',
    'user.manage', 'data.reset', 'settings.manage', 'report.export',
  ],
  pmo: ['dataset.review', 'dataset.publish', 'document.verify', 'document.approve', 'report.export'],
  steward: ['dataset.upload', 'document.upload', 'document.verify', 'parcel.edit', 'geometry.edit', 'report.export'],
  surveyor: ['dataset.upload', 'geometry.edit', 'parcel.edit', 'report.export'],
  executive: ['report.export'],
};

export const ROLE_ACTOR: Record<Role, string> = {
  admin: 'Nadia Putri',
  executive: 'Aditya Pratama',
  pmo: 'Sari Wulandari',
  steward: 'Rizky Hidayat',
  surveyor: 'Bayu Saputra',
};

interface AppContextValue {
  role: Role;
  setRole: (r: Role) => void;
  actor: string;
  can: (p: Permission) => boolean;
  page: PageId;
  setPage: (p: PageId) => void;
  siteId: string;
  setSiteId: (s: string) => void;
  search: string;
  setSearch: (s: string) => void;
  village: string;
  setVillage: (v: string) => void;
  focusParcelId: string | null;
  setFocusParcelId: (id: string | null) => void;
  focusDocParcelId: string | null;
  setFocusDocParcelId: (id: string | null) => void;
  mapPreset: { label: string; ids: string[] } | null;
  setMapPreset: (preset: { label: string; ids: string[] } | null) => void;
  qualityFocus: 'overlap' | 'invalid' | 'outside' | 'duplicate' | null;
  setQualityFocus: (focus: 'overlap' | 'invalid' | 'outside' | 'duplicate' | null) => void;
  docsFilter: 'all' | 'missing' | 'complete' | null;
  setDocsFilter: (filter: 'all' | 'missing' | 'complete' | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LS_ROLE = 'minegis.role';
const LS_SITE = 'minegis.site';

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role>(() => (localStorage.getItem(LS_ROLE) as Role) || 'admin');
  const [page, setPage] = useState<PageId>('dashboard');
  const [siteId, setSiteIdState] = useState<string>(() => localStorage.getItem(LS_SITE) || 'all');
  const [search, setSearch] = useState('');
  const [village, setVillage] = useState('');
  const [focusParcelId, setFocusParcelId] = useState<string | null>(null);
  const [focusDocParcelId, setFocusDocParcelId] = useState<string | null>(null);
  const [mapPreset, setMapPreset] = useState<{ label: string; ids: string[] } | null>(null);
  const [qualityFocus, setQualityFocus] = useState<'overlap' | 'invalid' | 'outside' | 'duplicate' | null>(null);
  const [docsFilter, setDocsFilter] = useState<'all' | 'missing' | 'complete' | null>(null);

  useEffect(() => {
    localStorage.setItem(LS_ROLE, role);
  }, [role]);
  useEffect(() => {
    localStorage.setItem(LS_SITE, siteId);
  }, [siteId]);

  const setRole = useCallback((r: Role) => setRoleState(r), []);
  const setSiteId = useCallback((s: string) => {
    setSiteIdState(s);
    setVillage('');
  }, []);

  const can = useCallback((p: Permission) => PERMISSIONS[role].includes(p), [role]);

  const value = useMemo<AppContextValue>(() => ({
    role,
    setRole,
    actor: ROLE_ACTOR[role],
    can,
    page,
    setPage,
    siteId,
    setSiteId,
    search,
    setSearch,
    village,
    setVillage,
    focusParcelId,
    setFocusParcelId,
    focusDocParcelId,
    setFocusDocParcelId,
    mapPreset,
    setMapPreset,
    qualityFocus,
    setQualityFocus,
    docsFilter,
    setDocsFilter,
  }), [role, setRole, can, page, siteId, setSiteId, search, village, focusParcelId, focusDocParcelId, mapPreset, qualityFocus, docsFilter]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
