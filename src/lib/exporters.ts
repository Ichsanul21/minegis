import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { db, setState } from './db';
import type { Metrics } from './metrics';
import type { Parcel, Site } from './types';
import { toFeatureCollection } from './geo';
import { buildShpZip } from './shpWriter';
import { fmtDate, fmtHa, fmtIDRFull, fmtInt, fmtPct } from './format';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportGeoJSON(parcels: Parcel[], filename = 'persil.geojson'): void {
  const fc = toFeatureCollection(parcels);
  downloadBlob(new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json' }), filename);
}

export function exportExcel(
  parcels: Parcel[],
  extras?: { metrics?: Metrics; sites?: Site[] },
  filename = 'persil.xlsx',
): void {
  const rows = parcels.map((p) => ({
    kode: p.code,
    pemilik: p.ownerName,
    desa: p.village,
    kecamatan: p.district,
    sertifikat: p.certNo,
    jenis_hak: p.rightType,
    luas_surat_m2: p.areaDoc,
    luas_ukur_m2: p.areaSurvey,
    luas_geometri_m2: p.areaGeom,
    status: p.status,
    progres: p.progress,
    nilai: p.value,
    sumber_geometri: p.geomSource,
    diperbarui: p.updatedAt,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Persil');

  if (extras?.metrics) {
    const m = extras.metrics;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(m.bySite.map((s) => ({
      site: s.site.name,
      kode: s.site.code,
      luas_ha: +(s.totalArea / 10000).toFixed(2),
      realisasi_ha: +(s.realizedArea / 10000).toFixed(2),
      target_ha: +(s.targetArea / 10000).toFixed(2),
      capaian_pct: +s.pct.toFixed(1),
      persil: s.count,
      selesai: s.doneCount,
    }))), 'Rekap Site');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(m.byVillage.map((v) => ({
      desa: v.village,
      persil: v.count,
      luas_ha: +(v.totalArea / 10000).toFixed(2),
      realisasi_ha: +(v.realizedArea / 10000).toFixed(2),
      progres_pct: +v.avgProgress.toFixed(1),
    }))), 'Rekap Desa');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
      { jenis: 'Persil tanpa progres', jumlah: m.stalled.length },
      { jenis: 'Dokumen kurang', jumlah: m.docMissing.length },
      { jenis: 'Selisih luas > 5%', jumlah: m.areaMismatch.length },
      { jenis: 'Tumpang tindih', jumlah: m.overlaps.length },
      { jenis: 'Geometri tidak valid', jumlah: m.invalidGeometry.length },
      { jenis: 'Di luar site', jumlah: m.outsideSite.length },
      { jenis: 'Bidang sangat kecil (<100 m2)', jumlah: m.slivers.length },
      { jenis: 'Duplikat geometri', jumlah: m.duplicateGeometry.length },
      { jenis: 'Sengketa', jumlah: m.disputes.length },
      { jenis: 'Skor kualitas data (%)', jumlah: +m.dataQualityScore.toFixed(1) },
    ]), 'Pengecualian');
  }
  XLSX.writeFile(wb, filename);
}

export async function exportSHP(parcels: Parcel[]): Promise<void> {
  if (!parcels.length) throw new Error('Tidak ada persil untuk diekspor.');
  const bytes = await buildShpZip(parcels);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  downloadBlob(new Blob([buffer], { type: 'application/zip' }), 'persil.zip');
}

export function exportPDF(metrics: Metrics, siteLabel: string): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 44;
  let y = 56;

  doc.setFillColor(22, 101, 52);
  doc.rect(0, 0, pageW, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text('MineGIS - Ringkasan Progres Land Acquisition', margin, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Lingkup: ${siteLabel}   |   Dicetak: ${fmtDate(new Date())}`, margin, y);
  y += 24;

  const kpis: [string, string][] = [
    ['Target luas', fmtHa(metrics.targetArea, 2)],
    ['Realisasi', fmtHa(metrics.realizedArea, 2)],
    ['Capaian', fmtPct(metrics.pct)],
    ['Selisih target', fmtHa(metrics.variance, 2)],
    ['Persil selesai', `${fmtInt(metrics.doneCount)} / ${fmtInt(metrics.totalCount)}`],
    ['Kelengkapan dokumen', fmtPct(metrics.docCompleteness)],
  ];

  const colW = (pageW - margin * 2) / 3;
  kpis.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = margin + col * colW;
    const cy = y + row * 58;
    doc.setDrawColor(229, 233, 239);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, cy, colW - 10, 48, 5, 5, 'FD');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(label.toUpperCase(), x + 10, cy + 15);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(value, x + 10, cy + 34);
    doc.setFont('helvetica', 'normal');
  });
  y += 2 * 58 + 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Progres per site', margin, y);
  y += 16;

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('Site', margin, y);
  doc.text('Luas', margin + 200, y);
  doc.text('Realisasi', margin + 280, y);
  doc.text('Capaian', margin + 380, y);
  doc.text('Persil', margin + 460, y);
  y += 6;
  doc.setDrawColor(229, 233, 239);
  doc.line(margin, y, pageW - margin, y);
  y += 14;

  doc.setTextColor(15, 23, 42);
  for (const s of metrics.bySite) {
    if (y > pageH - 90) {
      doc.addPage();
      y = 56;
    }
    doc.text(s.site.name, margin, y);
    doc.text(fmtHa(s.totalArea, 1), margin + 200, y);
    doc.text(fmtHa(s.realizedArea, 1), margin + 280, y);
    doc.text(fmtPct(s.pct), margin + 380, y);
    doc.text(`${s.doneCount}/${s.count}`, margin + 460, y);
    y += 18;
  }

  y += 10;
  if (metrics.byVillage.length) {
    if (y > pageH - 120) {
      doc.addPage();
      y = 56;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Progres per desa', margin, y);
    y += 16;
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Desa', margin, y);
    doc.text('Luas', margin + 200, y);
    doc.text('Realisasi', margin + 280, y);
    doc.text('Progres', margin + 380, y);
    doc.text('Persil', margin + 460, y);
    y += 6;
    doc.setDrawColor(229, 233, 239);
    doc.line(margin, y, pageW - margin, y);
    y += 14;
    doc.setTextColor(15, 23, 42);
    for (const v of metrics.byVillage) {
      if (y > pageH - 90) {
        doc.addPage();
        y = 56;
      }
      doc.text(v.village, margin, y);
      doc.text(fmtHa(v.totalArea, 1), margin + 200, y);
      doc.text(fmtHa(v.realizedArea, 1), margin + 280, y);
      doc.text(fmtPct(v.avgProgress), margin + 380, y);
      doc.text(`${v.count}`, margin + 460, y);
      y += 18;
    }
  }

  y += 10;
  if (y > pageH - 130) {
    doc.addPage();
    y = 56;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Pengecualian', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const exceptions: [string, number][] = [
    ['Persil tanpa progres', metrics.stalled.length],
    ['Dokumen wajib kurang', metrics.docMissing.length],
    ['Selisih luas > 5%', metrics.areaMismatch.length],
    ['Tumpang tindih', metrics.overlaps.length],
    ['Geometri tidak valid', metrics.invalidGeometry.length],
    ['Di luar batas site', metrics.outsideSite.length],
    ['Bidang sangat kecil (<100 m2)', metrics.slivers.length],
    ['Duplikat geometri', metrics.duplicateGeometry.length],
    ['Sengketa', metrics.disputes.length],
  ];
  for (const [label, val] of exceptions) {
    doc.text(`- ${label}: ${fmtInt(val)}`, margin, y);
    y += 15;
  }

  y += 10;
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Sumber data: SHP v${metrics.freshness.version?.versionNo ?? '-'} (${fmtDate(metrics.freshness.publishedAt)}) | Realisasi ${fmtHa(metrics.realizedArea, 2)}`,
    margin,
    pageH - 30,
  );

  doc.save(`ringkasan-progres-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportProjectBundle(): Promise<void> {
  const zip = new JSZip();
  const documents = await db.documents.toArray();
  const data = {
    format: 'minegis-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    sites: await db.sites.toArray(),
    owners: await db.owners.toArray(),
    parcels: await db.parcels.toArray(),
    statusHistory: await db.statusHistory.toArray(),
    documents: documents.map(({ blob, ...rest }) => rest),
    datasetVersions: await db.datasetVersions.toArray(),
    datasetChanges: await db.datasetChanges.toArray(),
    targets: await db.targets.toArray(),
    issues: await db.issues.toArray(),
    users: await db.users.toArray(),
    audit: await db.audit.toArray(),
  };
  zip.file('data.json', JSON.stringify(data));
  for (const d of documents) {
    if (d.blob) zip.file(`documents/${d.id}.bin`, d.blob);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  downloadBlob(blob, `minegis-backup-${new Date().toISOString().slice(0, 10)}.zip`);
}

export async function importProjectBundle(file: File): Promise<void> {
  const zip = await JSZip.loadAsync(file);
  const dataFile = zip.file('data.json');
  if (!dataFile) throw new Error('Bundle tidak valid: data.json tidak ditemukan.');
  const data = JSON.parse(await dataFile.async('string'));
  if (data.format !== 'minegis-project') throw new Error('Backup bukan format MineGIS.');

  const tables = [
    db.sites, db.owners, db.parcels, db.statusHistory, db.documents,
    db.datasetVersions, db.datasetChanges, db.targets, db.issues, db.users, db.audit,
  ];
  await db.transaction('rw', tables, async () => {
    for (const t of tables) await t.clear();
    await db.sites.bulkPut(data.sites ?? []);
    await db.owners.bulkPut(data.owners ?? []);
    await db.parcels.bulkPut(data.parcels ?? []);
    await db.statusHistory.bulkPut(data.statusHistory ?? []);
    await db.documents.bulkPut(data.documents ?? []);
    await db.datasetVersions.bulkPut(data.datasetVersions ?? []);
    await db.datasetChanges.bulkPut(data.datasetChanges ?? []);
    await db.targets.bulkPut(data.targets ?? []);
    await db.issues.bulkPut(data.issues ?? []);
    await db.users.bulkPut(data.users ?? []);
    if (data.audit) await db.audit.bulkPut(data.audit);
  });

  const docs = await db.documents.toArray();
  for (const d of docs) {
    const f = zip.file(`documents/${d.id}.bin`);
    if (f) {
      const blob = await f.async('blob');
      await db.documents.update(d.id, { blob });
    }
  }
  await setState('seeded', true);
}
