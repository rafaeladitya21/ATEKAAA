<?php
declare(strict_types=1);

// Menampilkan foto barang / logo yang disimpan di database.
// Tidak perlu login: logo juga tampil di halaman login & struk. Nama file acak, jadi tidak bisa ditebak.
require __DIR__ . '/lib/data.php';

$nama = (string) ($_GET['f'] ?? '');
if (!preg_match('/^[\w\-]+\.(png|jpe?g|webp)$/i', $nama)) {
    http_response_code(404);
    exit;
}
try {
    $g = q('SELECT mime, isi FROM gambar WHERE nama=?', [$nama])->fetch();
} catch (Throwable $e) {
    http_response_code(503);
    exit;
}
if (!$g) {
    http_response_code(404);
    exit;
}
$bin = base64_decode((string) $g['isi']);
header('Content-Type: ' . (in_array($g['mime'], ['image/png', 'image/jpeg', 'image/webp'], true) ? $g['mime'] : 'application/octet-stream'));
header('Content-Length: ' . strlen($bin));
header('Cache-Control: public, max-age=31536000, immutable');
header('X-Content-Type-Options: nosniff');
echo $bin;
