<?php
declare(strict_types=1);

require __DIR__ . '/lib/auth.php';
require __DIR__ . '/lib/impor.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function out(array $data): never
{
    if (!empty($GLOBALS['log_tunda'])) {
        try { simpan_log_tunda(); } catch (Throwable $e) { error_log('log gagal: ' . $e->getMessage()); }
    }
    echo json_encode(['ok' => true] + $data, JSON_UNESCAPED_UNICODE);
    exit;
}

function gagal(string $pesan, int $code = 400): never
{
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $pesan], JSON_UNESCAPED_UNICODE);
    exit;
}

function body(): array
{
    static $b = null;
    if ($b === null) {
        $raw = file_get_contents('php://input');
        $b = $raw ? (json_decode($raw, true) ?: []) : [];
    }
    return $b;
}

function int_val($v): int
{
    if (is_string($v)) $v = preg_replace('/[^0-9\-]/', '', $v);
    return (int) $v;
}

// Batas stok menipis: sama rata untuk semua barang (stok ≤ 3).
const BATAS_MENIPIS = 3;

function jumlah_menipis(): int
{
    return (int) q('SELECT COUNT(*) FROM produk WHERE aktif=1 AND is_jasa=0 AND stok <= ' . BATAS_MENIPIS)->fetchColumn();
}

function info_dasar(): array
{
    [$a, $b] = rentang_bulan(date('Y-m'));
    $s = pengaturan_semua();
    return [
        'pengaturan' => $s,
        'kategori' => q('SELECT k.id, k.nama, (SELECT COUNT(*) FROM produk p WHERE p.kategori_id=k.id AND p.aktif=1) jumlah FROM kategori k ORDER BY k.id')->fetchAll(),
        'menipis' => jumlah_menipis(),
        'pendapatan_bulan' => ringkas_penjualan($a, $b)['pendapatan'],
        'hari_ini' => date('Y-m-d'),
        'pengguna' => pengguna(),
    ];
}

function wajib_superadmin(): void
{
    if ((pengguna()['peran'] ?? '') !== 'superadmin') gagal('Hanya super admin yang boleh melakukan ini.', 403);
}

// Kode yang wajib diisi setiap kali menghapus data
const KODE_HAPUS = '2026';
function wajib_kode_hapus(): void
{
    $kode = trim((string) (body()['kode'] ?? ''));
    if ($kode === '') gagal('Masukkan kode hapus.');
    if (!hash_equals(KODE_HAPUS, $kode)) gagal('Kode hapus salah.', 403);
}

// ================= LOG AKTIVITAS =================
// Setiap perubahan data dicatat: siapa, kapan, apa. Ditampilkan di Pengaturan > Log aktivitas.
const LABEL_LOG = [
    'simpan_transaksi' => 'Transaksi baru', 'hapus_transaksi' => 'Hapus transaksi',
    'tambah_produk' => 'Tambah barang', 'ubah_produk' => 'Ubah barang', 'hapus_produk' => 'Hapus barang',
    'belanja_stok' => 'Belanja stok', 'stok_opname' => 'Stok opname',
    'simpan_pengeluaran' => 'Pengeluaran', 'hapus_pengeluaran' => 'Hapus pengeluaran', 'tutup_buku' => 'Tutup buku',
    'simpan_pengaturan' => 'Ubah pengaturan', 'kategori_simpan' => 'Kategori', 'kategori_hapus' => 'Hapus kategori',
    'ganti_password' => 'Ganti password', 'pengguna_atur_password' => 'Atur password',
    'restore' => 'Pulihkan cadangan', 'reset_data' => 'Reset data', 'masuk' => 'Masuk', 'keluar' => 'Keluar',
];

$GLOBALS['log_tunda'] = [];
/** Siapkan catatan log; benar-benar disimpan saat aksi berhasil (di out()). */
function catat(string $jenis, string $detail = ''): void
{
    $GLOBALS['log_tunda'][] = [$jenis, $detail];
}

function simpan_log_tunda(): void
{
    foreach ($GLOBALS['log_tunda'] as [$jenis, $detail]) tulis_log($jenis, $detail);
    $GLOBALS['log_tunda'] = [];
}

function rp_log(int|float $n): string
{
    return 'Rp' . number_format((float) $n, abs($n - round($n)) > 0.0001 ? 2 : 0, ',', '.');
}

/** Ringkas perubahan kolom: "Harga jual Rp4.000 → Rp5.000; Stok 5 → 6" */
function beda_log(array $lama, array $baru, array $label): string
{
    $out = [];
    foreach ($label as $k => [$nama, $jenis]) {
        if (!array_key_exists($k, $baru)) continue;
        $a = $lama[$k] ?? null;
        $b = $baru[$k];
        if ($jenis === 'rp' || $jenis === 'angka') { if ((float) $a === (float) $b) continue; }
        elseif ((string) $a === (string) $b) continue;
        $f = fn($v) => $v === null || $v === '' ? '—' : ($jenis === 'rp' ? rp_log((float) $v) : (string) $v);
        $out[] = "$nama {$f($a)} → {$f($b)}";
    }
    return implode('; ', $out);
}

$aksi = $_GET['aksi'] ?? '';

try {
    $saya = pengguna();
} catch (Throwable $e) {
    gagal('Database belum bisa dihubungi. Periksa DATABASE_URL lalu jalankan setup.php. (' . $e->getMessage() . ')', 500);
}

// Semua aksi wajib login
if (!$saya) gagal('Sesi berakhir. Silakan masuk lagi.', 401);
// Perubahan data hanya dari aplikasi ini sendiri (header khusus memblokir permintaan dari situs lain)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_SERVER['HTTP_X_ATK'] ?? '') !== '1') gagal('Permintaan ditolak.', 403);
// Aksi khusus super admin
if (in_array($aksi, ['restore', 'reset_data', 'pengguna_daftar', 'pengguna_atur_password'], true)) wajib_superadmin();
// Semua aksi hapus wajib memasukkan kode hapus
if (in_array($aksi, ['hapus_transaksi', 'hapus_produk', 'hapus_pengeluaran', 'kategori_hapus', 'reset_data'], true)) wajib_kode_hapus();

try {
    pastikan_skema();
    switch ($aksi) {

        case 'init':
            out(info_dasar());

        // ================= AKUN =================
        case 'ganti_password': {
            $in = body();
            $u = pengguna();
            $hash = q('SELECT password_hash FROM pengguna WHERE id=?', [$u['id']])->fetchColumn();
            if (!password_verify((string) ($in['lama'] ?? ''), (string) $hash)) gagal('Password lama salah.');
            $baru = (string) ($in['baru'] ?? '');
            if (mb_strlen($baru) < 6) gagal('Password baru minimal 6 karakter.');
            q('UPDATE pengguna SET password_hash=? WHERE id=?', [password_hash($baru, PASSWORD_DEFAULT), $u['id']]);
            catat('ganti_password', 'Mengganti password sendiri');
            out([]);
        }

        case 'pengguna_daftar':
            out(['pengguna' => q('SELECT id, username, nama, peran FROM pengguna ORDER BY peran DESC, id')->fetchAll()]);

        case 'pengguna_atur_password': {
            $in = body();
            $baru = (string) ($in['baru'] ?? '');
            if (mb_strlen($baru) < 6) gagal('Password baru minimal 6 karakter.');
            $st = q('UPDATE pengguna SET password_hash=? WHERE id=?', [password_hash($baru, PASSWORD_DEFAULT), int_val($in['id'] ?? 0)]);
            if (!$st->rowCount()) gagal('Akun tidak ditemukan.');
            $akun = q('SELECT nama, username FROM pengguna WHERE id=?', [int_val($in['id'] ?? 0)])->fetch();
            catat('pengguna_atur_password', "Password akun {$akun['nama']} (@{$akun['username']}) diatur ulang");
            out([]);
        }

        // ================= BERANDA =================
        case 'beranda': {
            $today = date('Y-m-d');
            [$a, $b] = rentang_hari($today);
            [$ka, $kb] = rentang_hari(date('Y-m-d', strtotime('-1 day')));
            $hi = ringkas_penjualan($a, $b);
            $kemarin = ringkas_penjualan($ka, $kb);
            [$ba, $bb] = rentang_bulan(date('Y-m'));
            $bulan = ringkas_penjualan($ba, $bb);

            $top = q("SELECT ti.nama, COALESCE(p.satuan,'pcs') satuan, COALESCE(p.is_jasa,0) is_jasa, SUM(ti.qty*ti.isi) qty, SUM(ti.qty*ti.harga_jual) pendapatan
                FROM transaksi_item ti JOIN transaksi t ON t.id=ti.transaksi_id LEFT JOIN produk p ON p.id=ti.produk_id
                WHERE t.waktu >= ? AND t.waktu < ? GROUP BY COALESCE('p' || ti.produk_id, ti.nama), ti.nama, p.satuan, p.is_jasa
                ORDER BY pendapatan DESC LIMIT 5", [$a, $b])->fetchAll();

            $terakhir = q("SELECT t.id, t.no_nota, t.waktu, t.total, t.metode_bayar,
                string_agg(ti.nama || ' ×' || ti.qty || CASE WHEN ti.isi > 1 THEN ' ' || COALESCE(ti.satuan, '') ELSE '' END, ', ' ORDER BY ti.id) barang
                FROM transaksi t JOIN transaksi_item ti ON ti.transaksi_id=t.id
                GROUP BY t.id ORDER BY t.waktu DESC, t.id DESC LIMIT 8")->fetchAll();

            $menipis = q('SELECT id, nama, satuan, stok, stok_min FROM produk WHERE aktif=1 AND is_jasa=0 AND stok <= ' . BATAS_MENIPIS . ' ORDER BY stok ASC, nama LIMIT 100')->fetchAll();

            out([
                'hari_ini' => $hi,
                'kemarin' => $kemarin,
                'bulan' => $bulan,
                'hari_ke' => (int) date('j'),
                'top' => $top,
                'terakhir' => $terakhir,
                'menipis' => $menipis,
                'tutup_hari_ini' => (q('SELECT 1 FROM tutup_buku WHERE tanggal=?', [$today])->fetchColumn() ? true : false),
                'grafik' => grafik($_GET['mode'] ?? 'minggu'),
            ]);
        }

        case 'grafik':
            out(['grafik' => grafik($_GET['mode'] ?? 'minggu')]);

        // ================= RIWAYAT TRANSAKSI =================
        case 'riwayat': {
            $rentang = $_GET['rentang'] ?? 'semua';
            $besok = date('Y-m-d', strtotime('+1 day'));
            [$dari, $sampai] = match ($rentang) {
                'hari' => [date('Y-m-d'), $besok],
                'kemarin' => [date('Y-m-d', strtotime('-1 day')), date('Y-m-d')],
                '7' => [date('Y-m-d', strtotime('-6 day')), $besok],
                default => ['1970-01-01', $besok],
            };
            $trx = q('SELECT id, no_nota, waktu, total, diskon, metode_bayar FROM transaksi WHERE waktu >= ? AND waktu < ? ORDER BY waktu DESC, id DESC LIMIT 300', [$dari, $sampai])->fetchAll();
            $item = [];
            if ($trx) {
                $ids = array_column($trx, 'id');
                $tanda = implode(',', array_fill(0, count($ids), '?'));
                foreach (q("SELECT transaksi_id, produk_id, nama, qty, isi, satuan, harga_jual FROM transaksi_item WHERE transaksi_id IN ($tanda) ORDER BY id", $ids)->fetchAll() as $it) {
                    $item[$it['transaksi_id']][] = $it;
                }
            }
            foreach ($trx as &$t) $t['item'] = $item[$t['id']] ?? [];
            unset($t);
            out(['transaksi' => $trx]);
        }

        // ================= KASIR =================
        case 'kasir': {
            $produk = daftar_produk();
            $sering = q('SELECT ti.produk_id FROM transaksi_item ti JOIN transaksi t ON t.id=ti.transaksi_id
                WHERE ti.produk_id IS NOT NULL AND t.waktu >= ? GROUP BY ti.produk_id ORDER BY COUNT(*) DESC LIMIT 8',
                [date('Y-m-d', strtotime('-30 day'))])->fetchAll(PDO::FETCH_COLUMN);
            [$a, $b] = rentang_hari(date('Y-m-d'));
            $n = (int) q('SELECT COUNT(*) FROM transaksi WHERE waktu >= ? AND waktu < ?', [$a, $b])->fetchColumn();
            out(['produk' => $produk, 'sering' => array_map('intval', $sering), 'nota_berikut' => $n + 1]);
        }

        case 'simpan_transaksi': {
            $in = body();
            $items = $in['items'] ?? [];
            if (!$items) gagal('Nota masih kosong.');
            $metode = ($in['metode_bayar'] ?? 'tunai') === 'qris' ? 'qris' : 'tunai';
            $diskon = max(0, int_val($in['diskon'] ?? 0));

            $pdo = db();
            $pdo->beginTransaction();
            $baris = [];
            $subtotal = 0;
            $modal = 0;
            $ambil = $pdo->prepare('SELECT * FROM produk WHERE id=? AND aktif=1 FOR UPDATE');
            $pakai = []; // total satuan terkecil yang diambil per barang (pcs + pak digabung)
            foreach ($items as $it) {
                $qty = int_val($it['qty'] ?? 0);
                if ($qty <= 0) continue;
                if (!empty($it['produk_id'])) {
                    $ambil->execute([int_val($it['produk_id'])]);
                    $p = $ambil->fetch();
                    if (!$p) { $pdo->rollBack(); gagal('Ada barang yang sudah tidak tersedia. Muat ulang halaman kasir.'); }
                    $besar = !empty($it['besar']);
                    if ($besar) {
                        $isi = (int) $p['isi_besar'];
                        if ($isi < 2 || !$p['satuan_besar'] || (int) $p['harga_jual_besar'] <= 0) { $pdo->rollBack(); gagal("{$p['nama']} tidak dijual per kemasan. Muat ulang halaman kasir."); }
                        $jual = (int) $p['harga_jual_besar'];
                        $satuan = $p['satuan_besar'];
                    } else {
                        $isi = 1;
                        $jual = (int) $p['harga_jual'];
                        $satuan = $p['satuan'];
                    }
                    if ($jual <= 0) { $pdo->rollBack(); gagal("Harga jual {$p['nama']} belum diisi. Isi dulu di menu Produk & stok."); }
                    $pid = (int) $p['id'];
                    $pakai[$pid] =($pakai[$pid] ?? 0) + $qty * $isi;
                    if (!$p['is_jasa'] && $p['stok'] < $pakai[$pid]) { $pdo->rollBack(); gagal("Stok {$p['nama']} tinggal {$p['stok']} {$p['satuan']}."); }
                    $baris[] = ['pid' => $pid, 'nama' => $p['nama'], 'qty' => $qty, 'isi' => $isi, 'satuan' => $satuan,
                        'jual' => $jual, 'beli' => (float) $p['harga_beli'] * $isi, 'jasa' => (int) $p['is_jasa']];
                } else {
                    $nama = trim((string) ($it['nama'] ?? ''));
                    $jual = int_val($it['harga_jual'] ?? 0);
                    if ($nama === '' || $jual <= 0) { $pdo->rollBack(); gagal('Barang manual harus punya nama dan harga.'); }
                    $baris[] = ['pid' => null, 'nama' => mb_substr($nama, 0, 120), 'qty' => $qty, 'isi' => 1, 'satuan' => null, 'jual' => $jual, 'beli' => max(0, int_val($it['harga_beli'] ?? 0)), 'jasa' => 1];
                }
            }
            if (!$baris) { $pdo->rollBack(); gagal('Nota masih kosong.'); }
            foreach ($baris as $r) {
                $subtotal += $r['qty'] * $r['jual'];
                $modal += $r['qty'] * $r['beli'];
            }
            $modal = (int) round($modal); // modal per nota dibulatkan ke rupiah
            $diskon = min($diskon, $subtotal);
            $total = $subtotal - $diskon;
            $uang = $metode === 'tunai' ? int_val($in['uang_diterima'] ?? 0) : $total;
            if ($uang < $total) { $pdo->rollBack(); gagal('Uang diterima kurang dari total.'); }

            $now = new DateTimeImmutable();
            [$a, $b] = rentang_hari($now->format('Y-m-d'));
            // kunci agar nomor nota tidak dobel bila dua HP menyimpan bersamaan
            $pdo->query('SELECT pg_advisory_xact_lock(7001)');
            $n = (int) q('SELECT COUNT(*) FROM transaksi WHERE waktu >= ? AND waktu < ?', [$a, $b])->fetchColumn();
            $nota = $now->format('ymd') . '-' . str_pad((string) ($n + 1), 3, '0', STR_PAD_LEFT);

            $tid = sisip('INSERT INTO transaksi(no_nota,waktu,subtotal,diskon,total,total_modal,metode_bayar,uang_diterima,kembalian) VALUES(?,?,?,?,?,?,?,?,?)',
                [$nota, $now->format('Y-m-d H:i:s'), $subtotal, $diskon, $total, $modal, $metode, $uang, $uang - $total]);
            $insI = $pdo->prepare('INSERT INTO transaksi_item(transaksi_id,produk_id,nama,qty,harga_jual,harga_beli,isi,satuan) VALUES(?,?,?,?,?,?,?,?)');
            $kurangi = $pdo->prepare('UPDATE produk SET stok = stok - ? WHERE id=?');
            foreach ($baris as $r) {
                $insI->execute([$tid, $r['pid'], $r['nama'], $r['qty'], $r['jual'], $r['beli'], $r['isi'], $r['satuan']]);
                if ($r['pid'] && !$r['jasa']) $kurangi->execute([$r['qty'] * $r['isi'], $r['pid']]);
            }
            $pdo->commit();
            catat('simpan_transaksi', "Nota $nota · " . rp_log($total) . ' · ' . strtoupper($metode) . ($diskon ? ' · diskon ' . rp_log($diskon) : '') . ' — '
                . implode(', ', array_map(fn($r) => "{$r['nama']} ×{$r['qty']}" . ($r['pid'] ? '' : ' (manual)'), $baris)));
            out(['id' => $tid, 'no_nota' => $nota, 'total' => $total, 'kembalian' => $uang - $total, 'menipis' => jumlah_menipis()]);
        }

        case 'hapus_transaksi': {
            $id = int_val(body()['id'] ?? 0);
            $pdo = db();
            $pdo->beginTransaction();
            $trx = q('SELECT id, no_nota, total, waktu FROM transaksi WHERE id=? FOR UPDATE', [$id])->fetch();
            if (!$trx) { $pdo->rollBack(); gagal('Transaksi tidak ditemukan.'); }
            $alasan = trim((string) (body()['alasan'] ?? ''));
            $isiTrx = q("SELECT string_agg(nama || ' ×' || qty, ', ' ORDER BY id) FROM transaksi_item WHERE transaksi_id=?", [$id])->fetchColumn();
            catat('hapus_transaksi', "Nota {$trx['no_nota']} (" . date('d/m H:i', strtotime($trx['waktu'])) . ') · ' . rp_log((int) $trx['total']) . " — $isiTrx. Stok barang dikembalikan." . ($alasan !== '' ? ' Alasan: ' . mb_substr($alasan, 0, 80) . '.' : ''));
            // Kembalikan stok barang (bukan jasa) yang terjual di transaksi ini
            q('UPDATE produk p SET stok = p.stok + x.qty
                FROM (SELECT produk_id, SUM(qty*isi) qty FROM transaksi_item WHERE transaksi_id=? AND produk_id IS NOT NULL GROUP BY produk_id) x
                WHERE p.id = x.produk_id AND p.is_jasa = 0', [$id]);
            q('DELETE FROM transaksi WHERE id=?', [$id]); // item ikut terhapus (ON DELETE CASCADE)
            $pdo->commit();
            out(['menipis' => jumlah_menipis()]);
        }

        // ================= PRODUK =================
        case 'produk': {
            $produk = daftar_produk(true);
            $fisik = array_filter($produk, fn($p) => !$p['is_jasa']);
            $nilai = (int) round(array_sum(array_map(fn($p) => max(0, $p['stok']) * $p['harga_beli'], $fisik)));
            $persen = array_map(fn($p) => $p['harga_beli'] > 0 ? ($p['harga_jual'] - $p['harga_beli']) / $p['harga_beli'] * 100 : 0, $produk);
            out([
                'produk' => $produk,
                'ringkasan' => [
                    'jenis' => count($produk),
                    'nilai_stok' => $nilai,
                    'untung_rata' => $persen ? round(array_sum($persen) / count($persen)) : 0,
                    'perlu_belanja' => count(array_filter($fisik, fn($p) => $p['stok'] <= BATAS_MENIPIS)),
                ],
                'bulan' => NAMA_BULAN[(int) date('n')],
            ]);
        }

        case 'simpan_produk': {
            $in = body();
            $id = int_val($in['id'] ?? 0);
            $nama = trim((string) ($in['nama'] ?? ''));
            if ($nama === '') gagal('Nama barang wajib diisi.');
            $jasa = !empty($in['is_jasa']) ? 1 : 0;
            $data = [
                'nama' => mb_substr($nama, 0, 120),
                'kategori_id' => int_val($in['kategori_id'] ?? 0) ?: null,
                'satuan' => mb_substr(trim((string) ($in['satuan'] ?? 'pcs')) ?: 'pcs', 0, 20),
                'harga_beli' => max(0, round(num_val($in['harga_beli'] ?? 0), 6)),
                'harga_jual' => max(0, int_val($in['harga_jual'] ?? 0)),
                'stok_min' => $jasa ? 0 : max(0, int_val($in['stok_min'] ?? 0)),
                'is_jasa' => $jasa,
                'barcode' => trim((string) ($in['barcode'] ?? '')) ?: null,
            ];
            if ($data['harga_jual'] <= 0) gagal('Harga jual wajib diisi.');
            // Kemasan besar opsional: mis. 1 pak = 8 pcs (stok & harga tetap dihitung per satuan terkecil)
            $sb = mb_substr(trim((string) ($in['satuan_besar'] ?? '')), 0, 20);
            $isiB = int_val($in['isi_besar'] ?? 0);
            if ($sb !== '' && !$jasa) {
                if ($isiB < 2) gagal("Isi 1 $sb harus minimal 2 {$data['satuan']}.");
                if (mb_strtolower($sb) === mb_strtolower($data['satuan'])) gagal('Satuan kemasan harus berbeda dari satuan kecil.');
                $data['satuan_besar'] = $sb;
                $data['isi_besar'] = $isiB;
                // 0 = kemasan hanya untuk beli/stok, dijual eceran per satuan kecil
                $data['harga_jual_besar'] = max(0, int_val($in['harga_jual_besar'] ?? 0));
            } else {
                $data['satuan_besar'] = null;
                $data['isi_besar'] = 0;
                $data['harga_jual_besar'] = 0;
            }
            if ($data['barcode']) {
                $dup = q('SELECT nama FROM produk WHERE barcode=? AND aktif=1 AND id<>?', [$data['barcode'], $id])->fetchColumn();
                if ($dup) gagal("Barcode ini sudah dipakai oleh \"$dup\".");
            }
            $lama = $id ? q('SELECT * FROM produk WHERE id=?', [$id])->fetch() : null;
            if ($id && !$lama) gagal('Barang tidak ditemukan.', 404);

            $foto = $lama['foto'] ?? null;
            if (isset($in['foto'])) {
                if ($in['foto'] === '' || $in['foto'] === null) {
                    hapus_file_upload($foto);
                    $foto = null;
                } elseif (str_starts_with((string) $in['foto'], 'data:')) {
                    hapus_file_upload($foto);
                    $foto = simpan_gambar((string) $in['foto'], 'produk');
                }
            }
            $data['foto'] = $foto;

            if ($id) {
                $data['stok'] = $jasa ? 0 : int_val($in['stok'] ?? $lama['stok']);
                $set = implode(',', array_map(fn($k) => "$k=?", array_keys($data)));
                q("UPDATE produk SET $set WHERE id=?", [...array_values($data), $id]);
                $beda = beda_log($lama, $data, ['nama' => ['Nama', 'teks'], 'satuan' => ['Satuan', 'teks'], 'harga_beli' => ['Harga beli', 'rp'], 'harga_jual' => ['Harga jual', 'rp'], 'stok' => ['Stok', 'angka'], 'stok_min' => ['Stok minimum', 'angka'], 'barcode' => ['Barcode', 'teks'], 'satuan_besar' => ['Kemasan', 'teks'], 'isi_besar' => ['Isi kemasan', 'angka'], 'harga_jual_besar' => ['Harga jual kemasan', 'rp']]);
                if ((int) $lama['kategori_id'] !== (int) $data['kategori_id']) $beda .= ($beda ? '; ' : '') . 'Kategori diganti';
                if ($foto !== $lama['foto']) $beda .= ($beda ? '; ' : '') . 'Foto diganti';
                if ($beda !== '') catat('ubah_produk', "{$lama['nama']}: $beda");
            } else {
                $data['stok'] = $jasa ? 0 : max(0, int_val($in['stok'] ?? 0));
                $cols = implode(',', array_keys($data));
                $ph = implode(',', array_fill(0, count($data), '?'));
                $id = sisip("INSERT INTO produk($cols) VALUES($ph)", array_values($data));
                catat('tambah_produk', "{$data['nama']} · stok {$data['stok']} {$data['satuan']} · beli " . rp_log($data['harga_beli']) . ' · jual ' . rp_log($data['harga_jual']));
            }
            out(['id' => $id, 'menipis' => jumlah_menipis()]);
        }

        case 'hapus_produk': {
            $id = int_val(body()['id'] ?? 0);
            $hp = q('SELECT nama, stok, satuan FROM produk WHERE id=?', [$id])->fetch();
            if ($hp) catat('hapus_produk', "{$hp['nama']} (sisa stok {$hp['stok']} {$hp['satuan']})");
            // Disembunyikan (bukan dihapus permanen) agar riwayat transaksi & laporan tetap utuh.
            q('UPDATE produk SET aktif=0, barcode=NULL WHERE id=?', [$id]);
            out(['menipis' => jumlah_menipis()]);
        }

        case 'belanja_stok': {
            $in = body();
            $pid = int_val($in['produk_id'] ?? 0);
            $qty = int_val($in['qty'] ?? 0);
            $harga = max(0, num_val($in['harga_beli'] ?? 0));
            $p = q('SELECT * FROM produk WHERE id=? AND aktif=1', [$pid])->fetch();
            if (!$p) gagal('Pilih barang dulu.');
            if ($p['is_jasa']) gagal('Barang jasa tidak punya stok.');
            if ($qty <= 0) gagal('Jumlah belanja harus lebih dari 0.');
            // Beli per kemasan (mis. 3 pak @ Rp 24.000, isi 8) → simpan sebagai 24 pcs @ Rp 3.000
            if (!empty($in['per_besar'])) {
                $isi = (int) $p['isi_besar'];
                if ($isi < 2) gagal('Barang ini tidak punya satuan kemasan.');
                $qty *= $isi;
                if ($harga > 0) $harga = $harga / $isi; // tanpa pembulatan: 11.000 ÷ 12 = 916,666667
            }
            $harga = $harga > 0 ? round($harga, 6) : (float) $p['harga_beli'];
            $pdo = db();
            $pdo->beginTransaction();
            q('INSERT INTO belanja_stok(tanggal,produk_id,qty,harga_beli) VALUES(?,?,?,?)', [date('Y-m-d'), $pid, $qty, $harga]);
            q('UPDATE produk SET stok = stok + ?, harga_beli = ? WHERE id=?', [$qty, $harga, $pid]);
            if (!empty($in['harga_jual'])) q('UPDATE produk SET harga_jual=? WHERE id=?', [max(1, int_val($in['harga_jual'])), $pid]);
            $pdo->commit();
            $ket = "{$p['nama']} +$qty {$p['satuan']} @ " . rp_log($harga) . " · stok {$p['stok']} → " . ((int) $p['stok'] + $qty);
            if (abs((float) $p['harga_beli'] - $harga) > 0.0001) $ket .= ' · harga beli ' . rp_log((float) $p['harga_beli']) . ' → ' . rp_log($harga);
            if (!empty($in['harga_jual']) && max(1, int_val($in['harga_jual'])) !== (int) $p['harga_jual']) $ket .= ' · harga jual ' . rp_log((int) $p['harga_jual']) . ' → ' . rp_log(max(1, int_val($in['harga_jual'])));
            catat('belanja_stok', $ket);
            out(['menipis' => jumlah_menipis()]);
        }

        // Isi harga jual cepat dari kasir (barang yang harganya belum diisi)
        case 'atur_harga_jual': {
            $in = body();
            $id = int_val($in['id'] ?? 0);
            $harga = int_val($in['harga_jual'] ?? 0);
            if ($harga <= 0) gagal('Isi harga jualnya dulu.');
            $p = q('SELECT nama, harga_jual FROM produk WHERE id=? AND aktif=1', [$id])->fetch();
            if (!$p) gagal('Barang tidak ditemukan.', 404);
            q('UPDATE produk SET harga_jual=? WHERE id=?', [$harga, $id]);
            catat('ubah_produk', "{$p['nama']}: Harga jual " . rp_log((int) $p['harga_jual']) . ' → ' . rp_log($harga) . ' (diisi dari kasir)');
            out(['harga_jual' => $harga]);
        }

        // Stok opname: simpan hasil hitung fisik untuk banyak barang sekaligus.
        // items: [{id, stok}] — barang jasa diabaikan. kosongkan=true → semua stok barang jadi 0.
        case 'stok_opname': {
            $in = body();
            $pdo = db();
            $stokLama = $pdo->query('SELECT id, nama, stok, satuan FROM produk WHERE aktif=1 AND is_jasa=0')->fetchAll(PDO::FETCH_UNIQUE);
            $pdo->beginTransaction();
            if (!empty($in['kosongkan'])) {
                $pdo->exec('UPDATE produk SET stok = 0 WHERE aktif=1 AND is_jasa=0');
            }
            $st = $pdo->prepare('UPDATE produk SET stok = ? WHERE id = ? AND aktif=1 AND is_jasa=0');
            $n = 0;
            foreach (($in['items'] ?? []) as $it) {
                $stok = max(0, int_val($it['stok'] ?? 0));
                $st->execute([$stok, int_val($it['id'] ?? 0)]);
                $n += $st->rowCount() > 0 ? 1 : 0;
            }
            $pdo->commit();
            $stokBaru = $pdo->query('SELECT id, stok FROM produk WHERE aktif=1 AND is_jasa=0')->fetchAll(PDO::FETCH_KEY_PAIR);
            $ubah = [];
            foreach ($stokLama as $pid => $r) if (isset($stokBaru[$pid]) && (int) $stokBaru[$pid] !== (int) $r['stok']) $ubah[] = "{$r['nama']} {$r['stok']} → {$stokBaru[$pid]}";
            catat('stok_opname', (!empty($in['kosongkan']) ? 'Semua stok dikosongkan dulu. ' : '') . ($ubah ? count($ubah) . ' barang berubah: ' . implode('; ', $ubah) : 'Tidak ada stok yang berubah'));
            out(['diubah' => $n, 'menipis' => jumlah_menipis()]);
        }

        // ================= KEUANGAN =================
        case 'keuangan':
            out(keuangan(preg_match('/^\d{4}-\d{2}$/', $_GET['bulan'] ?? '') ? $_GET['bulan'] : date('Y-m')));

        case 'performa': {
            $ym = preg_match('/^\d{4}-\d{2}$/', $_GET['bulan'] ?? '') ? $_GET['bulan'] : date('Y-m');
            $mode = in_array($_GET['mode'] ?? '', ['hari', 'minggu', 'bulan'], true) ? $_GET['mode'] : 'bulan';
            out(['grafik' => grafik_performa($ym, $mode)]);
        }

        case 'simpan_pengeluaran': {
            $in = body();
            $jumlah = int_val($in['jumlah'] ?? 0);
            $kat = trim((string) ($in['kategori'] ?? ''));
            if ($jumlah <= 0) gagal('Isi jumlah pengeluaran.');
            if ($kat === '') gagal('Pilih kategori pengeluaran.');
            $tgl = preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['tanggal'] ?? '') ? $in['tanggal'] : date('Y-m-d');
            q('INSERT INTO pengeluaran(tanggal,kategori,jumlah,catatan) VALUES(?,?,?,?)', [$tgl, mb_substr($kat, 0, 60), $jumlah, mb_substr(trim((string) ($in['catatan'] ?? '')), 0, 255) ?: null]);
            catat('simpan_pengeluaran', "$kat · " . rp_log($jumlah) . ' · tanggal ' . date('d/m/Y', strtotime($tgl)) . (trim((string) ($in['catatan'] ?? '')) !== '' ? ' · ' . trim((string) $in['catatan']) : ''));
            out([]);
        }

        case 'hapus_pengeluaran':
            $pg = q('SELECT * FROM pengeluaran WHERE id=?', [int_val(body()['id'] ?? 0)])->fetch();
            if ($pg) catat('hapus_pengeluaran', "{$pg['kategori']} · " . rp_log((int) $pg['jumlah']) . ' · tanggal ' . date('d/m/Y', strtotime($pg['tanggal'])) . ($pg['catatan'] ? " · {$pg['catatan']}" : ''));
            q('DELETE FROM pengeluaran WHERE id=?', [int_val(body()['id'] ?? 0)]);
            out([]);

        case 'tutup_buku': {
            $in = body();
            $tgl = preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['tanggal'] ?? '') ? $in['tanggal'] : date('Y-m-d');
            if ($tgl > date('Y-m-d')) gagal('Tidak bisa menutup buku untuk hari yang belum terjadi.');
            [$a, $b] = rentang_hari($tgl);
            $sistem = ringkas_penjualan($a, $b)['tunai'];
            $fisik = int_val($in['kas_fisik'] ?? 0);
            q('INSERT INTO tutup_buku(tanggal,kas_sistem,kas_fisik,selisih) VALUES(?,?,?,?)
               ON CONFLICT (tanggal) DO UPDATE SET kas_sistem=EXCLUDED.kas_sistem, kas_fisik=EXCLUDED.kas_fisik, selisih=EXCLUDED.selisih',
                [$tgl, $sistem, $fisik, $fisik - $sistem]);
            catat('tutup_buku', 'Tanggal ' . date('d/m/Y', strtotime($tgl)) . ' · kas sistem ' . rp_log($sistem) . ' · kas fisik ' . rp_log($fisik) . ' · selisih ' . rp_log($fisik - $sistem));
            out(['kas_sistem' => $sistem, 'selisih' => $fisik - $sistem]);
        }

        case 'kas_hari': {
            $tgl = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['tanggal'] ?? '') ? $_GET['tanggal'] : date('Y-m-d');
            [$a, $b] = rentang_hari($tgl);
            $r = ringkas_penjualan($a, $b);
            $tb = q('SELECT * FROM tutup_buku WHERE tanggal=?', [$tgl])->fetch() ?: null;
            out(['tanggal' => $tgl, 'tunai' => $r['tunai'], 'qris' => $r['pendapatan'] - $r['tunai'], 'tutup' => $tb]);
        }

        // ================= PENGATURAN =================
        case 'simpan_pengaturan': {
            $in = body();
            $setLama = pengaturan_semua();
            $boleh = ['nama_toko', 'nama_pemilik', 'target_bulanan', 'ukuran_struk', 'alamat_toko', 'catatan_struk'];
            $st = db()->prepare('INSERT INTO pengaturan("key","value") VALUES(?,?) ON CONFLICT ("key") DO UPDATE SET "value"=EXCLUDED."value"');
            foreach ($boleh as $k) {
                if (!array_key_exists($k, $in)) continue;
                $v = trim((string) $in[$k]);
                if ($k === 'target_bulanan') $v = (string) max(0, int_val($v));
                if ($k === 'ukuran_struk') $v = $v === '80' ? '80' : '58';
                $st->execute([$k, mb_substr($v, 0, 255)]);
            }
            // logo = versi gelap (struk, latar terang); logo_putih = versi putih (menu samping yang hitam)
            // qris = gambar QRIS toko, ditampilkan di kasir saat bayar QRIS
            foreach (['logo', 'logo_putih', 'qris'] as $kunci) {
                if (!array_key_exists($kunci, $in)) continue;
                $lama = pengaturan_semua()[$kunci];
                if ($in[$kunci] === '' || $in[$kunci] === null) {
                    hapus_file_upload($lama);
                    $st->execute([$kunci, '']);
                } elseif (str_starts_with((string) $in[$kunci], 'data:')) {
                    hapus_file_upload($lama);
                    $st->execute([$kunci, simpan_gambar((string) $in[$kunci], $kunci)]);
                }
            }
            $setBaru = pengaturan_semua();
            $beda = beda_log($setLama, array_intersect_key($setBaru, array_flip($boleh)), ['nama_toko' => ['Nama toko', 'teks'], 'nama_pemilik' => ['Nama pemilik', 'teks'], 'target_bulanan' => ['Target bulanan', 'rp'], 'ukuran_struk' => ['Ukuran struk', 'teks'], 'alamat_toko' => ['Alamat', 'teks'], 'catatan_struk' => ['Catatan struk', 'teks']]);
            foreach (['logo' => 'Logo', 'logo_putih' => 'Logo versi putih', 'qris' => 'QRIS'] as $k => $nm) {
                if (($setLama[$k] ?? '') !== ($setBaru[$k] ?? '')) $beda .= ($beda ? '; ' : '') . ($setBaru[$k] ? "$nm diganti" : "$nm dihapus");
            }
            if ($beda !== '') catat('simpan_pengaturan', $beda);
            out(info_dasar());
        }

        case 'kategori_simpan': {
            $in = body();
            $nama = mb_substr(trim((string) ($in['nama'] ?? '')), 0, 80);
            if ($nama === '') gagal('Nama kategori wajib diisi.');
            $id = int_val($in['id'] ?? 0);
            $katLama = $id ? q('SELECT nama FROM kategori WHERE id=?', [$id])->fetchColumn() : null;
            if ($id) q('UPDATE kategori SET nama=? WHERE id=?', [$nama, $id]);
            else q('INSERT INTO kategori(nama) VALUES(?)', [$nama]);
            catat('kategori_simpan', $id ? "Ganti nama: $katLama → $nama" : "Tambah kategori $nama");
            out(info_dasar());
        }

        case 'kategori_hapus': {
            $id = int_val(body()['id'] ?? 0);
            $n = (int) q('SELECT COUNT(*) FROM produk WHERE kategori_id=? AND aktif=1', [$id])->fetchColumn();
            if ($n) gagal("Kategori ini masih dipakai $n barang. Pindahkan barangnya dulu.");
            $katNama = q('SELECT nama FROM kategori WHERE id=?', [$id])->fetchColumn();
            if ($katNama !== false) catat('kategori_hapus', (string) $katNama);
            q('DELETE FROM kategori WHERE id=?', [$id]);
            out(info_dasar());
        }

        case 'backup': {
            $data = ekspor_data();
            header('Content-Type: application/json; charset=utf-8');
            header('Content-Disposition: attachment; filename="backup-toko-atk-' . date('Y-m-d-His') . '.json"');
            echo json_encode($data, JSON_UNESCAPED_UNICODE);
            exit;
        }

        case 'restore': {
            $raw = isset($_FILES['file']) && is_uploaded_file($_FILES['file']['tmp_name'])
                ? file_get_contents($_FILES['file']['tmp_name'])
                : file_get_contents('php://input');
            $data = json_decode((string) $raw, true);
            if (!is_array($data)) gagal('File cadangan tidak dikenali.');
            impor_data($data, false); // akun login tidak ikut diganti
            catat('restore', 'Semua data diganti dengan isi file cadangan');
            out(info_dasar());
        }

        case 'reset_data': {
            $mode = body()['mode'] ?? '';
            if (!in_array($mode, ['kosong', 'contoh'], true)) gagal('Pilihan tidak dikenal.');
            $pdo = db();
            $simpan = pengaturan_semua(); // nama toko, logo, dll. tetap dipertahankan
            $pdo->beginTransaction();
            $pdo->exec('TRUNCATE ' . implode(', ', array_reverse(TABEL_DATA)) . ' RESTART IDENTITY CASCADE');
            if ($mode === 'contoh') {
                require_once __DIR__ . '/lib/seed.php';
                seed_contoh($pdo);
            } else {
                seed_dasar($pdo);
            }
            $st = $pdo->prepare('INSERT INTO pengaturan("key","value") VALUES(?,?) ON CONFLICT ("key") DO UPDATE SET "value"=EXCLUDED."value"');
            foreach ($simpan as $k => $v) $st->execute([$k, $v]);
            $pdo->commit();
            catat('reset_data', $mode === 'contoh' ? 'Semua data dihapus lalu diisi data contoh' : 'Semua data dihapus (mulai dari kosong)');
            out(info_dasar());
        }

        // ================= LOG =================
        case 'log_aktivitas': {
            $batas = min(200, max(10, int_val($_GET['batas'] ?? 50)));
            $sebelum = int_val($_GET['sebelum'] ?? 0);
            try {
                $rows = $sebelum
                    ? q('SELECT id, waktu, pengguna, jenis, detail FROM log_aktivitas WHERE id < ? ORDER BY id DESC LIMIT ' . $batas, [$sebelum])->fetchAll()
                    : q('SELECT id, waktu, pengguna, jenis, detail FROM log_aktivitas ORDER BY id DESC LIMIT ' . $batas)->fetchAll();
            } catch (PDOException $e) {
                if ($e->getCode() !== '42P01') throw $e;
                $rows = []; // tabel belum ada = belum ada aktivitas
            }
            foreach ($rows as &$r) { $r['id'] = (int) $r['id']; $r['label'] = LABEL_LOG[$r['jenis']] ?? $r['jenis']; }
            out(['log' => $rows, 'habis' => count($rows) < $batas]);
        }

        default:
            gagal('Aksi tidak dikenal.', 404);
    }
} catch (PesanGagal $e) {
    if (db()->inTransaction()) db()->rollBack();
    gagal($e->getMessage());
} catch (Throwable $e) {
    if (db()->inTransaction()) db()->rollBack();
    error_log((string) $e);
    gagal('Terjadi kesalahan: ' . $e->getMessage(), 500);
}

// ================= Fungsi bantu =================

function daftar_produk(bool $denganTerjual = false): array
{
    $sql = 'SELECT p.*, k.nama kategori FROM produk p LEFT JOIN kategori k ON k.id=p.kategori_id WHERE p.aktif=1 ORDER BY p.is_jasa DESC, k.id, p.nama';
    $rows = db()->query($sql)->fetchAll();
    $terjual = [];
    if ($denganTerjual) {
        [$a, $b] = rentang_bulan(date('Y-m'));
        $terjual = q('SELECT ti.produk_id, SUM(ti.qty*ti.isi) FROM transaksi_item ti JOIN transaksi t ON t.id=ti.transaksi_id
            WHERE t.waktu >= ? AND t.waktu < ? AND ti.produk_id IS NOT NULL GROUP BY ti.produk_id', [$a, $b])->fetchAll(PDO::FETCH_KEY_PAIR);
    }
    foreach ($rows as &$r) {
        foreach (['id', 'kategori_id', 'harga_jual', 'stok', 'stok_min', 'is_jasa', 'isi_besar', 'harga_jual_besar'] as $k) $r[$k] = $r[$k] === null ? null : (int) $r[$k];
        $r['harga_beli'] = (float) $r['harga_beli']; // boleh desimal (modal per pcs dari harga pak)
        if ($denganTerjual) $r['terjual'] = (int) ($terjual[$r['id']] ?? 0);
        unset($r['aktif']);
    }
    return $rows;
}

function grafik(string $mode): array
{
    $hasil = [];
    if ($mode === 'tahun') {
        $th = date('Y');
        $rows = q('SELECT EXTRACT(MONTH FROM waktu)::int m, SUM(total) p, SUM(total)-SUM(total_modal) u FROM transaksi WHERE waktu >= ? AND waktu < ? GROUP BY m',
            ["$th-01-01", ($th + 1) . '-01-01'])->fetchAll(PDO::FETCH_UNIQUE);
        $singkat = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        for ($m = 1; $m <= 12; $m++) {
            $hasil[] = ['label' => $singkat[$m], 'judul' => NAMA_BULAN[$m] . " $th", 'pendapatan' => (int) ($rows[$m]['p'] ?? 0), 'untung' => (int) ($rows[$m]['u'] ?? 0), 'aktif' => $m === (int) date('n')];
        }
        return $hasil;
    }
    if ($mode === 'bulan') {
        $awal = new DateTimeImmutable(date('Y-m-01'));
        $akhir = $awal->modify('first day of next month');
    } else {
        $akhir = new DateTimeImmutable('tomorrow');
        $awal = $akhir->modify('-7 day');
    }
    $rows = q('SELECT waktu::date d, SUM(total) p, SUM(total)-SUM(total_modal) u FROM transaksi WHERE waktu >= ? AND waktu < ? GROUP BY d',
        [$awal->format('Y-m-d'), $akhir->format('Y-m-d')])->fetchAll(PDO::FETCH_UNIQUE);
    $singkatHari = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    $today = date('Y-m-d');
    for ($d = $awal; $d < $akhir; $d = $d->modify('+1 day')) {
        $k = $d->format('Y-m-d');
        $label = $mode === 'bulan' ? $d->format('j') : ($k === $today ? 'Hari ini' : $singkatHari[(int) $d->format('w')]);
        $hasil[] = [
            'label' => $label,
            'judul' => NAMA_HARI[(int) $d->format('w')] . ', ' . $d->format('j') . ' ' . NAMA_BULAN[(int) $d->format('n')],
            'pendapatan' => (int) ($rows[$k]['p'] ?? 0),
            'untung' => (int) ($rows[$k]['u'] ?? 0),
            'aktif' => $k === $today,
            'nanti' => $k > $today,
        ];
    }
    return $hasil;
}

