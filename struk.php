<?php
declare(strict_types=1);
require __DIR__ . '/lib/auth.php';
$saya = wajib_login_halaman();

$set = pengaturan_semua();
$lebar = ($set['ukuran_struk'] ?? '58') === '80' ? 80 : 58;

if (isset($_GET['contoh'])) {
    $t = ['no_nota' => date('ymd') . '-001', 'waktu' => date('Y-m-d H:i:s'), 'subtotal' => 33000, 'diskon' => 0, 'total' => 33000,
        'metode_bayar' => 'tunai', 'uang_diterima' => 50000, 'kembalian' => 17000];
    $items = [['nama' => 'Buku tulis 38 lembar', 'qty' => 5, 'harga_jual' => 4000], ['nama' => 'Pulpen gel hitam', 'qty' => 2, 'harga_jual' => 3500], ['nama' => 'Fotokopi / print', 'qty' => 20, 'harga_jual' => 300]];
} else {
    $st = db()->prepare('SELECT * FROM transaksi WHERE id=?');
    $st->execute([(int) ($_GET['id'] ?? 0)]);
    $t = $st->fetch();
    if (!$t) {
        http_response_code(404);
        exit('Transaksi tidak ditemukan.');
    }
    $st = db()->prepare('SELECT nama, qty, harga_jual, isi, satuan FROM transaksi_item WHERE transaksi_id=? ORDER BY id');
    $st->execute([$t['id']]);
    $items = $st->fetchAll();
}
$w = new DateTime($t['waktu']);
?><!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Struk <?= h($t['no_nota']) ?></title>
<link rel="icon" href="assets/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="assets/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="assets/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="assets/apple-touch-icon.png">
<link rel="manifest" href="assets/site.webmanifest">
<style>
@page { size: <?= $lebar ?>mm auto; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; background: #F4F4F3; font-family: 'Courier New', ui-monospace, monospace; color: #000; }
.struk { width: <?= $lebar ?>mm; padding: 4mm <?= $lebar === 80 ? 5 : 3 ?>mm 6mm; background: #fff; margin: 16px auto; font-size: <?= $lebar === 80 ? 12 : 10.5 ?>px; line-height: 1.35; }
.tengah { text-align: center; }
.toko { font-size: 1.35em; font-weight: 700; }
.garis { border-top: 1px dashed #000; margin: 6px 0; }
.baris { display: flex; justify-content: space-between; gap: 6px; }
.baris span:last-child { text-align: right; white-space: nowrap; }
.item { margin-bottom: 3px; }
.total { font-weight: 700; font-size: 1.2em; }
.logo { max-width: 60%; max-height: 18mm; display: block; margin: 0 auto 4px; filter: grayscale(1); }
.tombol { display: flex; gap: 8px; justify-content: center; padding: 16px 12px 0; font-family: system-ui, sans-serif; }
.tombol button { min-height: 48px; padding: 0 22px; border-radius: 12px; border: 1px solid #0A0A0A; background: #fff; font-size: 15px; font-weight: 600; cursor: pointer; }
.tombol button.utama { background: #0A0A0A; color: #fff; }
@media print { body { background: #fff; } .struk { margin: 0; } .tombol { display: none; } }
</style>
</head>
<body>
<?php if (!isset($_GET['bingkai'])): ?>
<div class="tombol">
  <button type="button" class="utama" onclick="window.print()">Cetak struk</button>
  <button type="button" onclick="if (history.length > 1 && !window.opener) history.back(); else window.close();">Tutup</button>
</div>
<?php endif; ?>
<div class="struk">
  <div class="tengah">
    <?php if ($set['logo']): ?><img class="logo" src="<?= h($set['logo']) ?>" alt=""><?php endif; ?>
    <div class="toko"><?= h($set['nama_toko']) ?></div>
    <?php if ($set['alamat_toko']): ?><div><?= h($set['alamat_toko']) ?></div><?php endif; ?>
  </div>
  <div class="garis"></div>
  <div class="baris"><span>No. <?= h($t['no_nota']) ?></span><span><?= $w->format('d/m/Y H.i') ?></span></div>
  <div class="garis"></div>
  <?php foreach ($items as $it): ?>
    <div class="item">
      <div><?= h($it['nama']) ?></div>
      <div class="baris"><span><?= number_format((int) $it['qty'], 0, ',', '.') ?><?= ($it['isi'] ?? 1) > 1 ? ' ' . h($it['satuan']) : '' ?> x <?= number_format((int) $it['harga_jual'], 0, ',', '.') ?></span><span><?= number_format($it['qty'] * $it['harga_jual'], 0, ',', '.') ?></span></div>
    </div>
  <?php endforeach; ?>
  <div class="garis"></div>
  <div class="baris"><span>Subtotal</span><span><?= rupiah((int) $t['subtotal']) ?></span></div>
  <?php if ((int) $t['diskon'] > 0): ?><div class="baris"><span>Diskon</span><span>-<?= rupiah((int) $t['diskon']) ?></span></div><?php endif; ?>
  <div class="baris total"><span>TOTAL</span><span><?= rupiah((int) $t['total']) ?></span></div>
  <?php if ($t['metode_bayar'] === 'tunai'): ?>
    <div class="baris"><span>Tunai</span><span><?= rupiah((int) $t['uang_diterima']) ?></span></div>
    <div class="baris"><span>Kembali</span><span><?= rupiah((int) $t['kembalian']) ?></span></div>
  <?php else: ?>
    <div class="baris"><span>Bayar</span><span>QRIS/Transfer</span></div>
  <?php endif; ?>
  <div class="garis"></div>
  <div class="tengah"><?= h($set['catatan_struk']) ?></div>
</div>
<?php if (isset($_GET['cetak'])): ?>
<script>window.addEventListener('load', () => setTimeout(() => window.print(), 150));</script>
<?php endif; ?>
</body>
</html>
