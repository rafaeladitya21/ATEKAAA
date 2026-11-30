<?php
declare(strict_types=1);

require_once __DIR__ . '/penyimpanan.php';

const TABEL_DATA = ['pengaturan', 'kategori', 'produk', 'transaksi', 'transaksi_item', 'pengeluaran', 'belanja_stok', 'tutup_buku'];

/** Isi file cadangan: semua tabel data + gambar (base64). */
function ekspor_data(): array
{
    $data = ['aplikasi' => 'atk-rumah', 'versi' => 2, 'dibuat' => date('c'), 'tabel' => [], 'file' => []];
    foreach (TABEL_DATA as $t) $data['tabel'][$t] = db()->query("SELECT * FROM $t ORDER BY 1")->fetchAll();
    $s = pengaturan_semua();
    $alamat = array_filter(array_merge(array_column($data['tabel']['produk'], 'foto'), [$s['logo'], $s['logo_putih'], $s['qris']]));
    foreach (array_unique($alamat) as $a) {
        $bin = baca_berkas($a);
        if ($bin !== null) $data['file'][$a] = base64_encode($bin);
    }
    return $data;
}

/**
 * Ganti semua data dengan isi cadangan. Gambar diunggah ulang ke penyimpanan yang aktif
 * dan alamatnya di data disesuaikan. Bila $denganPengguna = true, tabel pengguna (akun login) ikut diganti.
 */
function impor_data(array $data, bool $denganPengguna = false): void
{
    if (($data['aplikasi'] ?? '') !== 'atk-rumah' || empty($data['tabel'])) throw new PesanGagal('File cadangan tidak dikenali.');

    // 1. Unggah ulang gambar, catat alamat lama → baru
    $peta = [];
    foreach (($data['file'] ?? []) as $lama => $b64) {
        $nama = basename((string) $lama);
        if (!preg_match('/^[\w\-]+\.(jpg|jpeg|png|webp)$/i', $nama)) continue;
        $bin = base64_decode((string) $b64, true);
        if ($bin === false) continue;
        $peta[$lama] = simpan_berkas($bin, $nama, mime_dari_nama($nama));
    }
    $ganti = fn($v) => is_string($v) && isset($peta[$v]) ? $peta[$v] : $v;

    $tabel = TABEL_DATA;
    if ($denganPengguna && !empty($data['tabel']['pengguna'])) $tabel[] = 'pengguna';

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $pdo->exec('TRUNCATE ' . implode(', ', array_reverse($tabel)) . ' RESTART IDENTITY CASCADE');
        foreach ($tabel as $t) {
            $rows = $data['tabel'][$t] ?? [];
            if (!$rows) continue;
            $kolom = q("SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?", [$t])->fetchAll(PDO::FETCH_COLUMN);
            $cols = array_values(array_intersect(array_keys($rows[0]), $kolom));
            $kepala = "INSERT INTO $t(" . implode(',', array_map(fn($c) => "\"$c\"", $cols)) . ') VALUES ';
            $satu = '(' . implode(',', array_fill(0, count($cols), '?')) . ')';
            // 200 baris per perintah agar cepat walau database jauh (lewat internet)
            foreach (array_chunk($rows, 200) as $potong) {
                $nilai = [];
                foreach ($potong as $r) {
                    if ($t === 'produk') $r['foto'] = $ganti($r['foto'] ?? null) ?: null;
                    if ($t === 'pengaturan') $r['value'] = $ganti($r['value'] ?? '');
                    foreach ($cols as $c) $nilai[] = $r[$c] ?? null;
                }
                $pdo->prepare($kepala . implode(',', array_fill(0, count($potong), $satu)))->execute($nilai);
            }
        }
        setel_ulang_id($pdo, array_values(array_diff($tabel, ['pengaturan'])));
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw new PesanGagal('Gagal memulihkan data: ' . $e->getMessage());
    }
}
