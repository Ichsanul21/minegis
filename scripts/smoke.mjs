import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.SMOKE_URL ?? 'http://127.0.0.1:5173/';
const OUT = '.smoke';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });

const errors = [];
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`CONSOLE: ${msg.text().slice(0, 220)}`);
});

const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
  console.log(`shot ${name}`);
};
const nav = (name) => page.getByRole('button', { name, exact: true });

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.getByText('Progres Akuisisi').first().waitFor({ timeout: 30000 });

  // peta dashboard dimuat lazy; tunggu view ArcGIS muncul
  await page.getByText('Peta progres').first().waitFor({ timeout: 15000 });
  await page.locator('.esri-view').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(1800);
  await shot('dashboard');

  const dashText = await page.locator('body').innerText();
  if (!dashText.includes('Target luas') || !dashText.includes('Kurva S')) {
    throw new Error('Dashboard KPI/chart tidak tampil');
  }
  if (!dashText.includes('Peta progres') || !(await page.getByRole('button', { name: 'Buka peta' }).first().isVisible())) {
    throw new Error('Kartu peta dashboard tidak tampil');
  }

  // seed harus memuat persil kebun nyata (EEST/RBI) dan layer referensi EEST
  const seeded = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => {
      const q = indexedDB.open('minegis');
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    const rows = (store) => new Promise((res) => {
      const tx = db.transaction(store, 'readonly');
      const r = tx.objectStore(store).getAll();
      r.onsuccess = () => res(r.result);
      r.onerror = () => res([]);
    });
    const parcels = await rows('parcels');
    const refs = await rows('referenceLayers');
    return {
      total: parcels.length,
      kebun: parcels.filter((p) => p.id.startsWith('kebun-')).length,
      eestRef: refs.some((r) => String(r.name).includes('EEST')),
      estimateLabeled: parcels.filter((p) => p.geomSource === 'Geometri estimasi').length,
    };
  });
  if (seeded.kebun < 20 || !seeded.eestRef || seeded.estimateLabeled !== 0 || seeded.total !== seeded.kebun) {
    throw new Error(`Seed SHP tidak sesuai: ${JSON.stringify(seeded)}`);
  }

  // chart hover tooltip
  const chart = page.locator('[data-testid="scurve"]');
  await chart.scrollIntoViewIfNeeded();
  await page.locator('[data-testid="scurve"] svg').hover({ position: { x: 380, y: 120 } });
  await page.locator('[data-testid="scurve-tip"]').waitFor({ timeout: 5000 });

  // dashboard exception shortcut must open a non-empty map preset
  await page.getByRole('button', { name: /Tanpa progres/ }).first().click();
  await page.getByText(/Filter aktif: Persil tanpa progres/).first().waitFor({ timeout: 15000 });
  const presetText = await page.locator('body').innerText();
  const presetMatch = /(\d+) dari (\d+) persil ditampilkan/.exec(presetText);
  if (!presetMatch || Number(presetMatch[1]) === 0) throw new Error('Preset tanpa progres kosong');
  await nav('Dashboard').click();
  await page.waitForTimeout(500);

  // modal kualitas data
  const qualityBtn = page.getByRole('button', { name: /Tumpang tindih/ }).first();
  if (await qualityBtn.count()) {
    await qualityBtn.scrollIntoViewIfNeeded();
    await qualityBtn.click();
    if (!(await page.locator('.modal-backdrop').first().isVisible())) throw new Error('Modal kualitas tidak terbuka');
    await page.locator('.modal-backdrop').click({ position: { x: 8, y: 8 } });
    await page.waitForTimeout(250);
  }

  await page.getByRole('button', { name: 'Buka peta' }).first().click();
  await page.locator('.esri-view').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(2500);
  await shot('map');

  // overlay tumpang tindih
  const overlapBtn = page.locator('button[title^="Tumpang tindih"]').first();
  if (await overlapBtn.count() && await overlapBtn.isEnabled()) {
    await overlapBtn.click();
    await page.waitForTimeout(500);
    if (!(await overlapBtn.evaluate((el) => el.classList.contains('btn-primary')))) throw new Error('Overlay tumpang tindih tidak aktif');
    await overlapBtn.click();
  }

  // minimize / buka filter
  const hideFilter = page.getByLabel('Sembunyikan filter');
  if (await hideFilter.count()) {
    await hideFilter.first().click();
    await page.waitForTimeout(300);
    const closed = await page.locator('.map-panel.closed').count();
    const fabVisible = await page.getByRole('button', { name: /^Filter/ }).first().isVisible();
    if (!closed || !fabVisible) throw new Error('Panel filter tidak bisa diminimize');
    await page.getByRole('button', { name: /^Filter/ }).first().click();
    await page.waitForTimeout(300);
    if (!(await page.locator('.map-panel.open').first().isVisible())) throw new Error('Panel filter tidak terbuka kembali');
  }
  await shot('map-filter');

  await nav('Update SHP').click();
  await page.waitForTimeout(1200);
  await shot('shp');

  await nav('Dokumen').click();
  await page.waitForTimeout(900);
  const project = page.getByLabel('Filter site');
  const projectValues = await project.locator('option').evaluateAll((opts) => opts.map((o) => o.value));
  const firstSite = projectValues.find((v) => v && v !== 'all') ?? 'all';
  await project.selectOption(firstSite);
  await page.waitForTimeout(500);
  const docsText = await page.locator('body').innerText();
  if (!docsText.includes('64.01.')) throw new Error('Filter project dokumen tidak bekerja');
  await page.getByLabel('Filter kelengkapan').selectOption('missing');
  await page.waitForTimeout(400);
  await shot('docs-filter');

  await nav('Pengguna & Peran').click();
  await page.waitForTimeout(800);
  await shot('users');

  await nav('Pengaturan').click();
  await page.waitForTimeout(700);
  await shot('settings');

  // ekspor SHP harus menghasilkan unduhan ZIP (bukan gagal senyap)
  await page.locator('summary').first().click();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.getByRole('button', { name: /Shapefile \(ZIP\)/ }).click(),
  ]);
  if (!download.suggestedFilename().endsWith('.zip')) throw new Error('Ekspor SHP tidak menghasilkan ZIP');
  console.log('export shp:', download.suggestedFilename());

  // responsive: filter peta menjadi bottom sheet
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto(BASE, { waitUntil: 'domcontentloaded' });
  await mobile.getByText('Progres Akuisisi').first().waitFor({ timeout: 30000 });
  await mobile.getByRole('button', { name: 'Buka peta' }).first().click();
  await mobile.waitForTimeout(1200);
  const mobileFab = mobile.getByRole('button', { name: /^Filter/ }).first();
  if (!(await mobileFab.isVisible())) throw new Error('Tombol filter mobile tidak tampil');
  await mobileFab.click();
  await mobile.waitForTimeout(400);
  if (!(await mobile.locator('.map-panel.open').first().isVisible())) throw new Error('Bottom sheet filter tidak terbuka');
  if (!(await mobile.locator('.map-sheet-backdrop').first().isVisible())) throw new Error('Backdrop bottom sheet tidak tampil');
  await mobile.screenshot({ path: `${OUT}/mobile-map-filter.png` });
  await mobile.close();

  console.log('--- runtime errors ---');
  console.log(errors.length ? errors.join('\n') : 'none');
  if (errors.some((e) => e.startsWith('PAGEERROR'))) process.exitCode = 1;
} catch (e) {
  console.error('SMOKE FAILED:', e.message);
  await shot('failure');
  console.log(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
