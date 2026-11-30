<?php
declare(strict_types=1);

require_once __DIR__ . '/data.php';

const AKUN_AWAL = [
    // username, nama tampilan, peran
    ['didin', 'Didin Wijaya', 'pemilik'],
    ['luvi', 'Luvi Wulandari', 'pemilik'],
    ['rafaaa', 'Rafaaa', 'superadmin'],
];

/** Sesi login disimpan di database (di Vercel, file sesi tidak bertahan antar server). */
class SesiDatabase implements SessionHandlerInterface
{
    public function open(string $path, string $name): bool { return true; }
    public function close(): bool { return true; }
    public function read(string $id): string|false
    {
        $v = q('SELECT data FROM sesi WHERE id=?', [$id])->fetchColumn();
        return $v === false ? '' : (string) $v;
    }
    public function write(string $id, string $data): bool
    {
        q('INSERT INTO sesi(id,data,diakses) VALUES(?,?,?) ON CONFLICT (id) DO UPDATE SET data=EXCLUDED.data, diakses=EXCLUDED.diakses', [$id, $data, time()]);
        return true;
    }
    public function destroy(string $id): bool
    {
        q('DELETE FROM sesi WHERE id=?', [$id]);
        return true;
    }
    public function gc(int $max_lifetime): int|false
    {
        return q('DELETE FROM sesi WHERE diakses < ?', [time() - $max_lifetime])->rowCount();
    }
}

function mulai_sesi(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $lama = 60 * 60 * 24 * 14; // tetap masuk 14 hari di HP yang sama
    ini_set('session.gc_maxlifetime', (string) $lama);
    ini_set('session.gc_probability', '1');
    ini_set('session.gc_divisor', '100');
    session_set_save_handler(new SesiDatabase(), true);
    session_name('atk_sesi');
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    session_set_cookie_params(['lifetime' => $lama, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
    session_start();
}

function password_acak(int $panjang = 10): string
{
    $huruf = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $s = '';
    for ($i = 0; $i < $panjang; $i++) $s .= $huruf[random_int(0, strlen($huruf) - 1)];
    return $s;
}

/**
 * Buat 3 akun awal dengan password acak (dipakai oleh setup.php).
 * Kembalikan baris teks "nama / username / password" untuk ditulis ke PASSWORD-AWAL.txt.
 */
function buat_akun_awal(): array
{
    $baris = [];
    $st = db()->prepare('INSERT INTO pengguna(username,nama,peran,password_hash) VALUES(?,?,?,?) ON CONFLICT (username) DO NOTHING');
    foreach (AKUN_AWAL as [$u, $nama, $peran]) {
        $pw = password_acak();
        $st->execute([$u, $nama, $peran, password_hash($pw, PASSWORD_DEFAULT)]);
        if ($st->rowCount()) $baris[] = str_pad($nama, 16) . '  username: ' . str_pad($u, 8) . '  password: ' . $pw . '   (' . ($peran === 'superadmin' ? 'super admin' : 'pemilik') . ')';
    }
    return $baris;
}

/** Pengguna yang sedang login, atau null. */
function pengguna(): ?array
{
    mulai_sesi();
    $id = $_SESSION['uid'] ?? null;
    if (!$id) return null;
    static $cache = null;
    if ($cache && $cache['id'] === $id) return $cache;
    $u = q('SELECT id, username, nama, peran FROM pengguna WHERE id=?', [$id])->fetch() ?: null;
    if ($u) $u['id'] = (int) $u['id'];
    else unset($_SESSION['uid']);
    return $cache = $u;
}

function coba_login(string $username, string $password): ?array
{
    $u = q('SELECT * FROM pengguna WHERE username=?', [strtolower(trim($username))])->fetch();
    if (!$u || !password_verify($password, $u['password_hash'])) return null;
    if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
        q('UPDATE pengguna SET password_hash=? WHERE id=?', [password_hash($password, PASSWORD_DEFAULT), $u['id']]);
    }
    mulai_sesi();
    session_regenerate_id(true);
    $_SESSION['uid'] = (int) $u['id'];
    $_SESSION['csrf'] = bin2hex(random_bytes(16));
    $saya = pengguna();
    try { tulis_log('masuk', '', $saya); } catch (Throwable $e) {}
    return $saya;
}

/** Tulis satu baris log aktivitas. Tabel dibuat otomatis saat pertama dipakai. */
function tulis_log(string $jenis, string $detail = "", ?array $u = null): void
{
    $u = $u ?? pengguna();
    $nama = $u ? ($u["nama"] . " (@" . $u["username"] . ")") : "-";
    $isi = [date("Y-m-d H:i:s"), mb_substr($nama, 0, 80), mb_substr($jenis, 0, 40), mb_substr($detail, 0, 2000)];
    try {
        q("INSERT INTO log_aktivitas(waktu,pengguna,jenis,detail) VALUES(?,?,?,?)", $isi);
    } catch (PDOException $e) {
        if ($e->getCode() !== "42P01") throw $e;
        db()->exec("CREATE TABLE IF NOT EXISTS log_aktivitas (
            id SERIAL PRIMARY KEY,
            waktu TIMESTAMP NOT NULL DEFAULT NOW(),
            pengguna VARCHAR(80) NOT NULL,
            jenis VARCHAR(40) NOT NULL,
            detail TEXT NULL
        )");
        db()->exec("CREATE INDEX IF NOT EXISTS log_waktu ON log_aktivitas(waktu DESC)");
        q("INSERT INTO log_aktivitas(waktu,pengguna,jenis,detail) VALUES(?,?,?,?)", $isi);
    }
}

function keluar(): void
{
    try { if ($u = pengguna()) tulis_log("keluar", "", $u); } catch (Throwable $e) {}
    mulai_sesi();
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    session_destroy();
}

function halaman_galat_db(Throwable $e): never
{
    http_response_code(500);
    header('Content-Type: text/html; charset=utf-8');
    $pesan = $e instanceof RuntimeException && !$e instanceof PDOException ? $e->getMessage() : 'Database belum bisa dihubungi.';
    exit('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;padding:24px;line-height:1.6"><h2>Aplikasi belum siap</h2><p>' . h($pesan) . '</p><p style="color:#6B6B6B">Periksa pengaturan DATABASE_URL, lalu jalankan <code>php setup.php</code> sekali.</p></body>');
}

/** Untuk halaman: alihkan ke login.php bila belum login. */
function wajib_login_halaman(): array
{
    try {
        $u = pengguna();
    } catch (Throwable $e) {
        halaman_galat_db($e);
    }
    if (!$u) {
        header('Location: login.php');
        exit;
    }
    return $u;
}

function token_csrf(): string
{
    mulai_sesi();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
    return $_SESSION['csrf'];
}
