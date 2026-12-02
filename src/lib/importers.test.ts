import { describe, expect, it } from 'vitest';
// @ts-expect-error Node types are not part of the browser tsconfig.
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { parseImportFiles } from './importers';

async function sampleFiles(): Promise<File[]> {
  const zip = await JSZip.loadAsync(readFileSync('shp/PENAJAMPASERUTARA/persil_kebun_penajam.zip'));
  const files: File[] = [];
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const buffer = await entry.async('arraybuffer');
    files.push(new File([buffer], entry.name.split('/').pop() ?? entry.name));
  }
  return files;
}

describe('multi-file SHP import', () => {
  it('parses .shp + .dbf + .prj selected together', async () => {
    const files = await sampleFiles();
    const parsed = await parseImportFiles(files);
    expect(parsed.kind).toBe('shp');
    expect(parsed.features.length).toBeGreaterThan(0);
    expect(parsed.features[0]?.code).toBeTruthy();
    expect(parsed.features[0]?.geometry).toBeTruthy();
  });

  it('rejects .shp without .dbf with a clear message', async () => {
    const files = await sampleFiles();
    const shp = files.filter((f) => f.name.toLowerCase().endsWith('.shp'));
    const prj = files.filter((f) => f.name.toLowerCase().endsWith('.prj'));
    await expect(parseImportFiles([...shp, ...prj])).rejects.toThrow(/\.dbf/);
  });
});
