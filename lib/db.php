<?php
declare(strict_types=1);

/*
 * Koneksi database: PostgreSQL di Supabase.
 * Pengaturan dibaca dari variabel lingkungan (Vercel: Settings > Environment Variables)
 * atau dari file .env di folder proyek saat dijalankan di laptop.
 *   DATABASE_URL          postgresql://user:password@host:5432/postgres
 *   SUPABASE_URL          https://xxxx.supabase.co           (untuk menyimpan foto & logo)
 *   SUPABASE_SERVICE_KEY  kunci service_role dari Supabase     (rahasia, jangan dibagikan)
 *   SUPABASE_BUCKET       nama bucket Storage (default: atk)
 */

muat_env(__DIR__ . '/../.env');
date_default_timezone_set(env('TZ_TOKO', 'Asia/Jakarta'));

function muat_env(string $file): void
{
    if (!is_file($file)) return;
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $baris) {
        $baris = trim($baris);
        if ($baris === '' || $baris[0] === '#' || !str_contains($baris, '=')) continue;
        [$k, $v] = array_map('trim', explode('=', $baris, 2));
        $v = trim($v, "\"'");
        if (getenv($k) === false) putenv("$k=$v");
    }
}

function env(string $k, ?string $default = null): ?string
{
    $v = getenv($k);
    return $v === false || $v === '' ? $default : $v;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;

    // Utamakan koneksi langsung (tanpa pooler mode transaksi), agar pengaturan search_path & zona waktu tetap berlaku.
    $url = env('DATABASE_URL_UNPOOLED') ?: env('POSTGRES_URL_NON_POOLING') ?: env('DATABASE_URL');
    if (!$url) throw new RuntimeException('DATABASE_URL belum diatur. Isi file .env (lihat .env.example) atau Environment Variables di Vercel.');
    $u = parse_url($url);
    if (!$u || empty($u['host'])) throw new RuntimeException('Format DATABASE_URL tidak dikenali.');
    $dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=%s',
        $u['host'], $u['port'] ?? 5432, ltrim($u['path'] ?? '/postgres', '/') ?: 'postgres', env('DB_SSLMODE', 'require'));

    $pdo = new PDO($dsn, urldecode($u['user'] ?? ''), urldecode($u['pass'] ?? ''), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        // Supabase memakai connection pooler: prepared statement di sisi server tidak selalu didukung
        PDO::ATTR_EMULATE_PREPARES => true,
    ]);
    $pdo->exec("SET TIME ZONE '" . date_default_timezone_get() . "'");
    // Semua tabel aplikasi kasir ada di schema terpisah, supaya tidak menyentuh tabel lain di database yang sama.
    $pdo->exec('SET search_path TO ' . skema_db());
    return $pdo;
}

function skema_db(): string
{
    return preg_replace('/[^a-z0-9_]/', '', strtolower(env('DB_SCHEMA', 'atk'))) ?: 'atk';
}

/** INSERT ... dan kembalikan id baris baru. */
function sisip(string $sql, array $p = []): int
{
    $st = db()->prepare($sql . ' RETURNING id');
    $st->execute($p);
    return (int) $st->fetchColumn();
}

function install_schema(PDO $db): void
{
    $db->exec('CREATE SCHEMA IF NOT EXISTS ' . skema_db());
    $db->exec('SET search_path TO ' . skema_db());
    $sql = [
        "CREATE TABLE IF NOT EXISTS kategori (
            id SERIAL PRIMARY KEY,
            nama VARCHAR(80) NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS produk (
            id SERIAL PRIMARY KEY,
            nama VARCHAR(120) NOT NULL,
            kategori_id INT NULL REFERENCES kategori(id) ON DELETE SET NULL,
            satuan VARCHAR(20) NOT NULL DEFAULT 'pcs',
            harga_beli INT NOT NULL DEFAULT 0,
            harga_jual INT NOT NULL DEFAULT 0,
            stok INT NOT NULL DEFAULT 0,
            stok_min INT NOT NULL DEFAULT 0,
            is_jasa SMALLINT NOT NULL DEFAULT 0,
            barcode VARCHAR(64) NULL,
            foto VARCHAR(500) NULL,
            aktif SMALLINT NOT NULL DEFAULT 1
        )",
        "CREATE INDEX IF NOT EXISTS produk_barcode ON produk(barcode)",
        "CREATE TABLE IF NOT EXISTS transaksi (
            id SERIAL PRIMARY KEY,
            no_nota VARCHAR(32) NOT NULL,
            waktu TIMESTAMP NOT NULL,
            subtotal INT NOT NULL,
            diskon INT NOT NULL DEFAULT 0,
            total INT NOT NULL,
            total_modal INT NOT NULL DEFAULT 0,
            metode_bayar VARCHAR(10) NOT NULL DEFAULT 'tunai',
            uang_diterima INT NOT NULL DEFAULT 0,
            kembalian INT NOT NULL DEFAULT 0
        )",
        "CREATE INDEX IF NOT EXISTS transaksi_waktu ON transaksi(waktu)",
        "CREATE TABLE IF NOT EXISTS transaksi_item (
            id SERIAL PRIMARY KEY,
            transaksi_id INT NOT NULL REFERENCES transaksi(id) ON DELETE CASCADE,
            produk_id INT NULL REFERENCES produk(id) ON DELETE SET NULL,
            nama VARCHAR(120) NOT NULL,
            qty INT NOT NULL,
            harga_jual INT NOT NULL,
            harga_beli INT NOT NULL DEFAULT 0
        )",
        "CREATE INDEX IF NOT EXISTS item_transaksi ON transaksi_item(transaksi_id)",
        "CREATE INDEX IF NOT EXISTS item_produk ON transaksi_item(produk_id)",
        "CREATE TABLE IF NOT EXISTS pengeluaran (
            id SERIAL PRIMARY KEY,
            tanggal DATE NOT NULL,
            kategori VARCHAR(60) NOT NULL,
            jumlah INT NOT NULL,
            catatan VARCHAR(255) NULL
        )",
        "CREATE INDEX IF NOT EXISTS pengeluaran_tanggal ON pengeluaran(tanggal)",
        "CREATE TABLE IF NOT EXISTS belanja_stok (
            id SERIAL PRIMARY KEY,
            tanggal DATE NOT NULL,
            produk_id INT NULL REFERENCES produk(id) ON DELETE SET NULL,
            qty INT NOT NULL,
            harga_beli INT NOT NULL
        )",
        "CREATE INDEX IF NOT EXISTS belanja_tanggal ON belanja_stok(tanggal)",
        "CREATE TABLE IF NOT EXISTS tutup_buku (
            id SERIAL PRIMARY KEY,
            tanggal DATE NOT NULL UNIQUE,
            kas_sistem INT NOT NULL,
            kas_fisik INT NOT NULL,
            selisih INT NOT NULL
        )",
        "CREATE TABLE IF NOT EXISTS pengaturan (
            \"key\" VARCHAR(60) PRIMARY KEY,
            \"value\" TEXT NULL
        )",
        "CREATE TABLE IF NOT EXISTS pengguna (
            id SERIAL PRIMARY KEY,
            username VARCHAR(40) NOT NULL UNIQUE,
            nama VARCHAR(80) NOT NULL,
            peran VARCHAR(20) NOT NULL DEFAULT 'pemilik',
            password_hash VARCHAR(255) NOT NULL,
            dibuat TIMESTAMP NOT NULL DEFAULT NOW()
        )",
        "CREATE TABLE IF NOT EXISTS gambar (
            nama VARCHAR(120) PRIMARY KEY,
            mime VARCHAR(40) NOT NULL,
            isi TEXT NOT NULL,
            dibuat TIMESTAMP NOT NULL DEFAULT NOW()
        )",
        "CREATE TABLE IF NOT EXISTS sesi (
            id VARCHAR(128) PRIMARY KEY,
            data TEXT NOT NULL,
            diakses INT NOT NULL
        )",
    ];
    foreach ($sql as $q) $db->exec($q);
    migrasi_skema($db);
    // Tabel aplikasi tidak boleh dibaca lewat API publik Supabase: aktifkan RLS tanpa policy.
    foreach (['kategori', 'produk', 'transaksi', 'transaksi_item', 'pengeluaran', 'belanja_stok', 'tutup_buku', 'pengaturan', 'pengguna', 'sesi', 'gambar'] as $t) {
        $db->exec("ALTER TABLE $t ENABLE ROW LEVEL SECURITY");
    }
}

/**
 * Kolom tambahan untuk satuan bertingkat (mis. 1 pak = 8 pcs).
 * Stok, harga beli & harga jual produk tetap per satuan terkecil (satuan);
 * satuan_besar/isi_besar/harga_jual_besar = kemasan besar opsional.
 * transaksi_item.isi = berapa satuan terkecil per 1 qty baris itu (1 untuk satuan biasa).
 */
function migrasi_skema(PDO $db): void
{
    $db->exec('ALTER TABLE produk ADD COLUMN IF NOT EXISTS satuan_besar VARCHAR(20) NULL');
    $db->exec('ALTER TABLE produk ADD COLUMN IF NOT EXISTS isi_besar INT NOT NULL DEFAULT 0');
    $db->exec('ALTER TABLE produk ADD COLUMN IF NOT EXISTS harga_jual_besar INT NOT NULL DEFAULT 0');
    $db->exec('ALTER TABLE transaksi_item ADD COLUMN IF NOT EXISTS isi INT NOT NULL DEFAULT 1');
    $db->exec('ALTER TABLE transaksi_item ADD COLUMN IF NOT EXISTS satuan VARCHAR(20) NULL');
    // Harga beli boleh desimal: 1 slop Rp11.000 isi 12 → Rp916,666667/pcs, agar nilai stok = nota persis.
    // Rupiah bulat hanya saat ditampilkan / dijumlahkan.
    foreach (['produk', 'belanja_stok', 'transaksi_item'] as $t) {
        $db->exec("ALTER TABLE $t ALTER COLUMN harga_beli TYPE NUMERIC(16,6)");
    }
}

/** Jalankan migrasi otomatis bila database masih versi lama. */
function pastikan_skema(): void
{
    $baru = q("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = current_schema()
        AND ((table_name = 'transaksi_item' AND column_name = 'satuan') OR (table_name = 'belanja_stok' AND column_name = 'harga_beli' AND data_type = 'numeric'))")->fetchColumn();
    if ((int) $baru < 2) migrasi_skema(db());
}

/** Angka boleh desimal (harga beli). "Rp 1.500" → 1500, 916.666667 → 916.666667 */
function num_val($v): float
{
    if (is_int($v) || is_float($v)) return (float) $v;
    $s = trim((string) $v);
    if (is_numeric($s)) return (float) $s;
    return (float) preg_replace('/[^0-9\-]/', '', $s);
}

/** Setelah id diisi manual (impor/pulihkan), majukan penghitung id agar tidak bentrok. */
function setel_ulang_id(PDO $db, array $tabel): void
{
    foreach ($tabel as $t) {
        $db->query("SELECT setval(pg_get_serial_sequence('$t','id'), COALESCE((SELECT MAX(id) FROM $t), 0) + 1, false)");
    }
}

const PENGATURAN_DEFAULT = [
    'nama_toko' => 'Toko ATK',
    'logo' => '',
    'logo_putih' => '',
    'qris' => '',
    'target_bulanan' => '10000000',
    'ukuran_struk' => '58',
    'alamat_toko' => '',
    'catatan_struk' => 'Terima kasih, selamat belajar & bekerja!',
];

function seed_dasar(PDO $db): void
{
    $st = $db->prepare('INSERT INTO pengaturan("key","value") VALUES(?,?) ON CONFLICT ("key") DO NOTHING');
    foreach (PENGATURAN_DEFAULT as $k => $v) $st->execute([$k, $v]);
    $st = $db->prepare('INSERT INTO kategori(nama) VALUES(?)');
    foreach (['Buku & kertas', 'Alat tulis', 'Map & amplop', 'Jasa'] as $k) $st->execute([$k]);
}

function pengaturan_semua(): array
{
    $rows = db()->query('SELECT "key","value" FROM pengaturan')->fetchAll(PDO::FETCH_KEY_PAIR);
    return array_merge(PENGATURAN_DEFAULT, $rows);
}

function rupiah(int|float $n): string
{
    $neg = $n < 0;
    return ($neg ? '−' : '') . 'Rp ' . number_format(abs($n), 0, ',', '.');
}

function h(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

const NAMA_BULAN = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
