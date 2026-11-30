<?php
declare(strict_types=1);

/*
 * Menyiapkan database Supabase. Jalankan SEKALI dari laptop (bukan dari browser):
 *
 *   php setup.php                         tabel + data contoh + 3 akun (password ke PASSWORD-AWAL.txt)
 *   php setup.php --kosong                tabel + kategori dasar saja (tanpa data contoh) + 3 akun
 *   php setup.php --impor=_migrasi/x.json pindahkan data lama (termasuk akun & logo) dari file cadangan
 *
 * Membutuhkan DATABASE_URL (file .env atau variabel lingkungan). SUPABASE_URL/SUPABASE_SERVICE_KEY opsional.
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/lib/auth.php';
require __DIR__ . '/lib/impor.php';

$opsi = getopt('', ['impor:', 'kosong', 'paksa']);
$tulis = fn(string $s) => fwrite(STDOUT, $s . PHP_EOL);

try {
    $tulis('1/4 Menghubungkan ke database…');
    $versi = db()->query('SELECT version()')->fetchColumn();
    $tulis('    ' . strtok((string) $versi, ','));

    $tulis('2/4 Membuat tabel…');
    install_schema(db());

    $tulis('3/4 Menyiapkan penyimpanan foto…');
    if (storage_aktif()) {
        storage_siapkan_bucket();
        $tulis('    Bucket Supabase Storage "' . storage_bucket() . '" siap.');
    } else {
        $tulis('    Foto & logo disimpan di database (tabel gambar).');
    }

    $tulis('4/4 Mengisi data…');
    $adaData = (int) db()->query('SELECT COUNT(*) FROM pengaturan')->fetchColumn() > 0;
    if (isset($opsi['impor'])) {
        $file = (string) $opsi['impor'];
        if (!is_file($file)) throw new RuntimeException("File $file tidak ditemukan.");
        $data = json_decode((string) file_get_contents($file), true);
        if (!is_array($data)) throw new RuntimeException('Isi file cadangan tidak terbaca.');
        if ($adaData && !isset($opsi['paksa'])) throw new RuntimeException('Database sudah berisi data. Tambahkan --paksa untuk menimpanya.');
        impor_data($data, true);
        foreach ($data['tabel'] as $t => $rows) $tulis('    ' . str_pad($t, 15) . count($rows) . ' baris');
        $tulis('    Gambar diunggah: ' . count($data['file'] ?? []));
    } elseif ($adaData && !isset($opsi['paksa'])) {
        $tulis('    Database sudah berisi data — dilewati.');
    } else {
        $pdo = db();
        $pdo->beginTransaction();
        $pdo->exec('TRUNCATE ' . implode(', ', array_reverse(TABEL_DATA)) . ' RESTART IDENTITY CASCADE');
        if (isset($opsi['kosong'])) {
            seed_dasar($pdo);
            $tulis('    Kategori dasar dibuat (tanpa data contoh).');
        } else {
            require __DIR__ . '/lib/seed.php';
            seed_contoh($pdo);
            $tulis('    Data contoh dibuat (±17 barang, transaksi 2 bulan).');
        }
        $pdo->commit();
    }

    $akunBaru = buat_akun_awal();
    if ($akunBaru) {
        file_put_contents(__DIR__ . '/PASSWORD-AWAL.txt',
            "PASSWORD AWAL — Aplikasi Kasir Toko ATK\r\nDibuat: " . date('d/m/Y H:i') . "\r\n\r\n"
            . implode("\r\n", $akunBaru) . "\r\n\r\nSetelah login, ganti password di Pengaturan > Akun saya.\r\nLalu HAPUS file ini.\r\n");
        $tulis('    Akun baru dibuat. Password awal ditulis ke PASSWORD-AWAL.txt (buka dengan Notepad).');
    } else {
        $n = (int) db()->query('SELECT COUNT(*) FROM pengguna')->fetchColumn();
        $tulis("    Akun login sudah ada ($n akun) — password tidak diubah.");
    }

    $tulis('');
    $tulis('Selesai. Database siap dipakai.');
} catch (Throwable $e) {
    if (db_ada_transaksi()) db()->rollBack();
    fwrite(STDERR, PHP_EOL . 'GAGAL: ' . $e->getMessage() . PHP_EOL);
    exit(1);
}

function db_ada_transaksi(): bool
{
    try {
        return db()->inTransaction();
    } catch (Throwable $e) {
        return false;
    }
}
