import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'proposal/assets/shots';
mkdirSync(OUT, { recursive: true });
const BASE = process.env.SMOKE_URL ?? 'http://127.0.0.1:5173/';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const shot = async (name) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
};

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.getByText('Progres Akuisisi').first().waitFor({ timeout: 40000 });
await page.locator('.esri-view').first().waitFor({ timeout: 25000 }).catch(() => {});
await page.waitForTimeout(2200);
await shot('dashboard');

await page.getByRole('button', { name: /Tumpang tindih/ }).first().click();
await page.waitForTimeout(700);
await shot('quality-modal');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

await page.locator('[data-testid="scurve"]').scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await shot('dashboard-charts');

const uploadFc = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => {
    const q = indexedDB.open('minegis');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
  const parcels = await new Promise((res) => {
    const tx = db.transaction('parcels', 'readonly');
    const r = tx.objectStore('parcels').getAll();
    r.onsuccess = () => res(r.result);
    r.onerror = () => res([]);
  });
  const site = parcels.filter((p) => p.siteId === 'site-babulu' && !p.archived);
  const features = site.map((p) => ({
    type: 'Feature',
    properties: {
      code: p.code,
      owner: p.ownerName,
      village: p.village,
      district: p.district,
      cert_no: p.certNo,
      right_type: p.rightType,
      area_doc: p.areaDoc,
    },
    geometry: JSON.parse(JSON.stringify(p.geometry)),
  }));
  if (features[0]) features[0].properties.owner = 'Pemilik Diperbarui (contoh)';
  if (features[1]) features[1].properties.area_doc = Math.round(features[1].properties.area_doc * 1.04);
  const shift = (coords) => (Array.isArray(coords[0]) ? coords.map(shift) : [coords[0] + 0.0004, coords[1] + 0.0004]);
  if (features[2]) features[2].geometry.coordinates = shift(features[2].geometry.coordinates);
  features.pop();
  const sample = site[0].geometry;
  const ring = sample.type === 'Polygon' ? sample.coordinates[0] : sample.coordinates[0][0];
  features.push({
    type: 'Feature',
    properties: {
      code: 'TEST-NEW-001',
      owner: 'Pemilik Baru (contoh)',
      village: site[0].village,
      district: site[0].district,
      cert_no: 'SHM TEST/2026',
      right_type: 'SHM',
      area_doc: 9000,
    },
    geometry: {
      type: 'Polygon',
      coordinates: [ring.map(([x, y]) => [x + 0.003, y + 0.003])],
    },
  });
  return { type: 'FeatureCollection', features };
});
writeFileSync('proposal/assets/uji-proposal.geojson', JSON.stringify(uploadFc));

await page.getByRole('button', { name: 'Peta', exact: true }).click();
await page.locator('.esri-view').first().waitFor({ timeout: 25000 }).catch(() => {});
await page.waitForTimeout(2200);
await shot('map');

const search = page.getByLabel('Pencarian global');
await search.fill('64.01.1.K001');
await page.locator('.search-result').first().waitFor({ timeout: 10000 });
await page.locator('.search-result').first().click();
await page.locator('.drawer').waitFor({ timeout: 10000 });
await page.waitForTimeout(1000);
await shot('parcel-drawer');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

await page.getByRole('button', { name: 'Dokumen', exact: true }).click();
await page.waitForTimeout(1400);
await page.evaluate(() => {
  const grid = document.querySelector('.docs-grid');
  if (grid?.lastElementChild) grid.lastElementChild.remove();
  if (grid) grid.style.gridTemplateColumns = '300px minmax(0, 1fr)';
});
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/documents.png` });
console.log('shot documents');

await page.getByRole('button', { name: 'Update SHP', exact: true }).click();
await page.waitForTimeout(900);
const siteSelect = page.getByLabel('Pilih site dataset');
const values = await siteSelect.locator('option').evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean));
await siteSelect.selectOption(values.includes('site-babulu') ? 'site-babulu' : values[0]);
await page.waitForTimeout(700);
await page.locator('input[type=file]').last().setInputFiles('proposal/assets/uji-proposal.geojson');
await page.getByText('Review perubahan').waitFor({ timeout: 30000 });
await page.waitForTimeout(1200);
await shot('shp-diff');

await page.getByRole('button', { name: 'Pengguna & Peran', exact: true }).click();
await page.waitForTimeout(900);
await shot('users');

await page.getByRole('button', { name: 'Riwayat Aktivitas', exact: true }).click();
await page.waitForTimeout(900);
await shot('audit');

await page.getByRole('button', { name: 'Pengaturan', exact: true }).click();
await page.waitForTimeout(900);
await shot('settings');

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto(BASE, { waitUntil: 'domcontentloaded' });
await mobile.getByText('Progres Akuisisi').first().waitFor({ timeout: 40000 });
await mobile.waitForTimeout(2000);
await mobile.screenshot({ path: `${OUT}/mobile-dashboard.png` });
console.log('shot mobile-dashboard');
await mobile.getByRole('button', { name: 'Peta', exact: true }).click();
await mobile.waitForTimeout(1800);
await mobile.screenshot({ path: `${OUT}/mobile-map.png` });
console.log('shot mobile-map');

console.log('errors:', errors.length ? errors.join('\n') : 'none');
await browser.close();
