<?php
declare(strict_types=1);
require __DIR__ . '/lib/auth.php';
wajib_login_halaman();

$ym = preg_match('/^\d{4}-\d{2}$/', $_GET['bulan'] ?? '') ? $_GET['bulan'] : date('Y-m');
$format = ($_GET['format'] ?? 'pdf') === 'xlsx' ? 'xlsx' : 'pdf';
$set = pengaturan_semua();
$d = keuangan($ym);
$judulBulan = $d['nama_bulan'] . ' ' . substr($ym, 0, 4);

[$a, $b] = rentang_bulan($ym);
$perBarang = q('SELECT ti.nama, SUM(ti.qty*ti.isi) qty, SUM(ti.qty*ti.harga_jual) pendapatan, ROUND(SUM(ti.qty*ti.harga_beli)) modal
    FROM transaksi_item ti JOIN transaksi t ON t.id=ti.transaksi_id WHERE t.waktu >= ? AND t.waktu < ?
    GROUP BY ti.nama ORDER BY pendapatan DESC', [$a, $b])->fetchAll();
$belanja = q("SELECT b.tanggal, COALESCE(p.nama,'(barang dihapus)') nama, b.qty, b.harga_beli FROM belanja_stok b LEFT JOIN produk p ON p.id=b.produk_id
    WHERE b.tanggal >= ? AND b.tanggal < ? ORDER BY b.tanggal", [$a, $b])->fetchAll();
$rekap = array_reverse($d['rekap']);

function status_kas(array $r): string
{
    if (!$r['tutup']) return 'Belum ditutup';
    $s = $r['tutup']['selisih'];
    return $s === 0 ? 'Cocok' : 'Selisih ' . ($s > 0 ? '+' : '-') . 'Rp ' . number_format(abs($s), 0, ',', '.');
}

// ======================= EXCEL (.xlsx) =======================
if ($format === 'xlsx') {
    $sheets = [];
    $sheets['Ringkasan'] = [
        [['Laporan Keuangan ' . $set['nama_toko'], 1]],
        [['Periode: ' . $judulBulan]],
        [],
        [['Keterangan', 1], ['Jumlah', 1]],
        ['Pendapatan', [$d['pendapatan'], 2]],
        ['Jumlah transaksi', $d['transaksi']],
        ['Modal barang terjual', [$d['modal'], 2]],
        ['Untung kotor', [$d['pendapatan'] - $d['modal'], 2]],
        ['Biaya operasional', [$d['operasional'], 2]],
        [['Untung bersih', 1], [$d['untung_bersih'], 3]],
        [],
        ['Belanja stok (modal, info)', [$d['belanja_stok'], 2]],
        ['Margin kotor', $d['pendapatan'] ? round(($d['pendapatan'] - $d['modal']) / $d['pendapatan'] * 100, 1) . '%' : '0%'],
    ];
    $rows = [[['Tanggal', 1], ['Transaksi', 1], ['Pendapatan', 1], ['Untung kotor', 1], ['Pengeluaran', 1], ['Kas sistem (tunai)', 1], ['Kas fisik', 1], ['Status kas', 1]]];
    foreach ($rekap as $r) {
        $rows[] = [$r['tanggal'], $r['transaksi'], [$r['pendapatan'], 2], [$r['untung'], 2], [$r['pengeluaran'], 2], [$r['tunai'], 2],
            $r['tutup'] ? [$r['tutup']['kas_fisik'], 2] : '', status_kas($r)];
    }
    $sheets['Rekap harian'] = $rows;
    $rows = [[['Barang', 1], ['Terjual', 1], ['Pendapatan', 1], ['Modal', 1], ['Untung kotor', 1]]];
    foreach ($perBarang as $p) $rows[] = [$p['nama'], (int) $p['qty'], [(int) $p['pendapatan'], 2], [(int) $p['modal'], 2], [$p['pendapatan'] - $p['modal'], 2]];
    $sheets['Penjualan per barang'] = $rows;
    $rows = [[['Tanggal', 1], ['Kategori', 1], ['Catatan', 1], ['Jumlah', 1]]];
    foreach (array_reverse($d['pengeluaran']) as $p) $rows[] = [$p['tanggal'], $p['kategori'], (string) $p['catatan'], [(int) $p['jumlah'], 2]];
    $rows[] = [];
    $rows[] = [['Total', 1], '', '', [$d['operasional'], 3]];
    $sheets['Pengeluaran'] = $rows;
    $rows = [[['Tanggal', 1], ['Barang', 1], ['Qty', 1], ['Harga beli', 1], ['Total', 1]]];
    foreach ($belanja as $p) $rows[] = [$p['tanggal'], $p['nama'], (int) $p['qty'], [(int) round((float) $p['harga_beli']), 2], [(int) round($p['qty'] * $p['harga_beli']), 2]];
    $sheets['Belanja stok'] = $rows;

    $lebar = [
        'Ringkasan' => [32, 20], 'Rekap harian' => [12, 11, 16, 16, 16, 18, 16, 20],
        'Penjualan per barang' => [34, 10, 16, 16, 16], 'Pengeluaran' => [12, 24, 36, 16], 'Belanja stok' => [12, 34, 8, 14, 16],
    ];

    $kol = fn(int $i) => ($i >= 26 ? chr(64 + intdiv($i, 26)) : '') . chr(65 + $i % 26);
    $x = fn($s) => htmlspecialchars((string) $s, ENT_XML1 | ENT_QUOTES, 'UTF-8');

    $tmp = tempnam(sys_get_temp_dir(), 'xlsx');
    $zip = new ZipArchive();
    $zip->open($tmp, ZipArchive::OVERWRITE);
    $ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
    $wbSheets = '';
    $wbRels = '';
    $i = 0;
    foreach ($sheets as $nama => $data) {
        $i++;
        $ct .= '<Override PartName="/xl/worksheets/sheet' . $i . '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        $wbSheets .= '<sheet name="' . $x($nama) . '" sheetId="' . $i . '" r:id="rId' . $i . '"/>';
        $wbRels .= '<Relationship Id="rId' . $i . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' . $i . '.xml"/>';
        $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>';
        foreach ($lebar[$nama] as $c => $w) $xml .= '<col min="' . ($c + 1) . '" max="' . ($c + 1) . '" width="' . $w . '" customWidth="1"/>';
        $xml .= '</cols><sheetData>';
        foreach ($data as $r => $baris) {
            $xml .= '<row r="' . ($r + 1) . '">';
            foreach ($baris as $c => $sel) {
                [$v, $gaya] = is_array($sel) ? [$sel[0], $sel[1] ?? 0] : [$sel, 0];
                $ref = $kol($c) . ($r + 1);
                if (is_int($v) || is_float($v)) $xml .= '<c r="' . $ref . '" s="' . $gaya . '"><v>' . $v . '</v></c>';
                elseif ($v !== '') $xml .= '<c r="' . $ref . '" s="' . $gaya . '" t="inlineStr"><is><t>' . $x($v) . '</t></is></c>';
            }
            $xml .= '</row>';
        }
        $xml .= '</sheetData></worksheet>';
        $zip->addFromString("xl/worksheets/sheet$i.xml", $xml);
    }
    $zip->addFromString('[Content_Types].xml', $ct . '</Types>');
    $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
    $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' . $wbSheets . '</sheets></workbook>');
    $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' . $wbRels . '<Relationship Id="rId' . ($i + 1) . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    $zip->addFromString('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        . '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;Rp &quot;#,##0;[Red]\-&quot;Rp &quot;#,##0"/></numFmts>'
        . '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
        . '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
        . '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
        . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        . '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
        . '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs>'
        . '</styleSheet>');
    $zip->close();

    $nama = 'Laporan-' . preg_replace('/[^A-Za-z0-9]+/', '-', $set['nama_toko']) . '-' . $ym . '.xlsx';
    header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    header('Content-Disposition: attachment; filename="' . $nama . '"');
    header('Content-Length: ' . filesize($tmp));
    readfile($tmp);
    unlink($tmp);
    exit;
}

// ======================= PDF (halaman cetak) =======================
?><!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Laporan <?= h($set['nama_toko']) ?> — <?= h($judulBulan) ?></title>
<link rel="icon" href="assets/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="assets/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="assets/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="assets/apple-touch-icon.png">
<link rel="manifest" href="assets/site.webmanifest">
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; color: #0A0A0A; font-size: 11pt; background: #F4F4F3; }
.kertas { max-width: 210mm; margin: 20px auto; background: #fff; padding: 14mm; }
h1 { font-size: 20pt; margin: 0; font-weight: 800; }
h2 { font-size: 12pt; margin: 22px 0 8px; }
.sub { color: #6B6B6B; margin-top: 2px; }
.ringkas { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #E8E8E6; border-radius: 10px; margin-top: 16px; overflow: hidden; }
.ringkas div { padding: 10px 12px; }
.ringkas div + div { border-left: 1px solid #E8E8E6; }
.ringkas .l { font-size: 9pt; color: #6B6B6B; }
.ringkas .v { font-size: 13pt; font-weight: 800; margin-top: 2px; }
.ringkas .hitam { background: #0A0A0A; color: #fff; }
.ringkas .hitam .l { color: #B5B5B5; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
th { text-align: left; font-weight: 600; color: #6B6B6B; border-bottom: 1px solid #0A0A0A; padding: 5px 6px; }
td { padding: 4px 6px; border-bottom: 1px solid #EDEDEB; }
.k { text-align: right; white-space: nowrap; }
tfoot td { font-weight: 700; border-top: 1px solid #0A0A0A; border-bottom: 0; }
.tombol { position: fixed; top: 16px; right: 16px; display: flex; gap: 8px; }
.tombol button { min-height: 44px; padding: 0 18px; border-radius: 12px; border: 0; background: #0A0A0A; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
.kaki { margin-top: 24px; font-size: 8.5pt; color: #6B6B6B; }
@media print { body { background: #fff; } .kertas { margin: 0; padding: 0; max-width: none; } .tombol { display: none; } tr { break-inside: avoid; } }
</style>
</head>
<body>
<div class="tombol"><button type="button" onclick="window.print()">Cetak / Simpan PDF</button></div>
<div class="kertas">
  <h1><?= h($set['nama_toko']) ?></h1>
  <div class="sub">Laporan keuangan <?= h($judulBulan) ?> · dicetak <?= date('d/m/Y H.i') ?></div>

  <div class="ringkas">
    <div><div class="l">Pendapatan</div><div class="v"><?= rupiah($d['pendapatan']) ?></div><div class="l"><?= number_format($d['transaksi'], 0, ',', '.') ?> transaksi</div></div>
    <div><div class="l">− Modal barang terjual</div><div class="v"><?= rupiah($d['modal']) ?></div></div>
    <div><div class="l">− Biaya operasional</div><div class="v"><?= rupiah($d['operasional']) ?></div></div>
    <div class="hitam"><div class="l">= Untung bersih</div><div class="v"><?= rupiah($d['untung_bersih']) ?></div></div>
  </div>

  <h2>Rekap harian</h2>
  <table>
    <thead><tr><th>Tanggal</th><th class="k">Transaksi</th><th class="k">Pendapatan</th><th class="k">Untung kotor</th><th class="k">Pengeluaran</th><th>Kas</th></tr></thead>
    <tbody>
    <?php foreach ($rekap as $r): ?>
      <tr><td><?= h($r['label']) ?></td><td class="k"><?= $r['transaksi'] ?></td><td class="k"><?= rupiah($r['pendapatan']) ?></td><td class="k"><?= rupiah($r['untung']) ?></td><td class="k"><?= $r['pengeluaran'] ? rupiah($r['pengeluaran']) : '—' ?></td><td><?= h(status_kas($r)) ?></td></tr>
    <?php endforeach; ?>
    </tbody>
    <tfoot><tr><td>Total</td><td class="k"><?= number_format($d['transaksi'], 0, ',', '.') ?></td><td class="k"><?= rupiah($d['pendapatan']) ?></td><td class="k"><?= rupiah($d['pendapatan'] - $d['modal']) ?></td><td class="k"><?= rupiah($d['operasional']) ?></td><td></td></tr></tfoot>
  </table>

  <h2>Penjualan per barang</h2>
  <table>
    <thead><tr><th>Barang</th><th class="k">Terjual</th><th class="k">Pendapatan</th><th class="k">Modal</th><th class="k">Untung kotor</th></tr></thead>
    <tbody>
    <?php foreach ($perBarang as $p): ?>
      <tr><td><?= h($p['nama']) ?></td><td class="k"><?= number_format((int) $p['qty'], 0, ',', '.') ?></td><td class="k"><?= rupiah((int) $p['pendapatan']) ?></td><td class="k"><?= rupiah((int) $p['modal']) ?></td><td class="k"><?= rupiah($p['pendapatan'] - $p['modal']) ?></td></tr>
    <?php endforeach; ?>
    </tbody>
  </table>

  <h2>Pengeluaran operasional</h2>
  <table>
    <thead><tr><th>Tanggal</th><th>Kategori</th><th>Catatan</th><th class="k">Jumlah</th></tr></thead>
    <tbody>
    <?php foreach (array_reverse($d['pengeluaran']) as $p): ?>
      <tr><td><?= h(date('d/m', strtotime($p['tanggal']))) ?></td><td><?= h($p['kategori']) ?></td><td><?= h($p['catatan'] ?: '—') ?></td><td class="k"><?= rupiah((int) $p['jumlah']) ?></td></tr>
    <?php endforeach; ?>
    <?php if (!$d['pengeluaran']): ?><tr><td colspan="4">Tidak ada pengeluaran.</td></tr><?php endif; ?>
    </tbody>
    <tfoot><tr><td colspan="3">Total</td><td class="k"><?= rupiah($d['operasional']) ?></td></tr></tfoot>
  </table>

  <div class="kaki">Untung kotor = pendapatan − modal barang terjual (harga beli saat transaksi). Untung bersih = pendapatan − modal barang terjual − biaya operasional. Belanja stok bulan ini <?= rupiah($d['belanja_stok']) ?> tidak dikurangkan lagi karena sudah terhitung lewat modal barang terjual.</div>
</div>
<script>window.addEventListener('load', () => setTimeout(() => window.print(), 400));</script>
</body>
</html>
