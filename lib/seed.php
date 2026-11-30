<?php
declare(strict_types=1);

/**
 * Mengisi data contoh: ±17 barang ATK + transaksi ±2 bulan terakhir,
 * pengeluaran, belanja stok, dan tutup buku, supaya grafik langsung terisi.
 */
function seed_contoh(PDO $db): void
{
    seed_dasar($db);
    mt_srand(2026);

    $kat = $db->query('SELECT nama, id FROM kategori')->fetchAll(PDO::FETCH_KEY_PAIR);
    $BK = $kat['Buku & kertas'];
    $AT = $kat['Alat tulis'];
    $MA = $kat['Map & amplop'];
    $JS = $kat['Jasa'];

    // nama, kategori, satuan, beli, jual, stok, stok_min, jasa, barcode, bobot laku, [qty min, qty max]
    $produk = [
        ['Buku tulis 38 lembar', $BK, 'pcs', 3000, 4000, 86, 20, 0, '8991389220013', 30, [1, 5]],
        ['Buku gambar A4', $BK, 'pcs', 3500, 5000, 34, 10, 0, '8991389220020', 8, [1, 2]],
        ['Kertas HVS A4 70gr (rim)', $BK, 'rim', 46000, 52000, 2, 5, 0, '8992771000014', 3, [1, 1]],
        ['Kertas HVS eceran', $BK, 'lbr', 120, 200, 640, 200, 0, null, 14, [5, 30]],
        ['Pulpen gel hitam', $AT, 'pcs', 2600, 3500, 9, 24, 0, '8993988010011', 26, [1, 3]],
        ['Pensil 2B', $AT, 'pcs', 1700, 2500, 64, 20, 0, '8993988020010', 18, [1, 3]],
        ['Penghapus', $AT, 'pcs', 1200, 2000, 40, 10, 0, '8993988030019', 10, [1, 2]],
        ['Penggaris 30 cm', $AT, 'pcs', 2000, 3000, 22, 6, 0, '8993988040018', 5, [1, 1]],
        ['Spidol permanen hitam', $AT, 'pcs', 5500, 7500, 15, 6, 0, '8993988050017', 5, [1, 2]],
        ['Lem kertas stik', $AT, 'pcs', 3000, 4500, 4, 6, 0, '8993988060016', 6, [1, 1]],
        ['Tinta printer hitam 70ml', $AT, 'botol', 21000, 28000, 0, 3, 0, '8995555010012', 2, [1, 1]],
        ['Map plastik kancing', $MA, 'pcs', 2200, 3000, 31, 10, 0, '8996666010019', 10, [1, 3]],
        ['Amplop putih', $MA, 'pcs', 300, 500, 240, 50, 0, '8996666020018', 9, [1, 10]],
        ['Stopmap kertas', $MA, 'pcs', 1500, 2500, 45, 10, 0, '8996666030017', 6, [1, 3]],
        ['Fotokopi / print', $JS, 'lbr', 120, 300, 0, 0, 1, null, 34, [5, 60]],
        ['Print warna', $JS, 'lbr', 600, 1500, 0, 0, 1, null, 7, [1, 10]],
        ['Laminating KTP', $JS, 'pcs', 1000, 3000, 0, 0, 1, null, 6, [1, 2]],
    ];

    $ins = $db->prepare('INSERT INTO produk(nama,kategori_id,satuan,harga_beli,harga_jual,stok,stok_min,is_jasa,barcode) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id');
    $pool = [];
    foreach ($produk as $p) {
        $ins->execute(array_slice($p, 0, 9));
        $id = (int) $ins->fetchColumn();
        $pool[] = ['id' => $id, 'nama' => $p[0], 'beli' => $p[3], 'jual' => $p[4], 'w' => $p[9], 'q' => $p[10]];
    }
    $totalW = array_sum(array_column($pool, 'w'));
    $pick = function () use ($pool, $totalW) {
        $r = mt_rand(1, $totalW);
        foreach ($pool as $p) {
            $r -= $p['w'];
            if ($r <= 0) return $p;
        }
        return $pool[0];
    };
    $manual = [['Sampul plastik buku', 500, 300], ['Isi staples no.10', 3000, 2000], ['Materai 10.000', 12000, 10500], ['Pita jepang', 2000, 1200]];

    $sendiri = !$db->inTransaction();
    if ($sendiri) $db->beginTransaction();
    $insT = $db->prepare('INSERT INTO transaksi(no_nota,waktu,subtotal,diskon,total,total_modal,metode_bayar,uang_diterima,kembalian) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id');
    $insI = $db->prepare('INSERT INTO transaksi_item(transaksi_id,produk_id,nama,qty,harga_jual,harga_beli) VALUES(?,?,?,?,?,?)');

    $now = new DateTimeImmutable();
    $hariIni = $now->setTime(0, 0);
    $hari = 60;
    $kasTunai = [];

    for ($d = $hari - 1; $d >= 0; $d--) {
        $tgl = $hariIni->modify("-$d day");
        $dow = (int) $tgl->format('w');
        $faktor = [0.55, 1.0, 1.0, 1.05, 0.95, 1.1, 1.3][$dow];
        $tren = 0.8 + 0.35 * (($hari - $d) / $hari);
        $n = (int) round((24 + mt_rand(-5, 6)) * $faktor * $tren);

        $waktuList = [];
        for ($i = 0; $i < $n; $i++) {
            $detik = mt_rand(7 * 3600, 21 * 3600 - 1);
            $w = $tgl->modify("+$detik seconds");
            if ($d === 0 && $w > $now) continue;
            $waktuList[] = $w;
        }
        sort($waktuList);

        $urut = 0;
        foreach ($waktuList as $w) {
            $urut++;
            $jml = [1, 1, 1, 1, 2, 2, 2, 3][mt_rand(0, 7)];
            $items = [];
            for ($k = 0; $k < $jml; $k++) {
                if (mt_rand(1, 100) <= 2) {
                    $m = $manual[mt_rand(0, count($manual) - 1)];
                    $items['m' . $k] = ['pid' => null, 'nama' => $m[0], 'qty' => 1, 'jual' => $m[1], 'beli' => $m[2]];
                    continue;
                }
                $p = $pick();
                if (isset($items[$p['id']])) continue;
                $items[$p['id']] = ['pid' => $p['id'], 'nama' => $p['nama'], 'qty' => mt_rand($p['q'][0], $p['q'][1]), 'jual' => $p['jual'], 'beli' => $p['beli']];
            }
            $subtotal = 0;
            $modal = 0;
            foreach ($items as $it) {
                $subtotal += $it['qty'] * $it['jual'];
                $modal += $it['qty'] * $it['beli'];
            }
            $diskon = 0;
            if ($subtotal > 15000 && mt_rand(1, 100) <= 4) $diskon = $subtotal % 1000 ?: 1000;
            $total = $subtotal - $diskon;
            $metode = mt_rand(1, 100) <= 74 ? 'tunai' : 'qris';
            if ($metode === 'tunai') {
                $opsi = array_values(array_filter([$total, (int) ceil($total / 5000) * 5000, (int) ceil($total / 10000) * 10000, 20000, 50000, 100000], fn($v) => $v >= $total));
                $uang = $opsi[mt_rand(0, min(2, count($opsi) - 1))];
                $kasTunai[$tgl->format('Y-m-d')] = ($kasTunai[$tgl->format('Y-m-d')] ?? 0) + $total;
            } else {
                $uang = $total;
            }
            $nota = $w->format('ymd') . '-' . str_pad((string) $urut, 3, '0', STR_PAD_LEFT);
            $insT->execute([$nota, $w->format('Y-m-d H:i:s'), $subtotal, $diskon, $total, $modal, $metode, $uang, $uang - $total]);
            $tid = (int) $insT->fetchColumn();
            foreach ($items as $it) $insI->execute([$tid, $it['pid'], $it['nama'], $it['qty'], $it['jual'], $it['beli']]);
        }
    }

    // Pengeluaran operasional
    $insP = $db->prepare('INSERT INTO pengeluaran(tanggal,kategori,jumlah,catatan) VALUES(?,?,?,?)');
    for ($d = $hari - 1; $d >= 0; $d--) {
        $tgl = $hariIni->modify("-$d day");
        $dom = (int) $tgl->format('j');
        $dow = (int) $tgl->format('w');
        $t = $tgl->format('Y-m-d');
        if ($dom === 3) $insP->execute([$t, 'Listrik', 450000, 'Token listrik bulanan']);
        if ($dom === 10) $insP->execute([$t, 'Toner/servis fotokopi', 400000, 'Toner mesin fotokopi']);
        if ($dom === 24) $insP->execute([$t, 'Toner/servis fotokopi', 250000, 'Servis roller']);
        if ($dom === 5) $insP->execute([$t, 'Plastik & kantong', 150000, 'Kantong plastik 5 pak']);
        if ($dow === 6) $insP->execute([$t, 'Transport belanja', 80000 + mt_rand(0, 4) * 5000, 'Bensin belanja ke grosir']);
        if ($dom === 15) $insP->execute([$t, 'Lain-lain', 100000, 'Iuran kebersihan & keamanan']);
        if ($dom === 20 && $dow !== 0) $insP->execute([$t, 'Lain-lain', 75000, 'Galon & kebutuhan toko']);
    }

    // Belanja stok (modal)
    $insB = $db->prepare('INSERT INTO belanja_stok(tanggal,produk_id,qty,harga_beli) VALUES(?,?,?,?)');
    $fisik = array_values(array_filter($pool, fn($p) => !in_array($p['nama'], ['Fotokopi / print', 'Print warna', 'Laminating KTP'], true)));
    for ($d = $hari - 2; $d > 0; $d -= 6) {
        $tgl = $hariIni->modify("-$d day")->format('Y-m-d');
        for ($k = 0; $k < 3; $k++) {
            $p = $fisik[mt_rand(0, count($fisik) - 1)];
            $qty = $p['beli'] < 1000 ? 200 : ($p['beli'] > 20000 ? 5 : mt_rand(2, 5) * 12);
            $insB->execute([$tgl, $p['id'], $qty, $p['beli']]);
        }
    }

    // Tutup buku untuk hari-hari sebelumnya (hari ini dibiarkan belum ditutup)
    $insTB = $db->prepare('INSERT INTO tutup_buku(tanggal,kas_sistem,kas_fisik,selisih) VALUES(?,?,?,?)');
    for ($d = $hari - 1; $d >= 1; $d--) {
        $t = $hariIni->modify("-$d day")->format('Y-m-d');
        $sistem = $kasTunai[$t] ?? 0;
        $selisih = mt_rand(1, 100) <= 12 ? [-10000, -5000, -2000, -1000, 1000, 2000][mt_rand(0, 5)] : 0;
        $insTB->execute([$t, $sistem, $sistem + $selisih, $selisih]);
    }

    if ($sendiri) $db->commit();
}
