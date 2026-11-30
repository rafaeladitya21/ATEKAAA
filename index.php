<?php
declare(strict_types=1);
require __DIR__ . '/lib/auth.php';
$saya = wajib_login_halaman();
$set = pengaturan_semua();
$logoMenu = $set['logo_putih'] ?: $set['logo'];
$kelasLogo = ($logoMenu ? ' punya-logo' : '') . ($set['logo_putih'] ? ' logo-putih' : '');
$isiLogo = $logoMenu ? '<img src="' . h($logoMenu) . '" alt="Logo ' . h($set['nama_toko']) . '">' : 'LOGO';
// Bar atas HP berlatar terang: pakai logo biasa (bukan versi putih)
$logoAtas = $set['logo'] ?: $set['logo_putih'];
$isiLogoAtas = $logoAtas ? '<img class="lg-terang" src="' . h($logoAtas) . '" alt="Logo ' . h($set['nama_toko']) . '"><img class="lg-gelap" src="' . h($set['logo_putih'] ?: $logoAtas) . '" alt="">' : 'LOGO';
$v = (string) max(filemtime(__DIR__ . '/assets/app.js'), filemtime(__DIR__ . '/assets/app.css'));
?><!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#F6F7F9">
<script>try{if(localStorage.getItem("atk-tema")==="gelap")document.documentElement.dataset.tema="gelap"}catch(e){}</script>
<title>Toko ATK — Kasir &amp; Pendapatan</title>
<link rel="icon" href="assets/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="assets/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="assets/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="assets/apple-touch-icon.png">
<link rel="manifest" href="assets/site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/app.css?v=<?= $v ?>">
</head>
<body>
<div class="app">
  <aside class="sidebar" aria-label="Menu utama">
    <a class="brand<?= $kelasLogo ?>" href="#beranda">
      <div class="logo<?= $logoMenu ? ' ada' : '' ?>" data-logo><?= $isiLogo ?></div>
      <div class="brand-teks"><div class="brand-nama" data-nama-toko><?= h($set['nama_toko']) ?></div><div class="brand-sub">Toko Alat Tulis</div></div>
    </a>
    <nav class="menu" aria-label="Halaman">
      <div class="menu-judul">MENU</div>
      <div data-menu></div>
    </nav>
    <div class="alat" data-alat></div>
    <div class="pemilik">
      <div class="avatar" data-inisial><?= h(strtoupper(implode('', array_map(fn($w) => $w[0] ?? '', array_slice(preg_split('/\s+/', trim($saya['nama'])), 0, 2))))) ?></div>
      <div style="flex:1;min-width:0"><div class="pemilik-nama" data-nama-pemilik><?= h($saya['nama']) ?></div><div class="pemilik-sub" data-peran><?= $saya['peran'] === 'superadmin' ? 'Super admin' : 'Pemilik toko' ?></div></div>
      <a href="login.php?keluar=1" class="alat-btn" aria-label="Keluar" title="Keluar" style="width:40px;height:40px"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 17l-5-5 5-5M5 12h11"/></svg></a>
    </div>
  </aside>

  <header class="topbar<?= $logoAtas ? ' punya-logo' : '' ?>">
    <div class="logo<?= $logoAtas ? ' ada' : '' ?>" data-logo-atas><?= $isiLogoAtas ?></div>
    <div class="brand-nama" data-nama-toko><?= h($set['nama_toko']) ?></div>
    <div class="alat" data-alat></div>
  </header>

  <main class="isi" id="view" tabindex="-1">
    <div class="memuat">Memuat…</div>
  </main>

  <nav class="bottomnav" aria-label="Menu utama" data-bottomnav></nav>
</div>
<div id="modal-root"></div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<iframe id="cetak" title="Cetak struk" style="position:absolute;width:0;height:0;border:0;left:-9999px" aria-hidden="true"></iframe>
<script src="assets/app.js?v=<?= $v ?>"></script>
</body>
</html>
