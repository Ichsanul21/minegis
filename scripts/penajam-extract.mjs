import { createExtractorFromFile } from 'node-unrar-js';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const targetPath = join(tmpdir(), 'opencode-penajam');
mkdirSync(targetPath, { recursive: true });

const patterns = [
  /ADMINISTRASIKECAMATAN_AR_50K\.(shp|shx|dbf|prj|cpg)$/i,
  /ADMINISTRASI_LN_50K\.(shp|shx|dbf|prj|cpg)$/i,
  /TAMBANG_AR_50K\.(shp|shx|dbf|prj|cpg)$/i,
  /PEMUKIMAN_AR_50K\.(shp|shx|dbf|prj|cpg)$/i,
  /NONAGRIHUTANKERING_AR_50K\.(shp|shx|dbf|prj|cpg)$/i,
  /AGRIKEBUN_AR_50K\.(shp|shx|dbf|prj|cpg)$/i,
  /SUNGAI_AR_50K\.(shp|shx|dbf|prj|cpg)$/i,
];

const extractor = await createExtractorFromFile({
  filepath: 'shp/PENAJAMPASERUTARA.rar',
  targetPath,
});
const extracted = extractor.extract({
  files: (fileHeader) => patterns.some((re) => re.test(fileHeader.name)),
});
let count = 0;
for (const f of extracted.files) {
  console.log(f.fileHeader.name, f.fileHeader.unpSize);
  count++;
}
console.log('extracted', count);
