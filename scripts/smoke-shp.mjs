import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.SMOKE_URL ?? 'http://127.0.0.1:5173/';
mkdirSync('.smoke', { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.getByText('Progres Akuisisi').first().waitFor({ timeout: 30000 });

  const parcels = await page.evaluate(async () => {
    return await new Promise((resolve, reject) => {
      const req = indexedDB.open('minegis');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction('parcels', 'readonly');
        const all = tx.objectStore('parcels').getAll();
        all.onsuccess = () => resolve(all.result);
        all.onerror = () => reject(all.error);
      };
    });
  });

  const counts = new Map();
  for (const p of parcels) {
    if (p.archived) continue;
    counts.set(p.siteId, (counts.get(p.siteId) ?? 0) + 1);
  }
  const siteId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!siteId) throw new Error('Data seed tidak ditemukan');
  const site = parcels.filter((p) => p.siteId === siteId && !p.archived);
  if (site.length < 10) throw new Error('Data seed site tidak cukup');

  const features = site.map((p, i) => ({
    type: 'Feature',
    properties: {
      code: p.code,
      owner: i === 0 ? 'Nama Diperbarui (uji)' : p.ownerName,
      village: p.village,
      district: p.district,
      cert_no: p.certNo,
      right_type: p.rightType,
      area_doc: p.areaDoc,
    },
    geometry: p.geometry,
  }));

  const sample = site[0].geometry;
  const ring = sample.type === 'Polygon' ? sample.coordinates[0] : sample.coordinates[0][0];
  const offset = 0.003;
  const newFeature = {
    type: 'Feature',
    properties: {
      code: 'TEST-NEW-001',
      owner: 'Pemilik Baru (uji)',
      village: site[0].village,
      district: site[0].district,
      cert_no: 'SHM TEST/2026',
      right_type: 'SHM',
      area_doc: 9000,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [ring.map(([x, y]) => [x + offset, y + offset])],
    },
  };

  const fc = { type: 'FeatureCollection', features: [...features, newFeature] };
  const path = '.smoke/uji-shp.geojson';
  writeFileSync(path, JSON.stringify(fc));

  await page.getByRole('button', { name: 'Update SHP' }).click();
  await page.waitForTimeout(800);
  await page.getByLabel('Pilih site dataset').selectOption(siteId);
  await page.waitForTimeout(500);
  await page.locator('input[type=file]').last().setInputFiles(path);
  await page.getByText('Review perubahan').waitFor({ timeout: 30000 });

  const body = await page.locator('body').innerText();
  if (!body.includes('Baru')) throw new Error('Ringkasan diff tidak tampil');
  await page.screenshot({ path: '.smoke/shp-draft.png' });

  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: /Publish/ }).click();
  await page.getByText(/dipublish/).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: '.smoke/shp-published.png' });

  await page.getByRole('button', { name: 'Riwayat Aktivitas' }).click();
  await page.waitForTimeout(600);
  const audit = await page.locator('body').innerText();
  if (!audit.includes('Publish dataset')) throw new Error('Audit publish tidak tercatat');

  console.log('SHP flow OK: draft → review → publish → audit');
  console.log('runtime errors:', errors.length ? errors.join('\n') : 'none');
  if (errors.length) process.exitCode = 1;
} catch (e) {
  console.error('SHP SMOKE FAILED:', e.message);
  await page.screenshot({ path: '.smoke/shp-failure.png' });
  console.log(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
