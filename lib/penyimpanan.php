<?php
declare(strict_types=1);

/*
 * Penyimpanan foto barang & logo.
 * - Bila SUPABASE_URL dan SUPABASE_SERVICE_KEY diatur: disimpan di Supabase Storage (bucket publik),
 *   yang disimpan di database adalah URL lengkapnya.
 * - Bila tidak: disimpan di folder uploads/ (hanya untuk dipakai di laptop).
 */

require_once __DIR__ . '/db.php';

/** Kesalahan yang pesannya aman ditampilkan ke pengguna. */
class PesanGagal extends RuntimeException {}

function storage_aktif(): bool
{
    return (bool) (env('SUPABASE_URL') && env('SUPABASE_SERVICE_KEY'));
}

function storage_bucket(): string
{
    return preg_replace('/[^a-z0-9_\-]/', '', strtolower(env('SUPABASE_BUCKET', 'alviera-atk'))) ?: 'alviera-atk';
}

function storage_awalan_publik(): string
{
    return rtrim((string) env('SUPABASE_URL'), '/') . '/storage/v1/object/public/' . storage_bucket() . '/';
}

/** Panggil API Storage Supabase. Kembalikan [kode HTTP, isi]. */
function storage_minta(string $metode, string $jalur, ?string $isi = null, string $jenis = 'application/json', array $tambahan = []): array
{
    $ch = curl_init(rtrim((string) env('SUPABASE_URL'), '/') . '/storage/v1/' . ltrim($jalur, '/'));
    $kunci = (string) env('SUPABASE_SERVICE_KEY');
    // Kunci baru (sb_secret_…) cukup lewat header apikey; kunci lama (JWT service_role) juga lewat Authorization.
    $kepala = ['apikey: ' . $kunci, 'Content-Type: ' . $jenis];
    if (!str_starts_with($kunci, 'sb_')) $kepala[] = 'Authorization: Bearer ' . $kunci;
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $metode,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_HTTPHEADER => array_merge($kepala, $tambahan),
    ]);
    if ($isi !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $isi);
    $hasil = curl_exec($ch);
    $kode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $galat = curl_error($ch);
    curl_close($ch);
    if ($hasil === false) throw new RuntimeException('Gagal menghubungi Supabase Storage: ' . $galat);
    return [$kode, (string) $hasil];
}

/** Pastikan bucket publik ada (dipakai oleh setup.php). */
function storage_siapkan_bucket(): void
{
    if (!storage_aktif()) return;
    [$kode] = storage_minta('GET', 'bucket/' . storage_bucket());
    if ($kode === 200) return;
    [$kode, $isi] = storage_minta('POST', 'bucket', json_encode([
        'id' => storage_bucket(), 'name' => storage_bucket(), 'public' => true,
        'file_size_limit' => 3 * 1024 * 1024, 'allowed_mime_types' => ['image/png', 'image/jpeg', 'image/webp'],
    ]));
    if ($kode >= 300 && !str_contains($isi, 'already exists')) throw new RuntimeException("Gagal membuat bucket Storage ($kode): $isi");
}

/** Simpan isi file biner, kembalikan alamat yang disimpan di database. */
function simpan_berkas(string $bin, string $nama, string $mime): string
{
    if (storage_aktif()) {
        [$kode, $isi] = storage_minta('POST', 'object/' . storage_bucket() . '/' . $nama, $bin, $mime, ['x-upsert: true', 'Cache-Control: max-age=31536000']);
        if ($kode >= 300) throw new RuntimeException("Gagal menyimpan gambar ke Supabase ($kode): $isi");
        return storage_awalan_publik() . $nama;
    }
    // Tanpa Supabase Storage: simpan di tabel database "gambar", dibuka lewat gambar.php
    q('INSERT INTO gambar(nama,mime,isi) VALUES(?,?,?) ON CONFLICT (nama) DO UPDATE SET mime=EXCLUDED.mime, isi=EXCLUDED.isi',
        [$nama, $mime, base64_encode($bin)]);
    return 'gambar.php?f=' . rawurlencode($nama);
}

/** Nama file dari alamat gambar.php?f=… (null bila bukan). */
function nama_gambar_db(string $alamat): ?string
{
    return preg_match('#^gambar\.php\?f=([\w.\-%]+)$#', $alamat, $m) ? rawurldecode($m[1]) : null;
}

/** Simpan gambar dari data-URL (dikirim browser). */
function simpan_gambar(string $dataUrl, string $prefix): string
{
    if (!preg_match('#^data:image/(png|jpe?g|webp);base64,(.+)$#', $dataUrl, $m)) throw new PesanGagal('Format gambar tidak didukung (pakai JPG/PNG/WebP).');
    $bin = base64_decode($m[2], true);
    if ($bin === false || strlen($bin) > 3 * 1024 * 1024) throw new PesanGagal('Gambar terlalu besar (maks 3 MB).');
    $ext = $m[1] === 'jpeg' ? 'jpg' : $m[1];
    $nama = preg_replace('/[^a-z_]/', '', $prefix) . '_' . date('YmdHis') . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
    return simpan_berkas($bin, $nama, $ext === 'jpg' ? 'image/jpeg' : "image/$ext");
}

/** Hapus gambar lama (diam-diam bila gagal). */
function hapus_file_upload(?string $alamat): void
{
    if (!$alamat) return;
    try {
        if (($n = nama_gambar_db($alamat)) !== null) {
            q('DELETE FROM gambar WHERE nama=?', [$n]);
        } elseif (storage_aktif() && str_starts_with($alamat, storage_awalan_publik())) {
            storage_minta('DELETE', 'object/' . storage_bucket() . '/' . basename($alamat));
        } elseif (str_starts_with($alamat, 'uploads/')) {
            $f = __DIR__ . '/../uploads/' . basename($alamat);
            if (is_file($f)) @unlink($f);
        }
    } catch (Throwable $e) {
        // gambar lama tidak terhapus bukan masalah besar
    }
}

/** Ambil isi gambar (untuk file cadangan). */
function baca_berkas(string $alamat): ?string
{
    if (($n = nama_gambar_db($alamat)) !== null) {
        $b64 = q('SELECT isi FROM gambar WHERE nama=?', [$n])->fetchColumn();
        return $b64 === false ? null : (string) base64_decode((string) $b64);
    }
    if (preg_match('#^https://#', $alamat)) {
        $ch = curl_init($alamat);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_FOLLOWLOCATION => true]);
        $bin = curl_exec($ch);
        $kode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return $bin !== false && $kode === 200 ? (string) $bin : null;
    }
    $f = __DIR__ . '/../uploads/' . basename($alamat);
    return is_file($f) ? (string) file_get_contents($f) : null;
}

/** Jenis gambar dari nama file. */
function mime_dari_nama(string $nama): string
{
    return match (strtolower(pathinfo($nama, PATHINFO_EXTENSION))) {
        'jpg', 'jpeg' => 'image/jpeg', 'webp' => 'image/webp', default => 'image/png',
    };
}
