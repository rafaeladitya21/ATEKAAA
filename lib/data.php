<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

function q(string $sql, array $p = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($p);
    return $st;
}

function rentang_hari(string $tgl): array
{
    $a = new DateTimeImmutable($tgl);
    return [$a->format('Y-m-d 00:00:00'), $a->modify('+1 day')->format('Y-m-d 00:00:00')];
}

function rentang_bulan(string $ym): array
{
    $a = new DateTimeImmutable($ym . '-01');
    return [$a->format('Y-m-d 00:00:00'), $a->modify('first day of next month')->format('Y-m-d 00:00:00')];
}

/** pendapatan, untung kotor (total − modal), jumlah transaksi di rentang waktu */
function ringkas_penjualan(string $dari, string $sampai): array
{
    $r = q("SELECT COUNT(*) n, COALESCE(SUM(total),0) pendapatan, COALESCE(SUM(total_modal),0) modal,
            COALESCE(SUM(CASE WHEN metode_bayar='tunai' THEN total ELSE 0 END),0) tunai
            FROM transaksi WHERE waktu >= ? AND waktu < ?", [$dari, $sampai])->fetch();
    $r = array_map('intval', $r);
    $r['untung'] = $r['pendapatan'] - $r['modal'];
    return $r;
}

/**
 * Grafik performa (pendapatan & untung bersih) sampai bulan terpilih.
 * mode: 'hari' (tiap hari di bulan itu), 'minggu' (8 minggu terakhir, Senin–Minggu), 'bulan' (6 bulan terakhir).
 */
function grafik_performa(string $ym, string $mode): array
{
    $singkat = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    $today = date('Y-m-d');
    $awalBulan = new DateTimeImmutable("$ym-01");
    $akhirBulan = $awalBulan->modify('first day of next month'); // eksklusif

    // [awal, akhir eksklusif, label, judul] per titik
    $titik = [];
    if ($mode === 'hari') {
        for ($d = $awalBulan; $d < $akhirBulan; $d = $d->modify('+1 day')) {
            $titik[] = [$d, $d->modify('+1 day'), $d->format('j'),
                NAMA_HARI[(int) $d->format('w')] . ', ' . $d->format('j') . ' ' . NAMA_BULAN[(int) $d->format('n')]];
        }
    } elseif ($mode === 'minggu') {
        $ujung = min($akhirBulan->modify('-1 day')->format('Y-m-d'), $today);
        $senin = (new DateTimeImmutable($ujung))->modify('monday this week');
        for ($i = 7; $i >= 0; $i--) {
            $a = $senin->modify("-$i week");
            $z = $a->modify('+6 day');
            $titik[] = [$a, $a->modify('+7 day'), $a->format('j') . ' ' . $singkat[(int) $a->format('n')],
                $a->format('j') . ' ' . $singkat[(int) $a->format('n')] . ' – ' . $z->format('j') . ' ' . $singkat[(int) $z->format('n')] . ' ' . $z->format('Y')];
        }
    } else {
        for ($i = 5; $i >= 0; $i--) {
            $m = $awalBulan->modify("-$i month");
            $titik[] = [$m, $m->modify('first day of next month'), $singkat[(int) $m->format('n')], NAMA_BULAN[(int) $m->format('n')] . ' ' . $m->format('Y')];
        }
    }
    if (!$titik) return [];

    $dari = $titik[0][0]->format('Y-m-d');
    $sampai = end($titik)[1]->format('Y-m-d');
    $jual = q('SELECT waktu::date d, SUM(total) p, SUM(total_modal) m FROM transaksi WHERE waktu >= ? AND waktu < ? GROUP BY d', [$dari, $sampai])->fetchAll(PDO::FETCH_UNIQUE);
    $ops = q('SELECT tanggal, SUM(jumlah) FROM pengeluaran WHERE tanggal >= ? AND tanggal < ? GROUP BY tanggal', [$dari, $sampai])->fetchAll(PDO::FETCH_KEY_PAIR);

    $hasil = [];
    $n = count($titik);
    foreach ($titik as $i => [$a, $b, $label, $judul]) {
        $ka = $a->format('Y-m-d');
        $kb = $b->format('Y-m-d');
        $p = $m = $o = 0;
        foreach ($jual as $tgl => $r) if ($tgl >= $ka && $tgl < $kb) { $p += (int) $r['p']; $m += (int) $r['m']; }
        foreach ($ops as $tgl => $v) if ($tgl >= $ka && $tgl < $kb) $o += (int) $v;
        $aktif = $mode === 'hari' ? $ka === $today : $i === $n - 1;
        $hasil[] = ['label' => $label, 'judul' => $judul, 'pendapatan' => $p, 'untung' => $p - $m - $o, 'aktif' => $aktif, 'nanti' => $ka > $today];
    }
    return $hasil;
}

function keuangan(string $ym): array
{
    [$a, $b] = rentang_bulan($ym);
    $jual = ringkas_penjualan($a, $b);
    $ops = (int) q('SELECT COALESCE(SUM(jumlah),0) FROM pengeluaran WHERE tanggal >= ? AND tanggal < ?', [$a, $b])->fetchColumn();
    $bersih = $jual['pendapatan'] - $jual['modal'] - $ops;

    $prev = (new DateTimeImmutable("$ym-01"))->modify('-1 month')->format('Y-m');
    [$pa, $pb] = rentang_bulan($prev);
    $pj = ringkas_penjualan($pa, $pb);
    $pops = (int) q('SELECT COALESCE(SUM(jumlah),0) FROM pengeluaran WHERE tanggal >= ? AND tanggal < ?', [$pa, $pb])->fetchColumn();
    $prevBersih = $pj['pendapatan'] - $pj['modal'] - $pops;
    $adaPrev = $pj['n'] > 0;

    $grafik = grafik_performa($ym, 'bulan');

    $perKat = q('SELECT kategori, SUM(jumlah) jumlah FROM pengeluaran WHERE tanggal >= ? AND tanggal < ? GROUP BY kategori ORDER BY jumlah DESC', [$a, $b])->fetchAll();
    $daftarPeng = q('SELECT * FROM pengeluaran WHERE tanggal >= ? AND tanggal < ? ORDER BY tanggal DESC, id DESC', [$a, $b])->fetchAll();
    $belanja = (int) q('SELECT COALESCE(ROUND(SUM(qty*harga_beli)),0) FROM belanja_stok WHERE tanggal >= ? AND tanggal < ?', [$a, $b])->fetchColumn();

    // rekap harian
    $harian = q("SELECT waktu::date d, COUNT(*) n, SUM(total) p, SUM(total)-SUM(total_modal) u, SUM(CASE WHEN metode_bayar='tunai' THEN total ELSE 0 END) tunai
        FROM transaksi WHERE waktu >= ? AND waktu < ? GROUP BY d", [$a, $b])->fetchAll(PDO::FETCH_UNIQUE);
    $pengHari = q('SELECT tanggal, SUM(jumlah) FROM pengeluaran WHERE tanggal >= ? AND tanggal < ? GROUP BY tanggal', [$a, $b])->fetchAll(PDO::FETCH_KEY_PAIR);
    $tutup = q('SELECT tanggal, kas_sistem, kas_fisik, selisih FROM tutup_buku WHERE tanggal >= ? AND tanggal < ?', [$a, $b])->fetchAll(PDO::FETCH_UNIQUE);
    $today = date('Y-m-d');
    $rekap = [];
    $akhir = min((new DateTimeImmutable($b))->modify('-1 day')->format('Y-m-d'), $today);
    for ($d = new DateTimeImmutable($akhir); $d->format('Y-m-d') >= substr($a, 0, 10); $d = $d->modify('-1 day')) {
        $k = $d->format('Y-m-d');
        $h = $harian[$k] ?? null;
        $tb = $tutup[$k] ?? null;
        $rekap[] = [
            'tanggal' => $k,
            'label' => ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][(int) $d->format('w')] . ', ' . $d->format('j') . ' ' . substr(NAMA_BULAN[(int) $d->format('n')], 0, 3),
            'transaksi' => (int) ($h['n'] ?? 0),
            'pendapatan' => (int) ($h['p'] ?? 0),
            'untung' => (int) ($h['u'] ?? 0),
            'tunai' => (int) ($h['tunai'] ?? 0),
            'pengeluaran' => (int) ($pengHari[$k] ?? 0),
            'tutup' => $tb ? array_map('intval', $tb) : null,
        ];
    }

    $pertama = q('SELECT MIN(waktu) FROM transaksi')->fetchColumn();
    $bulanList = [];
    $mulai = new DateTimeImmutable($pertama ? substr($pertama, 0, 7) . '-01' : date('Y-m-01'));
    for ($m = new DateTimeImmutable(date('Y-m-01')); $m >= $mulai; $m = $m->modify('-1 month')) {
        $bulanList[] = ['nilai' => $m->format('Y-m'), 'label' => NAMA_BULAN[(int) $m->format('n')] . ' ' . $m->format('Y')];
    }

    return [
        'bulan' => $ym,
        'nama_bulan' => NAMA_BULAN[(int) substr($ym, 5, 2)],
        'nama_bulan_lalu' => NAMA_BULAN[(int) substr($prev, 5, 2)],
        'bulan_list' => $bulanList,
        'pendapatan' => $jual['pendapatan'],
        'transaksi' => $jual['n'],
        'modal' => $jual['modal'],
        'operasional' => $ops,
        'untung_bersih' => $bersih,
        'untung_bersih_lalu' => $adaPrev ? $prevBersih : null,
        'belanja_stok' => $belanja,
        'grafik' => $grafik,
        'per_kategori' => $perKat,
        'pengeluaran' => $daftarPeng,
        'rekap' => $rekap,
    ];
}
