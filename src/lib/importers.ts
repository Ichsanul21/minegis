import shp, { parseShp } from 'shpjs';
import * as XLSX from 'xlsx';
import type { Feature, FeatureCollection } from 'geojson';
import { geometryArea, normalizeGeometry } from './geo';
import type { Geometry } from './types';

export interface ParsedFeature {
  code: string;
  props: Record<string, unknown>;
  geometry?: Geometry;
  areaGeom?: number;
}

export interface ParsedImport {
  kind: 'shp' | 'geojson' | 'excel';
  features: ParsedFeature[];
  warnings: string[];
}

const CODE_KEYS = ['code', 'kode', 'nib', 'kode_bidang', 'id_bidang', 'kode_persil', 'id'];
const OWNER_KEYS = ['owner', 'pemilik', 'nama_pemilik', 'owner_name', 'nama'];
const VILLAGE_KEYS = ['village', 'desa', 'kelurahan', 'nama_desa'];
const DISTRICT_KEYS = ['district', 'kecamatan', 'nama_kecamatan'];
const CERT_KEYS = ['cert_no', 'sertifikat', 'no_sertifikat', 'nomor_sertifikat'];
const RIGHT_KEYS = ['right_type', 'jenis_hak', 'hak'];
const AREA_KEYS = ['area_doc', 'luas_dokumen', 'luas_surat', 'luas', 'area', 'area_m2', 'luas_m2'];
const VALUE_KEYS = ['value', 'nilai', 'harga'];

function normKey(k: string): string {
  return k.trim().toLowerCase().replace(/\s+/g, '_');
}

export function pickProp(props: Record<string, unknown>, keys: string[]): unknown {
  const map = new Map<string, unknown>();
  for (const [k, v] of Object.entries(props)) map.set(normKey(k), v);
  for (const k of keys) {
    if (map.has(k)) {
      const v = map.get(k);
      if (v !== undefined && v !== null && v !== '') return v;
    }
  }
  return undefined;
}

function num(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[^\d.,-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function toFeatureArray(result: unknown): unknown[] {
  if (!result) return [];
  if (Array.isArray(result)) return result.flatMap(toFeatureArray);
  const r = result as { type?: string; features?: unknown[]; geometry?: unknown };
  if (r.type === 'FeatureCollection') return r.features ?? [];
  if (r.type === 'Feature') return [result];
  if (Array.isArray(r.features)) return r.features;
  return [];
}

function featureToParsed(feature: any, warnings: string[], index: number): ParsedFeature | null {
  const props = (feature.properties ?? {}) as Record<string, unknown>;
  const rawCode = pickProp(props, CODE_KEYS);
  const code = rawCode == null ? '' : String(rawCode).trim();
  const geometry = normalizeGeometry(feature.geometry ?? feature);
  if (!code) {
    warnings.push(`Baris ${index + 1}: kolom kode/NIB tidak ditemukan — dilewati.`);
    return null;
  }
  if (!geometry) {
    warnings.push(`${code}: geometri tidak valid/tipe tidak didukung — hanya atribut yang dipakai.`);
  }
  return {
    code,
    props,
    geometry: geometry ?? undefined,
    areaGeom: geometry ? geometryArea(geometry) : undefined,
  };
}

function parseGeoJson(text: string, warnings: string[]): ParsedFeature[] {
  const json = JSON.parse(text);
  return toFeatureArray(json)
    .map((f, i) => featureToParsed(f, warnings, i))
    .filter((f): f is ParsedFeature => Boolean(f));
}

function parseExcel(buffer: ArrayBuffer, warnings: string[]): ParsedFeature[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const out: ParsedFeature[] = [];
  rows.forEach((row, i) => {
    const rawCode = pickProp(row, CODE_KEYS);
    const code = rawCode == null ? '' : String(rawCode).trim();
    if (!code) {
      warnings.push(`Baris ${i + 2}: kolom kode/NIB kosong — dilewati.`);
      return;
    }
    out.push({ code, props: row });
  });
  return out;
}

function toParsedFeatures(result: unknown, warnings: string[]): ParsedFeature[] {
  return toFeatureArray(result)
    .map((f, i) => featureToParsed(f, warnings, i))
    .filter((f): f is ParsedFeature => Boolean(f));
}

function fileBase(name: string): string {
  return name.replace(/\.[^.]+$/, '').toLowerCase();
}

function findSidecar(files: File[], base: string, ext: string): File | undefined {
  return files.find((f) => f.name.toLowerCase() === `${base}.${ext}`)
    ?? files.find((f) => fileBase(f.name) === base && f.name.toLowerCase().endsWith(`.${ext}`));
}

export async function parseImportFile(file: File): Promise<ParsedImport> {
  const name = file.name.toLowerCase();
  const warnings: string[] = [];
  if (name.endsWith('.zip') || name.endsWith('.shp')) {
    if (name.endsWith('.shp')) {
      throw new Error('File .shp tunggal tidak cukup. Pilih .shp + .dbf + .prj (+ .cpg) sekaligus, atau bungkus menjadi ZIP.');
    }
    const result = await (async () => {
      try {
        return await shp(await file.arrayBuffer());
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes('but-unzip')) {
          throw new Error('File ZIP tidak valid atau bukan arsip SHP. Pastikan ZIP berisi .shp/.dbf/.shx/.prj.');
        }
        if (msg.toLowerCase().includes('no layers')) {
          throw new Error('ZIP tidak berisi layer .shp yang dikenali.');
        }
        throw e;
      }
    })();
    return { kind: 'shp', features: toParsedFeatures(result, warnings), warnings };
  }
  if (name.endsWith('.geojson') || name.endsWith('.json')) {
    const text = await file.text();
    return { kind: 'geojson', features: parseGeoJson(text, warnings), warnings };
  }
  if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) {
    if (name.endsWith('.csv')) {
      const text = await file.text();
      const wb = XLSX.read(text, { type: 'string' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      const features: ParsedFeature[] = [];
      rows.forEach((row, i) => {
        const rawCode = pickProp(row, CODE_KEYS);
        const code = rawCode == null ? '' : String(rawCode).trim();
        if (!code) {
          warnings.push(`Baris ${i + 2}: kolom kode/NIB kosong — dilewati.`);
          return;
        }
        features.push({ code, props: row });
      });
      return { kind: 'excel', features, warnings };
    }
    return { kind: 'excel', features: parseExcel(await file.arrayBuffer(), warnings), warnings };
  }
  throw new Error('Format tidak didukung. Gunakan ZIP SHP, .shp + .dbf + .prj, GeoJSON, atau Excel/CSV.');
}

export async function parseImportFiles(files: File[]): Promise<ParsedImport> {
  if (!files.length) throw new Error('Pilih minimal satu file.');
  if (files.length === 1) return parseImportFile(files[0]);

  const zip = files.find((f) => f.name.toLowerCase().endsWith('.zip'));
  if (zip) return parseImportFile(zip);

  const shpFiles = files.filter((f) => f.name.toLowerCase().endsWith('.shp'));
  if (shpFiles.length > 1) {
    throw new Error('Pilih satu layer .shp per import. Jika ZIP berisi beberapa layer, pecah arsipnya.');
  }

  if (shpFiles.length === 1) {
    const shpFile = shpFiles[0];
    const base = fileBase(shpFile.name);
    const dbf = findSidecar(files, base, 'dbf');
    if (!dbf) {
      throw new Error('File .dbf tidak ditemukan. Sertakan .shp + .dbf + .prj (+ .cpg) sekaligus, atau gunakan ZIP SHP.');
    }
    const prj = findSidecar(files, base, 'prj');
    const cpg = findSidecar(files, base, 'cpg');
    const warnings: string[] = [];
    if (!prj) warnings.push('File .prj tidak ditemukan; koordinat mengikuti data di dalam .shp.');
    if (!cpg) warnings.push('File .cpg tidak ditemukan; encoding atribut mengikuti .dbf.');

    try {
      const result = await shp({
        shp: await shpFile.arrayBuffer(),
        dbf: await dbf.arrayBuffer(),
        prj: prj ? await prj.arrayBuffer() : undefined,
        cpg: cpg ? await cpg.arrayBuffer() : undefined,
      });
      return { kind: 'shp', features: toParsedFeatures(result, warnings), warnings };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new Error(`Gagal membaca paket SHP: ${msg}`);
    }
  }

  const primary = files.find((f) => /\.(zip|geojson|json|xlsx|xls|csv)$/i.test(f.name));
  if (primary) return parseImportFile(primary);
  throw new Error('Format tidak didukung. Gunakan ZIP SHP, .shp + .dbf + .prj, GeoJSON, atau Excel/CSV.');
}

export function featureToAttributes(f: ParsedFeature): {
  ownerName?: string;
  village?: string;
  district?: string;
  certNo?: string;
  rightType?: string;
  areaDoc?: number;
  value?: number;
} {
  const owner = pickProp(f.props, OWNER_KEYS);
  const village = pickProp(f.props, VILLAGE_KEYS);
  const district = pickProp(f.props, DISTRICT_KEYS);
  const cert = pickProp(f.props, CERT_KEYS);
  const right = pickProp(f.props, RIGHT_KEYS);
  const area = num(pickProp(f.props, AREA_KEYS));
  const value = num(pickProp(f.props, VALUE_KEYS));
  return {
    ownerName: owner == null ? undefined : String(owner).trim(),
    village: village == null ? undefined : String(village).trim(),
    district: district == null ? undefined : String(district).trim(),
    certNo: cert == null ? undefined : String(cert).trim(),
    rightType: right == null ? undefined : String(right).trim(),
    areaDoc: area,
    value,
  };
}

export async function parseReferenceFile(file: File): Promise<FeatureCollection> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.geojson') || name.endsWith('.json')) {
    const json = JSON.parse(await file.text());
    return { type: 'FeatureCollection', features: toFeatureArray(json) as Feature[] };
  }
  if (name.endsWith('.zip')) {
    const result = await shp(await file.arrayBuffer());
    return { type: 'FeatureCollection', features: toFeatureArray(result) as Feature[] };
  }
  if (name.endsWith('.shp')) {
    const geometries = await parseShp(await file.arrayBuffer());
    const features = (geometries ?? [])
      .filter((g): g is { type: string } => Boolean(g) && typeof g === 'object' && 'type' in (g as object))
      .map((geometry) => ({ type: 'Feature' as const, properties: {}, geometry: geometry as never }));
    return { type: 'FeatureCollection', features };
  }
  throw new Error('Format layer referensi tidak didukung. Gunakan GeoJSON, SHP, atau ZIP SHP.');
}

export function downloadExcelTemplate(): void {  const rows = [
    { code: '12.1.0101.0001', owner: 'Nama Pemilik', village: 'Desa', district: 'Kecamatan', cert_no: 'SHM 1234/Desa', right_type: 'SHM', area_doc: 5000, value: 1500000000 },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  XLSX.writeFile(wb, 'template_atribut_persil.xlsx');
}
