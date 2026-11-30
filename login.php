<?php
declare(strict_types=1);
require __DIR__ . '/lib/auth.php';

$pesan = '';
$username = '';
try {
    $set = pengaturan_semua();
    mulai_sesi();
} catch (Throwable $e) {
    halaman_galat_db($e);
}

if (isset($_GET['keluar'])) {
    keluar();
    header('Location: login.php');
    exit;
}
if (pengguna()) {
    header('Location: ./');
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = (string) ($_POST['username'] ?? '');
    $gagal = $_SESSION['gagal'] ?? 0;
    if (!hash_equals(token_csrf(), (string) ($_POST['csrf'] ?? ''))) {
        $pesan = 'Sesi kedaluwarsa. Silakan coba lagi.';
    } elseif ($gagal >= 5 && time() - ($_SESSION['gagal_waktu'] ?? 0) < 60) {
        $pesan = 'Terlalu banyak percobaan. Tunggu 1 menit lalu coba lagi.';
    } elseif (coba_login($username, (string) ($_POST['password'] ?? ''))) {
        unset($_SESSION['gagal'], $_SESSION['gagal_waktu']);
        header('Location: ./');
        exit;
    } else {
        usleep(400000);
        $_SESSION['gagal'] = $gagal + 1;
        $_SESSION['gagal_waktu'] = time();
        $pesan = 'Username atau password salah.';
    }
}
$logoPutih = $set['logo_putih'] ?: '';
$logo = $set['logo'] ?: '';
?><!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1F3557">
<script>try{if(localStorage.getItem("atk-tema")==="gelap")document.documentElement.dataset.tema="gelap"}catch(e){}</script>
<title>Masuk — <?= h($set['nama_toko']) ?></title>
<link rel="icon" href="assets/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="assets/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="assets/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="assets/apple-touch-icon.png">
<link rel="manifest" href="assets/site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/app.css?v=<?= filemtime(__DIR__ . '/assets/app.css') ?>">
<style>
.masuk { min-height: 100vh; display: flex; }
.masuk-kiri { flex: 1 1 50%; background: var(--sb); color: #fff; display: flex; flex-direction: column; justify-content: space-between; padding: 40px; gap: 32px; }
.masuk-kiri img { width: min(360px, 80%); height: auto; display: block; }
.masuk-kiri .logo-kartu { display: inline-block; }
.masuk-kiri h2 { margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -.02em; line-height: 1.2; max-width: 420px; }
.masuk-kiri p { margin: 10px 0 0; color: #9A9A9A; max-width: 420px; line-height: 1.6; }
.masuk-kanan { flex: 1 1 50%; display: flex; align-items: center; justify-content: center; padding: 32px 20px; }
.masuk-form { width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 16px; }
.masuk-form h1 { margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -.02em; }
.sandi { position: relative; }
.sandi .field { padding-right: 52px; }
.sandi button { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); width: 44px; height: 40px; border: 0; background: none; color: var(--abu); border-radius: 10px; display: flex; align-items: center; justify-content: center; }
.galat { border: 1px dashed var(--teks); border-radius: 12px; padding: 12px 14px; font-weight: 600; font-size: 13px; }
@media (max-width: 800px) {
  .masuk { flex-direction: column; }
  .masuk-kiri { flex: none; padding: 24px 20px; gap: 16px; }
  .masuk-kiri img { width: 220px; }
  .masuk-kiri .teks { display: none; }
  .masuk-kanan { align-items: flex-start; padding-top: 28px; }
}
</style>
</head>
<body>
<div class="masuk">
  <div class="masuk-kiri">
    <div>
      <?php if ($logoPutih): ?>
        <img src="<?= h($logoPutih) ?>" alt="<?= h($set['nama_toko']) ?>">
      <?php elseif ($logo): ?>
        <span class="logo-kartu"><img src="<?= h($logo) ?>" alt="<?= h($set['nama_toko']) ?>" style="width:280px"></span>
      <?php else: ?>
        <div class="brand-nama" style="font-size:22px"><?= h($set['nama_toko']) ?></div>
      <?php endif; ?>
    </div>
    <div class="teks">
      <h2>Kasir &amp; catatan pendapatan toko.</h2>
      <p>Catat penjualan, pantau untung, dan cek stok barang dari laptop atau HP.</p>
    </div>
  </div>

  <main class="masuk-kanan">
    <form class="masuk-form" method="post" autocomplete="on">
      <div>
        <h1>Masuk</h1>
        <div class="muted" style="margin-top:4px">Silakan masuk dengan akun Anda.</div>
      </div>
      <?php if ($pesan): ?><div class="galat" role="alert"><?= h($pesan) ?></div><?php endif; ?>
      <input type="hidden" name="csrf" value="<?= h(token_csrf()) ?>">
      <label class="label">Username
        <input class="field" name="username" value="<?= h($username) ?>" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus>
      </label>
      <label class="label">Password
        <span class="sandi">
          <input class="field" type="password" name="password" id="pw" autocomplete="current-password" required>
          <button type="button" id="lihat" aria-label="Tampilkan password" aria-pressed="false">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
        </span>
      </label>
      <button type="submit" class="btn btn-hitam btn-besar">Masuk</button>
      <div class="muted" style="font-size:12px;line-height:1.6">Lupa password? Minta super admin mengatur ulang dari menu Pengaturan.</div>
    </form>
  </main>
</div>
<script>
document.getElementById('lihat').addEventListener('click', function () {
  const pw = document.getElementById('pw');
  const tampil = pw.type === 'password';
  pw.type = tampil ? 'text' : 'password';
  this.setAttribute('aria-pressed', tampil);
  this.setAttribute('aria-label', tampil ? 'Sembunyikan password' : 'Tampilkan password');
});
</script>
</body>
</html>
