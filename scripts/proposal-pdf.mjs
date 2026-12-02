import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { jsPDF } from 'jspdf';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(pathToFileURL('proposal/index.html').href, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({
  content: '.ui{display:none!important}.reveal{opacity:1!important;transform:none!important;transition:none!important}',
});
await page.waitForTimeout(800);

const count = await page.locator('section.slide').count();
const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [1200, 675], compress: true });

for (let i = 0; i < count; i++) {
  await page.evaluate((index) => {
    const slides = [...document.querySelectorAll('section.slide')];
    slides.forEach((slide, i) => slide.classList.toggle('active', i === index));
  }, i);
  await page.waitForTimeout(120);
  const jpeg = await page.locator('section.slide').nth(i).screenshot({ type: 'jpeg', quality: 92 });
  const dataUrl = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  if (i > 0) doc.addPage([1200, 675], 'landscape');
  doc.addImage(dataUrl, 'JPEG', 0, 0, 1200, 675);
}

doc.setProperties({ title: 'Proposal MineGIS by Alenkosa' });
writeFileSync('proposal/Alenkosa-MineGIS-Proposal.pdf', Buffer.from(doc.output('arraybuffer')));
await browser.close();

const pdf = readFileSync('proposal/Alenkosa-MineGIS-Proposal.pdf');
const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
console.log('PDF pages:', pages, 'size:', (pdf.length / 1024 / 1024).toFixed(2), 'MB');
