import React, { useState, useEffect, useMemo } from 'react';
import {
  FileSpreadsheet,
  DownloadCloud,
  Printer,
  Calendar,
  Building2,
  Tag,
  Search,
  Loader2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  Layers
} from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import {
  NAMA_BULAN_ID,
  DEFAULT_TTD_CONFIG,
  buildLaporanTempatRows,
  buildRekapTahunanTempat,
  buildLaporanPromoRows,
  buildRekapTahunanPromo,
  downloadLaporanTempatExcel,
  downloadLaporanPromoExcel,
  formatTanggalShortIndo,
  formatTanggalPanjangIndo
} from '../utils/laporanExcelHelper';

const formatRp = (num) => {
  const n = Number(num) || 0;
  return new Intl.NumberFormat('id-ID').format(n);
};

const getTodayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function LaporanRekapView({
  sewaList = null,
  promoList: initialPromoList = null,
  initialReportType = 'tempat', // 'tempat' | 'promo'
  showBackButton = false,
  onBack = null,
  showToast = null
}) {
  const now = new Date();
  const [reportType, setReportType] = useState(initialReportType); // 'tempat' | 'promo'
  const [periodeMode, setPeriodeMode] = useState('bulanan'); // 'bulanan' | 'tahunan'
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [searchQuery, setSearchQuery] = useState('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [localToast, setLocalToast] = useState(null);

  const notify = (msg, type = 'success') => {
    if (typeof showToast === 'function') {
      showToast(msg, type);
    }
    setLocalToast({ msg, type });
    setTimeout(() => setLocalToast(null), 3500);
  };

  // Data state (memanfaatkan props jika tersedia, fetch otomatis dari Firestore jika belum ada)
  const [localSewaList, setLocalSewaList] = useState(Array.isArray(sewaList) ? sewaList : []);
  const [localPromoList, setLocalPromoList] = useState(Array.isArray(initialPromoList) ? initialPromoList : []);
  const [loadingSewa, setLoadingSewa] = useState(false);
  const [loadingPromo, setLoadingPromo] = useState(false);

  // Pengaturan Tanda Tangan (bisa diedit sesuai pejabat aktif)
  const [showTtdSettings, setShowTtdSettings] = useState(false);
  const [ttdConfig, setTtdConfig] = useState({
    ...DEFAULT_TTD_CONFIG,
    tanggalCetak: getTodayYmd()
  });

  // Sinkronkan props sewaList / promoList jika berubah
  useEffect(() => {
    if (Array.isArray(sewaList)) {
      setLocalSewaList(sewaList);
    }
  }, [sewaList]);

  useEffect(() => {
    if (Array.isArray(initialPromoList)) {
      setLocalPromoList(initialPromoList);
    }
  }, [initialPromoList]);

  // Fetch sewaList jika tidak dikirim lewat props
  const fetchSewaIfNeeded = async (force = false) => {
    if (!force && Array.isArray(sewaList)) return;
    setLoadingSewa(true);
    try {
      const snap = await getDocs(collection(db, 'sewaList'));
      setLocalSewaList(snap.docs.map((d) => ({ id: d.id, docId: d.id, ...d.data() })));
    } catch (err) {
      console.error('Gagal memuat data sewaList untuk laporan:', err);
      notify('Gagal memuat data pemakaian tempat.', 'error');
    } finally {
      setLoadingSewa(false);
    }
  };

  // Fetch promoList jika tidak dikirim lewat props
  const fetchPromoIfNeeded = async (force = false) => {
    if (!force && Array.isArray(initialPromoList)) return;
    if (!force && localPromoList.length > 0) return;
    setLoadingPromo(true);
    try {
      const snap = await getDocs(collection(db, 'promoList'));
      setLocalPromoList(snap.docs.map((d) => ({ id: d.id, docId: d.id, ...d.data() })));
    } catch (err) {
      console.error('Gagal memuat data promoList untuk laporan:', err);
      notify('Gagal memuat data promo.', 'error');
    } finally {
      setLoadingPromo(false);
    }
  };

  useEffect(() => {
    if (reportType === 'tempat' && !Array.isArray(sewaList) && localSewaList.length === 0) {
      fetchSewaIfNeeded();
    }
    if (reportType === 'promo' && !Array.isArray(initialPromoList) && localPromoList.length === 0) {
      fetchPromoIfNeeded();
    }
  }, [reportType]);

  // Daftar tahun dinamis (dari data + tahun sekarang +/- 1)
  const availableYears = useMemo(() => {
    const years = new Set([now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]);
    localSewaList.forEach((s) => {
      const m = String(s.tanggal_transfer || s.tanggal_sewa || '').match(/(\d{4})/);
      if (m) years.add(Number(m[1]));
    });
    localPromoList.forEach((p) => {
      const m = String(p.tanggalTransfer || p.tanggal_transfer || p.createdAt || '').match(/(\d{4})/);
      if (m) years.add(Number(m[1]));
    });
    return Array.from(years)
      .filter((y) => y >= 2024 && y <= 2035)
      .sort((a, b) => b - a);
  }, [localSewaList, localPromoList]);

  // ==========================
  // DATA LAPORAN PEMAKAIAN TEMPAT
  // ==========================
  const tempatBulananRows = useMemo(() => {
    const base = buildLaporanTempatRows(localSewaList, selectedYear, selectedMonth);
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase().trim();
    return base.filter(
      (r) =>
        (r.namaInstansi || '').toLowerCase().includes(q) ||
        (r.keterangan || '').toLowerCase().includes(q) ||
        (r.lainLain || '').toLowerCase().includes(q) ||
        (r.idSewa || '').toLowerCase().includes(q)
    );
  }, [localSewaList, selectedYear, selectedMonth, searchQuery]);

  const tempatTahunan = useMemo(() => {
    return buildRekapTahunanTempat(localSewaList, selectedYear);
  }, [localSewaList, selectedYear]);

  const tempatSummary = useMemo(() => {
    const src = periodeMode === 'bulanan' ? tempatBulananRows : tempatTahunan.allRows;
    return {
      totalTransaksi: src.length,
      totalPanggung: src.reduce((s, r) => s + (r.panggung || 0), 0),
      totalAuditorium: src.reduce((s, r) => s + (r.auditorium || 0), 0),
      totalLahan: src.reduce((s, r) => s + (r.lahanM2 || 0), 0),
      totalWireles: src.reduce((s, r) => s + (r.wireles || 0), 0),
      totalPendapatan: src.reduce((s, r) => s + (r.pendapatan || 0), 0)
    };
  }, [periodeMode, tempatBulananRows, tempatTahunan]);

  // ==========================
  // DATA LAPORAN PROMO
  // ==========================
  const promoBulananRows = useMemo(() => {
    const base = buildLaporanPromoRows(localPromoList, selectedYear, selectedMonth);
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase().trim();
    return base.filter(
      (r) =>
        (r.namaPerusahaan || '').toLowerCase().includes(q) ||
        (r.namaProduk || '').toLowerCase().includes(q) ||
        (r.tanggalEvent || '').toLowerCase().includes(q) ||
        (r.ket || '').toLowerCase().includes(q)
    );
  }, [localPromoList, selectedYear, selectedMonth, searchQuery]);

  const promoTahunan = useMemo(() => {
    return buildRekapTahunanPromo(localPromoList, selectedYear);
  }, [localPromoList, selectedYear]);

  const promoSummary = useMemo(() => {
    const src = periodeMode === 'bulanan' ? promoBulananRows : promoTahunan.allRows;
    return {
      totalEvent: src.length,
      totalHari: src.reduce((s, r) => s + (r.jumlahHari || 0), 0),
      totalTitik: src.reduce((s, r) => s + (r.jumlahTitik || 0), 0),
      totalBanner: src.reduce((s, r) => s + (r.jumlahBanner || 0), 0),
      totalSpanduk: src.reduce((s, r) => s + (r.jumlahSpanduk || 0), 0),
      totalPendapatan: src.reduce((s, r) => s + (r.harga || 0), 0)
    };
  }, [periodeMode, promoBulananRows, promoTahunan]);

  // ==========================
  // HANDLER DOWNLOAD EXCEL
  // ==========================
  const handleDownloadExcel = async () => {
    setIsDownloading(true);
    try {
      let filename = '';
      if (reportType === 'tempat') {
        filename = await downloadLaporanTempatExcel({
          sewaList: localSewaList,
          mode: periodeMode,
          year: selectedYear,
          monthIndex: selectedMonth,
          ttdConfig
        });
      } else {
        filename = await downloadLaporanPromoExcel({
          promoList: localPromoList,
          mode: periodeMode,
          year: selectedYear,
          monthIndex: selectedMonth,
          ttdConfig
        });
      }
      notify(`Laporan berhasil diunduh: ${filename}`, 'success');
    } catch (err) {
      console.error('Gagal mengunduh laporan Excel:', err);
      notify('Gagal membuat file Excel: ' + (err.message || 'Terjadi kesalahan'), 'error');
    } finally {
      setIsDownloading(false);
    }
  };

  // ==========================
  // HANDLER CETAK / PRINT RESMI (LANDSCAPE PDF)
  // ==========================
  const handlePrintLaporan = () => {
    const bulanUpper = (NAMA_BULAN_ID[selectedMonth] || '').toUpperCase();
    const tglCetakTeks = formatTanggalPanjangIndo(ttdConfig.tanggalCetak);

    let titleLine1 = '';
    let periodLine = '';
    let tableHtml = '';

    if (reportType === 'tempat') {
      if (periodeMode === 'bulanan') {
        titleLine1 = 'REKAPITULASI DATA PEMAKAIAN FASILITAS';
        periodLine = `BULAN ${bulanUpper} ${selectedYear}`;
        let lastDate = '';
        const bodyRows = tempatBulananRows.map((r, i) => {
          const showDate = r.tanggalBayar !== lastDate;
          lastDate = r.tanggalBayar;
          return `
            <tr>
              <td class="c">${i + 1}</td>
              <td class="c">${showDate ? formatTanggalShortIndo(r.tanggalBayar) : ''}</td>
              <td class="l">${r.namaInstansi}</td>
              <td class="c">${formatTanggalShortIndo(r.tanggalPemakaian)}</td>
              <td class="c">${r.panggung > 0 ? r.panggung : ''}</td>
              <td class="c">${r.auditorium > 0 ? r.auditorium : ''}</td>
              <td class="c">${r.lahanM2 > 0 ? formatRp(r.lahanM2) : ''}</td>
              <td class="c">${r.wireles > 0 ? r.wireles : ''}</td>
              <td class="l">${r.lainLain || ''}</td>
              <td class="r">${formatRp(r.pendapatan)}</td>
              <td class="l">${r.keterangan || ''}</td>
            </tr>`;
        }).join('');

        tableHtml = `
          <table>
            <thead>
              <tr>
                <th style="width:32px">No</th>
                <th style="width:85px">Tanggal Bayar<br/>( Transfer )</th>
                <th>Nama / Instansi</th>
                <th style="width:85px">Tanggal<br/>Pemakaian</th>
                <th style="width:62px">Panggung</th>
                <th style="width:74px">Gedung<br/>Auditorium</th>
                <th style="width:62px">Lahan<br/>M2</th>
                <th style="width:55px">Wireles</th>
                <th style="width:105px">Lain - Lain</th>
                <th style="width:105px">Pendapatan<br/>( Rp )</th>
                <th style="width:130px">Keterangan</th>
              </tr>
            </thead>
            <tbody>
              ${bodyRows || `<tr><td colspan="11" class="c" style="padding:14px;color:#64748b;">Belum ada data pada bulan ${bulanUpper} ${selectedYear}</td></tr>`}
              <tr class="total-row">
                <td colspan="2"></td>
                <td colspan="2" class="c">Jumlah</td>
                <td class="c">${formatRp(tempatSummary.totalPanggung)}</td>
                <td class="c">${formatRp(tempatSummary.totalAuditorium)}</td>
                <td class="c">${formatRp(tempatSummary.totalLahan)}</td>
                <td class="c">${formatRp(tempatSummary.totalWireles)}</td>
                <td></td>
                <td class="r">${formatRp(tempatSummary.totalPendapatan)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>`;
      } else {
        titleLine1 = 'REKAPITULASI DATA PEMAKAIAN FASILITAS/SARANA';
        periodLine = `TAHUN ${selectedYear}`;
        const rowsHtml = tempatTahunan.monthly.map((m) => `
          <tr>
            <td class="c">${m.no}</td>
            <td class="l">${m.bulan}</td>
            <td class="c">${m.panggungJml || ''}</td><td class="r">${m.panggungRp ? formatRp(m.panggungRp) : '-'}</td>
            <td class="c">${m.lahanJml || ''}</td><td class="r">${m.lahanRp ? formatRp(m.lahanRp) : '-'}</td>
            <td class="c">${m.wirelesJml || ''}</td><td class="r">${m.wirelesRp ? formatRp(m.wirelesRp) : '-'}</td>
            <td class="c">${m.auditoriumJml || ''}</td><td class="r">${m.auditoriumRp ? formatRp(m.auditoriumRp) : '-'}</td>
            <td class="c">${m.soundJml || ''}</td><td class="r">${m.soundRp ? formatRp(m.soundRp) : '-'}</td>
            <td class="c">${m.preWedJml || ''}</td><td class="r">${m.preWedRp ? formatRp(m.preWedRp) : '-'}</td>
            <td class="c">${m.programTvJml || ''}</td><td class="r">${m.programTvRp ? formatRp(m.programTvRp) : '-'}</td>
            <td class="c">${m.filmIklanJml || ''}</td><td class="r">${m.filmIklanRp ? formatRp(m.filmIklanRp) : '-'}</td>
            <td class="r"><b>${m.totalRp ? formatRp(m.totalRp) : '-'}</b></td>
          </tr>`).join('');
        const sum = (k) => tempatTahunan.monthly.reduce((a, b) => a + (b[k] || 0), 0);
        tableHtml = `
          <table class="compact">
            <thead>
              <tr>
                <th rowspan="2">NO</th><th rowspan="2">BULAN</th>
                <th colspan="2">PANGGUNG</th><th colspan="2">LAHAN</th>
                <th colspan="2">WIRELES</th><th colspan="2">AUDITORIUM</th>
                <th colspan="2">SOUND SYSTEM</th><th colspan="2">PRE WEDING</th>
                <th colspan="2">PROGRAM TV</th><th colspan="2">FILM / LAINNYA</th>
                <th rowspan="2">TOTAL (Rp)</th>
              </tr>
              <tr>
                <th>JML</th><th>Rp</th><th>M2</th><th>Rp</th>
                <th>UNIT</th><th>Rp</th><th>JML</th><th>Rp</th>
                <th>JML</th><th>Rp</th><th>JML</th><th>Rp</th>
                <th>JML</th><th>Rp</th><th>JML</th><th>Rp</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="total-row">
                <td colspan="2" class="c">TOTAL</td>
                <td class="c">${formatRp(sum('panggungJml'))}</td><td class="r">${formatRp(sum('panggungRp'))}</td>
                <td class="c">${formatRp(sum('lahanJml'))}</td><td class="r">${formatRp(sum('lahanRp'))}</td>
                <td class="c">${formatRp(sum('wirelesJml'))}</td><td class="r">${formatRp(sum('wirelesRp'))}</td>
                <td class="c">${formatRp(sum('auditoriumJml'))}</td><td class="r">${formatRp(sum('auditoriumRp'))}</td>
                <td class="c">${formatRp(sum('soundJml'))}</td><td class="r">${formatRp(sum('soundRp'))}</td>
                <td class="c">${formatRp(sum('preWedJml'))}</td><td class="r">${formatRp(sum('preWedRp'))}</td>
                <td class="c">${formatRp(sum('programTvJml'))}</td><td class="r">${formatRp(sum('programTvRp'))}</td>
                <td class="c">${formatRp(sum('filmIklanJml'))}</td><td class="r">${formatRp(sum('filmIklanRp'))}</td>
                <td class="r">${formatRp(sum('totalRp'))}</td>
              </tr>
            </tbody>
          </table>`;
      }
    } else {
      if (periodeMode === 'bulanan') {
        titleLine1 = 'REKAPITULASI DATA EVENT PROMO SAMPLING / SELLING';
        periodLine = `BULAN ${bulanUpper} ${selectedYear}`;
        let lastDate = '';
        const bodyRows = promoBulananRows.map((r, i) => {
          const showDate = r.tanggalTransfer !== lastDate;
          lastDate = r.tanggalTransfer;
          return `
            <tr>
              <td class="c">${i + 1}</td>
              <td class="c">${showDate ? formatTanggalShortIndo(r.tanggalTransfer) : ''}</td>
              <td class="l">${r.namaPerusahaan}</td>
              <td class="l">${r.namaProduk}</td>
              <td class="l">${r.tanggalEvent}</td>
              <td class="c">${r.jumlahHari}</td>
              <td class="c">${r.jumlahTitik}</td>
              <td class="c">${r.jumlahBanner > 0 ? r.jumlahBanner : ''}</td>
              <td class="c">${r.jumlahSpanduk > 0 ? r.jumlahSpanduk : ''}</td>
              <td class="r">${formatRp(r.harga)}</td>
              <td class="c">${r.ket || ''}</td>
            </tr>`;
        }).join('');

        tableHtml = `
          <table>
            <thead>
              <tr>
                <th style="width:30px">No</th>
                <th style="width:82px">Tanggal<br/>Transfer</th>
                <th>Nama Perusahaan</th>
                <th>Nama Produk</th>
                <th>Tanggal Event</th>
                <th style="width:52px">Jumlah<br/>hari</th>
                <th style="width:52px">Jumlah<br/>titik</th>
                <th style="width:68px">Banner/<br/>Umbul2</th>
                <th style="width:60px">Spanduk</th>
                <th style="width:105px">Harga (Rp)</th>
                <th style="width:85px">Ket</th>
              </tr>
            </thead>
            <tbody>
              ${bodyRows || `<tr><td colspan="11" class="c" style="padding:14px;color:#64748b;">Belum ada data event promo pada bulan ${bulanUpper} ${selectedYear}</td></tr>`}
              <tr class="total-row">
                <td colspan="2"></td>
                <td colspan="3" class="c">JUMLAH</td>
                <td class="c">${formatRp(promoSummary.totalHari)}</td>
                <td class="c">${formatRp(promoSummary.totalTitik)}</td>
                <td class="c">${formatRp(promoSummary.totalBanner)}</td>
                <td class="c">${formatRp(promoSummary.totalSpanduk)}</td>
                <td class="r">${formatRp(promoSummary.totalPendapatan)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>`;
      } else {
        titleLine1 = 'REKAPITULASI DATA PROMO SAMPLING / SELLING';
        periodLine = `TAHUN ${selectedYear}`;
        const rowsHtml = promoTahunan.monthly.map((m) => `
          <tr>
            <td class="c">${m.no}</td>
            <td class="l">${m.bulan}</td>
            <td class="c">${m.eventTitik || ''}</td><td class="r">${m.eventRp ? formatRp(m.eventRp) : '-'}</td>
            <td class="c">${m.bannerUnit || ''}</td><td class="r">${m.bannerRp ? formatRp(m.bannerRp) : '-'}</td>
            <td class="c">${m.spandukUnit || ''}</td><td class="r">${m.spandukRp ? formatRp(m.spandukRp) : '-'}</td>
            <td class="r"><b>${m.totalRp ? formatRp(m.totalRp) : '-'}</b></td>
            <td class="c">${m.jumlahTransaksi > 0 ? `${m.jumlahTransaksi} Event` : ''}</td>
          </tr>`).join('');
        const sum = (k) => promoTahunan.monthly.reduce((a, b) => a + (b[k] || 0), 0);
        tableHtml = `
          <table>
            <thead>
              <tr>
                <th rowspan="2">No</th><th rowspan="2">BULAN</th>
                <th colspan="2">EVENT PROMO</th>
                <th colspan="2">PENEMPATAN BANNER/UMBUL2</th>
                <th colspan="2">PENEMPATAN SPANDUK</th>
                <th rowspan="2">TOTAL ( RP )</th>
                <th rowspan="2">KETERANGAN</th>
              </tr>
              <tr>
                <th>TITIK</th><th>( RP )</th>
                <th>UNIT</th><th>( RP )</th>
                <th>UNIT</th><th>( RP )</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="total-row">
                <td colspan="2" class="c">JUMLAH</td>
                <td class="c">${formatRp(sum('eventTitik'))}</td><td class="r">${formatRp(sum('eventRp'))}</td>
                <td class="c">${formatRp(sum('bannerUnit'))}</td><td class="r">${formatRp(sum('bannerRp'))}</td>
                <td class="c">${formatRp(sum('spandukUnit'))}</td><td class="r">${formatRp(sum('spandukRp'))}</td>
                <td class="r">${formatRp(sum('totalRp'))}</td>
                <td></td>
              </tr>
            </tbody>
          </table>`;
      }
    }

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${titleLine1} - ${periodLine}</title>
  <style>
    @page { size: landscape; margin: 10mm 10mm 10mm 10mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; padding: 0; font-size: 10pt; }
    .kop { text-align: center; margin-bottom: 12px; line-height: 1.35; }
    .kop h1 { margin: 0; font-size: 13pt; font-weight: bold; }
    .kop p { margin: 0; font-size: 11pt; }
    .kop .periode { font-weight: bold; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
    table.compact { font-size: 8pt; }
    th, td { border: 1px solid #000; padding: 4px 6px; vertical-align: middle; }
    th { background: #f1f5f9; font-weight: bold; text-align: center; }
    .c { text-align: center; }
    .l { text-align: left; }
    .r { text-align: right; white-space: nowrap; }
    .total-row td { font-weight: bold; background: #ecfdf5; }
    .ttd-wrap { display: flex; justify-content: space-between; margin-top: 24px; page-break-inside: avoid; font-size: 10pt; }
    .ttd-box { width: 40%; text-align: center; line-height: 1.35; }
    .ttd-space { height: 58px; }
    .ttd-name { font-weight: bold; }
    @media print {
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="kop">
    <h1>${titleLine1}</h1>
    <p>UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</p>
    <p>DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</p>
    <p class="periode">${periodLine}</p>
  </div>
  ${tableHtml}
  <div class="ttd-wrap">
    <div class="ttd-box">
      <div style="height:18px"></div>
      <div>Mengetahui,</div>
      <div>${ttdConfig.jabatanMengetahui1}</div>
      <div>${ttdConfig.jabatanMengetahui2}</div>
      <div>${ttdConfig.jabatanMengetahui3}</div>
      <div>${ttdConfig.jabatanMengetahui4}</div>
      <div class="ttd-space"></div>
      <div class="ttd-name">${ttdConfig.namaMengetahui}</div>
      <div>${ttdConfig.nipMengetahui}</div>
    </div>
    <div class="ttd-box">
      <div>${ttdConfig.kota}, ${tglCetakTeks}</div>
      <div style="height:18px"></div>
      <div>${ttdConfig.jabatanPelapor}</div>
      <div style="height:48px"></div>
      <div class="ttd-space"></div>
      <div class="ttd-name">${ttdConfig.namaPelapor}</div>
      <div>${ttdConfig.nipPelapor}</div>
    </div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=1100,height=750');
    if (!win) {
      notify('Pop-up diblokir browser. Izinkan pop-up untuk mencetak laporan.', 'error');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const isLoadingData = (reportType === 'tempat' && loadingSewa) || (reportType === 'promo' && loadingPromo);

  return (
    <div className="max-w-7xl mx-auto pb-28 lg:pb-12 pt-4 space-y-6">
      {localToast && !showToast && (
        <div className={`fixed top-5 right-5 z-[9999] px-4 py-3 rounded-2xl shadow-xl border text-xs font-extrabold flex items-center gap-2 ${
          localToast.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-800'
            : 'bg-emerald-800 border-emerald-700 text-white'
        }`}>
          <CheckCircle2 size={16} className={localToast.type === 'error' ? 'text-rose-500' : 'text-amber-300'} />
          <span>{localToast.msg}</span>
        </div>
      )}
      {/* Header Utama */}
      <div className="bg-gradient-to-r from-[#022c22] via-[#043e30] to-[#011a14] rounded-3xl p-6 md:p-8 text-white shadow-2xl relative overflow-hidden border border-emerald-700/30">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-3">
            {showBackButton && onBack && (
              <button
                type="button"
                onClick={onBack}
                className="mt-1 p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-2xl transition-all shrink-0 cursor-pointer"
                title="Kembali"
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-md rounded-full text-[10px] font-black uppercase tracking-widest text-amber-300 mb-3 border border-amber-400/20">
                <FileSpreadsheet size={13} />
                <span>Format Resmi UP Taman Margasatwa Ragunan</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-black tracking-tight">
                Laporan Rekap Pemakaian Tempat & Promo
              </h1>
              <p className="text-xs md:text-sm text-emerald-200/80 mt-1.5 max-w-2xl leading-relaxed">
                Otomatis menyusun rekap bulanan dan tahunan sesuai format Excel resmi Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta, lengkap dengan formula jumlah dan blok tanda tangan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrintLaporan}
              disabled={isLoadingData}
              className="flex items-center justify-center gap-2 px-5 py-3.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-2xl font-extrabold text-xs transition-all cursor-pointer disabled:opacity-50"
            >
              <Printer size={16} />
              <span>Cetak / PDF</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={isDownloading || isLoadingData}
              className="flex items-center justify-center gap-2 px-6 py-3.5 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 active:scale-[0.98] text-emerald-950 rounded-2xl font-black text-xs shadow-lg shadow-amber-950/30 transition-all cursor-pointer disabled:opacity-50"
            >
              {isDownloading ? <Loader2 size={16} className="animate-spin" /> : <DownloadCloud size={16} />}
              <span>
                {isDownloading
                  ? 'Menyusun Excel...'
                  : `Download Excel (${periodeMode === 'tahunan' ? `Full ${selectedYear}` : `${NAMA_BULAN_ID[selectedMonth]} ${selectedYear}`})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Switcher Jenis Laporan + Filter Periode */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-100 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Tab Jenis Laporan */}
          <div className="inline-flex bg-slate-100 p-1.5 rounded-2xl gap-1.5 w-full md:w-auto">
            <button
              type="button"
              onClick={() => {
                setReportType('tempat');
                setSearchQuery('');
              }}
              className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                reportType === 'tempat'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-emerald-900 hover:bg-white/60'
              }`}
            >
              <Building2 size={15} />
              <span>Rekap Pemakaian Tempat</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReportType('promo');
                setSearchQuery('');
              }}
              className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                reportType === 'promo'
                  ? 'bg-amber-500 text-emerald-950 shadow-sm'
                  : 'text-slate-600 hover:text-amber-800 hover:bg-white/60'
              }`}
            >
              <Tag size={15} />
              <span>Rekap Promo (Sampling / Selling)</span>
            </button>
          </div>

          {/* Mode Bulanan / Tahunan */}
          <div className="inline-flex bg-slate-100 p-1.5 rounded-2xl gap-1.5">
            <button
              type="button"
              onClick={() => setPeriodeMode('bulanan')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                periodeMode === 'bulanan'
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-slate-500 hover:text-emerald-900'
              }`}
            >
              <Calendar size={13} />
              <span>Laporan Bulanan</span>
            </button>
            <button
              type="button"
              onClick={() => setPeriodeMode('tahunan')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                periodeMode === 'tahunan'
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-slate-500 hover:text-emerald-900'
              }`}
            >
              <Layers size={13} />
              <span>Rekap Tahunan (12 Bln)</span>
            </button>
          </div>
        </div>

        {/* Filter Baris ke-2: Bulan, Tahun, Pencarian, Pengaturan TTD */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-4 border-t border-slate-100 items-end">
          {periodeMode === 'bulanan' && (
            <div className="lg:col-span-3">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Bulan (Berdasarkan Tgl Transfer)
              </label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-emerald-950 outline-none focus:bg-white focus:border-emerald-600 cursor-pointer"
              >
                {NAMA_BULAN_ID.map((nama, idx) => (
                  <option key={nama} value={idx}>
                    {nama}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={periodeMode === 'bulanan' ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
              Tahun Laporan
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-emerald-950 outline-none focus:bg-white focus:border-emerald-600 cursor-pointer"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          {periodeMode === 'bulanan' ? (
            <div className="lg:col-span-4">
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                Cari di Pratinjau Tabel
              </label>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={reportType === 'tempat' ? 'Cari nama instansi, lokasi...' : 'Cari nama perusahaan, produk...'}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:border-emerald-600"
                />
              </div>
            </div>
          ) : (
            <div className="lg:col-span-6">
              <div className="px-4 py-2.5 bg-emerald-50/70 border border-emerald-200/70 rounded-xl text-[11px] font-bold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                <span>
                  Download Excel mode tahunan otomatis membuat <strong>12 sheet bulanan + 1 sheet Rekap {selectedYear}</strong> persis format resmi.
                </span>
              </div>
            </div>
          )}

          <div className="lg:col-span-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTtdSettings((prev) => !prev)}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                showTtdSettings
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>Pejabat TTD</span>
              {showTtdSettings ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
            {((reportType === 'promo' && !Array.isArray(initialPromoList)) ||
              (reportType === 'tempat' && !Array.isArray(sewaList))) && (
              <button
                type="button"
                onClick={() => (reportType === 'promo' ? fetchPromoIfNeeded(true) : fetchSewaIfNeeded(true))}
                className="p-2.5 bg-slate-50 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200 rounded-xl transition-all cursor-pointer"
                title="Muat ulang data dari server"
              >
                <RefreshCw size={15} className={isLoadingData ? 'animate-spin' : ''} />
              </button>
            )}
          </div>
        </div>

        {/* Panel Pengaturan Tanda Tangan (Collapsible) */}
        {showTtdSettings && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-4 animate-fade-in">
            <div className="space-y-2.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">Tanggal & Tempat Cetak</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={ttdConfig.kota}
                  onChange={(e) => setTtdConfig({ ...ttdConfig, kota: e.target.value })}
                  placeholder="Kota"
                  className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                />
                <input
                  type="date"
                  value={ttdConfig.tanggalCetak}
                  onChange={(e) => setTtdConfig({ ...ttdConfig, tanggalCetak: e.target.value })}
                  className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">Pejabat Mengetahui (Kiri)</p>
              <input
                type="text"
                value={ttdConfig.jabatanMengetahui1}
                onChange={(e) => setTtdConfig({ ...ttdConfig, jabatanMengetahui1: e.target.value })}
                placeholder="Jabatan"
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                value={ttdConfig.namaMengetahui}
                onChange={(e) => setTtdConfig({ ...ttdConfig, namaMengetahui: e.target.value })}
                placeholder="Nama Pejabat"
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                value={ttdConfig.nipMengetahui}
                onChange={(e) => setTtdConfig({ ...ttdConfig, nipMengetahui: e.target.value })}
                placeholder="NIP"
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800">Pelapor (Kanan)</p>
              <input
                type="text"
                value={ttdConfig.jabatanPelapor}
                onChange={(e) => setTtdConfig({ ...ttdConfig, jabatanPelapor: e.target.value })}
                placeholder="Pelapor,"
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                value={ttdConfig.namaPelapor}
                onChange={(e) => setTtdConfig({ ...ttdConfig, namaPelapor: e.target.value })}
                placeholder="Nama Pelapor"
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-emerald-500"
              />
              <input
                type="text"
                value={ttdConfig.nipPelapor}
                onChange={(e) => setTtdConfig({ ...ttdConfig, nipPelapor: e.target.value })}
                placeholder="NIP Pelapor"
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        )}

        {/* KPI Cards Ringkasan */}
        {reportType === 'tempat' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Transaksi</span>
              <span className="text-xl font-black text-emerald-950 mt-1 block">{tempatSummary.totalTransaksi}</span>
            </div>
            <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-100">
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">Panggung / Aula</span>
              <span className="text-xl font-black text-emerald-800 mt-1 block">
                {tempatSummary.totalPanggung} <span className="text-xs font-bold text-emerald-600">/ {tempatSummary.totalAuditorium}</span>
              </span>
            </div>
            <div className="bg-teal-50/70 p-4 rounded-2xl border border-teal-100">
              <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider block">Total Lahan</span>
              <span className="text-xl font-black text-teal-800 mt-1 block">{formatRp(tempatSummary.totalLahan)} <span className="text-xs">m²</span></span>
            </div>
            <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-100">
              <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Wireles / Listrik</span>
              <span className="text-xl font-black text-amber-800 mt-1 block">{tempatSummary.totalWireles} <span className="text-xs">Unit</span></span>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-gradient-to-br from-emerald-700 to-teal-800 p-4 rounded-2xl text-white shadow-sm">
              <span className="text-[10px] font-bold text-emerald-200 uppercase tracking-wider block">Total Pendapatan</span>
              <span className="text-base md:text-lg font-black mt-1 block truncate">Rp {formatRp(tempatSummary.totalPendapatan)}</span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2">
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Event</span>
              <span className="text-xl font-black text-emerald-950 mt-1 block">{promoSummary.totalEvent}</span>
            </div>
            <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-100">
              <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Jumlah Hari</span>
              <span className="text-xl font-black text-amber-900 mt-1 block">{formatRp(promoSummary.totalHari)} <span className="text-xs">Hari</span></span>
            </div>
            <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-100">
              <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">Jumlah Titik</span>
              <span className="text-xl font-black text-emerald-800 mt-1 block">{formatRp(promoSummary.totalTitik)} <span className="text-xs">Titik</span></span>
            </div>
            <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-100">
              <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block">Banner / Spanduk</span>
              <span className="text-xl font-black text-blue-800 mt-1 block">
                {promoSummary.totalBanner} <span className="text-xs font-bold text-blue-500">/ {promoSummary.totalSpanduk}</span>
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-gradient-to-br from-amber-500 to-orange-500 p-4 rounded-2xl text-white shadow-sm">
              <span className="text-[10px] font-bold text-amber-100 uppercase tracking-wider block">Total Pendapatan</span>
              <span className="text-base md:text-lg font-black mt-1 block truncate">Rp {formatRp(promoSummary.totalPendapatan)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Pratinjau Tabel Laporan Resmi */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-100 shadow-sm">
        <div className="text-center mb-5 pb-4 border-b border-slate-100">
          <h2 className="text-sm md:text-base font-black text-emerald-950 uppercase tracking-wide">
            {reportType === 'tempat'
              ? periodeMode === 'bulanan'
                ? 'REKAPITULASI DATA PEMAKAIAN FASILITAS'
                : 'REKAPITULASI DATA PEMAKAIAN FASILITAS/SARANA'
              : 'REKAPITULASI DATA EVENT PROMO SAMPLING / SELLING'}
          </h2>
          <p className="text-[11px] font-bold text-slate-500 uppercase">
            UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN • DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA
          </p>
          <span className="inline-block mt-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-black uppercase">
            {periodeMode === 'bulanan'
              ? `BULAN ${(NAMA_BULAN_ID[selectedMonth] || '').toUpperCase()} ${selectedYear}`
              : `TAHUN ${selectedYear}`}
          </span>
        </div>

        {isLoadingData ? (
          <div className="flex flex-col items-center justify-center py-16 text-emerald-700 gap-2">
            <Loader2 size={32} className="animate-spin" />
            <span className="text-xs font-bold">Memuat data laporan...</span>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            {/* TABEL 1A: TEMPAT BULANAN */}
            {reportType === 'tempat' && periodeMode === 'bulanan' && (
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-[10px] font-black uppercase border-b border-slate-300">
                    <th className="py-3 px-2.5 text-center border-r border-slate-200">No</th>
                    <th className="py-3 px-3 text-center border-r border-slate-200">Tgl Bayar (Transfer)</th>
                    <th className="py-3 px-3 border-r border-slate-200">Nama / Instansi</th>
                    <th className="py-3 px-3 text-center border-r border-slate-200">Tgl Pemakaian</th>
                    <th className="py-3 px-2.5 text-center border-r border-slate-200">Panggung</th>
                    <th className="py-3 px-2.5 text-center border-r border-slate-200">Auditorium</th>
                    <th className="py-3 px-2.5 text-center border-r border-slate-200">Lahan M²</th>
                    <th className="py-3 px-2.5 text-center border-r border-slate-200">Wireles</th>
                    <th className="py-3 px-3 border-r border-slate-200">Lain - Lain</th>
                    <th className="py-3 px-3 text-right border-r border-slate-200">Pendapatan (Rp)</th>
                    <th className="py-3 px-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {tempatBulananRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-14 text-center text-slate-400 font-semibold">
                        Belum ada data pembayaran pemakaian tempat pada bulan {NAMA_BULAN_ID[selectedMonth]} {selectedYear}.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {(() => {
                        let lastDate = '';
                        return tempatBulananRows.map((r, idx) => {
                          const showDate = r.tanggalBayar !== lastDate;
                          lastDate = r.tanggalBayar;
                          return (
                            <tr key={r.id || idx} className="hover:bg-emerald-50/40 transition-colors">
                              <td className="py-2 px-2.5 text-center text-slate-400 font-bold border-r border-slate-100">{idx + 1}</td>
                              <td className="py-2 px-3 text-center font-mono font-bold text-emerald-900 border-r border-slate-100">
                                {showDate ? formatTanggalShortIndo(r.tanggalBayar) : ''}
                              </td>
                              <td className="py-2 px-3 font-bold text-slate-900 border-r border-slate-100 max-w-[240px] truncate" title={r.namaInstansi}>
                                {r.namaInstansi}
                              </td>
                              <td className="py-2 px-3 text-center font-mono text-slate-600 border-r border-slate-100">
                                {formatTanggalShortIndo(r.tanggalPemakaian)}
                              </td>
                              <td className="py-2 px-2.5 text-center font-bold border-r border-slate-100">{r.panggung > 0 ? r.panggung : ''}</td>
                              <td className="py-2 px-2.5 text-center font-bold border-r border-slate-100">{r.auditorium > 0 ? r.auditorium : ''}</td>
                              <td className="py-2 px-2.5 text-center font-bold text-teal-700 border-r border-slate-100">{r.lahanM2 > 0 ? formatRp(r.lahanM2) : ''}</td>
                              <td className="py-2 px-2.5 text-center font-bold text-amber-700 border-r border-slate-100">{r.wireles > 0 ? r.wireles : ''}</td>
                              <td className="py-2 px-3 text-indigo-700 font-semibold border-r border-slate-100">{r.lainLain || ''}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 border-r border-slate-100">{formatRp(r.pendapatan)}</td>
                              <td className="py-2 px-3 text-slate-600 max-w-[200px] truncate" title={r.keterangan}>{r.keterangan}</td>
                            </tr>
                          );
                        });
                      })()}
                      <tr className="bg-emerald-50 font-black text-emerald-950 border-t-2 border-emerald-300">
                        <td colSpan={2} className="py-2.5 px-3 border-r border-emerald-200" />
                        <td colSpan={2} className="py-2.5 px-3 text-center uppercase border-r border-emerald-200">Jumlah</td>
                        <td className="py-2.5 px-2.5 text-center border-r border-emerald-200">{formatRp(tempatSummary.totalPanggung)}</td>
                        <td className="py-2.5 px-2.5 text-center border-r border-emerald-200">{formatRp(tempatSummary.totalAuditorium)}</td>
                        <td className="py-2.5 px-2.5 text-center border-r border-emerald-200">{formatRp(tempatSummary.totalLahan)}</td>
                        <td className="py-2.5 px-2.5 text-center border-r border-emerald-200">{formatRp(tempatSummary.totalWireles)}</td>
                        <td className="py-2.5 px-3 border-r border-emerald-200" />
                        <td className="py-2.5 px-3 text-right font-mono border-r border-emerald-200">{formatRp(tempatSummary.totalPendapatan)}</td>
                        <td className="py-2.5 px-3" />
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            )}

            {/* TABEL 1B: TEMPAT TAHUNAN */}
            {reportType === 'tempat' && periodeMode === 'tahunan' && (
              <table className="w-full text-left text-[11px] border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-[9.5px] font-black uppercase border-b border-slate-300">
                    <th rowSpan={2} className="py-2 px-2 text-center border-r border-slate-200">No</th>
                    <th rowSpan={2} className="py-2 px-3 border-r border-slate-200">Bulan</th>
                    <th colSpan={2} className="py-1.5 px-2 text-center border-r border-slate-200 border-b">Panggung</th>
                    <th colSpan={2} className="py-1.5 px-2 text-center border-r border-slate-200 border-b">Lahan</th>
                    <th colSpan={2} className="py-1.5 px-2 text-center border-r border-slate-200 border-b">Wireles</th>
                    <th colSpan={2} className="py-1.5 px-2 text-center border-r border-slate-200 border-b">Auditorium</th>
                    <th colSpan={2} className="py-1.5 px-2 text-center border-r border-slate-200 border-b">Kegiatan / Lainnya</th>
                    <th rowSpan={2} className="py-2 px-3 text-right">Total (Rp)</th>
                  </tr>
                  <tr className="bg-slate-50 text-slate-500 text-[9px] font-black uppercase border-b border-slate-300">
                    <th className="py-1.5 px-2 text-center border-r border-slate-200">Jml</th>
                    <th className="py-1.5 px-2 text-right border-r border-slate-200">Rp</th>
                    <th className="py-1.5 px-2 text-center border-r border-slate-200">M²</th>
                    <th className="py-1.5 px-2 text-right border-r border-slate-200">Rp</th>
                    <th className="py-1.5 px-2 text-center border-r border-slate-200">Unit</th>
                    <th className="py-1.5 px-2 text-right border-r border-slate-200">Rp</th>
                    <th className="py-1.5 px-2 text-center border-r border-slate-200">Jml</th>
                    <th className="py-1.5 px-2 text-right border-r border-slate-200">Rp</th>
                    <th className="py-1.5 px-2 text-center border-r border-slate-200">Jml</th>
                    <th className="py-1.5 px-2 text-right border-r border-slate-200">Rp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tempatTahunan.monthly.map((m) => {
                    const lainJml = m.soundJml + m.preWedJml + m.programTvJml + m.filmIklanJml;
                    const lainRp = m.soundRp + m.preWedRp + m.programTvRp + m.filmIklanRp;
                    return (
                      <tr
                        key={m.bulan}
                        onClick={() => {
                          setSelectedMonth(m.monthIndex);
                          setPeriodeMode('bulanan');
                        }}
                        className="hover:bg-emerald-50/50 cursor-pointer transition-colors"
                        title={`Klik untuk melihat rincian bulan ${m.bulan}`}
                      >
                        <td className="py-2 px-2 text-center text-slate-400 font-bold border-r border-slate-100">{m.no}</td>
                        <td className="py-2 px-3 font-bold text-emerald-950 border-r border-slate-100">{m.bulan}</td>
                        <td className="py-2 px-2 text-center border-r border-slate-100">{m.panggungJml || '-'}</td>
                        <td className="py-2 px-2 text-right font-mono border-r border-slate-100">{m.panggungRp ? formatRp(m.panggungRp) : '-'}</td>
                        <td className="py-2 px-2 text-center border-r border-slate-100">{m.lahanJml ? formatRp(m.lahanJml) : '-'}</td>
                        <td className="py-2 px-2 text-right font-mono border-r border-slate-100">{m.lahanRp ? formatRp(m.lahanRp) : '-'}</td>
                        <td className="py-2 px-2 text-center border-r border-slate-100">{m.wirelesJml || '-'}</td>
                        <td className="py-2 px-2 text-right font-mono border-r border-slate-100">{m.wirelesRp ? formatRp(m.wirelesRp) : '-'}</td>
                        <td className="py-2 px-2 text-center border-r border-slate-100">{m.auditoriumJml || '-'}</td>
                        <td className="py-2 px-2 text-right font-mono border-r border-slate-100">{m.auditoriumRp ? formatRp(m.auditoriumRp) : '-'}</td>
                        <td className="py-2 px-2 text-center border-r border-slate-100">{lainJml || '-'}</td>
                        <td className="py-2 px-2 text-right font-mono border-r border-slate-100">{lainRp ? formatRp(lainRp) : '-'}</td>
                        <td className="py-2 px-3 text-right font-mono font-black text-emerald-900">{m.totalRp ? formatRp(m.totalRp) : '-'}</td>
                      </tr>
                    );
                  })}
                  <tr className="bg-emerald-50 font-black text-emerald-950 border-t-2 border-emerald-300">
                    <td colSpan={2} className="py-2.5 px-3 text-center uppercase border-r border-emerald-200">TOTAL {selectedYear}</td>
                    <td className="py-2.5 px-2 text-center border-r border-emerald-200">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.panggungJml, 0))}</td>
                    <td className="py-2.5 px-2 text-right font-mono border-r border-emerald-200">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.panggungRp, 0))}</td>
                    <td className="py-2.5 px-2 text-center border-r border-emerald-200">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.lahanJml, 0))}</td>
                    <td className="py-2.5 px-2 text-right font-mono border-r border-emerald-200">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.lahanRp, 0))}</td>
                    <td className="py-2.5 px-2 text-center border-r border-emerald-200">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.wirelesJml, 0))}</td>
                    <td className="py-2.5 px-2 text-right font-mono border-r border-emerald-200">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.wirelesRp, 0))}</td>
                    <td className="py-2.5 px-2 text-center border-r border-emerald-200">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.auditoriumJml, 0))}</td>
                    <td className="py-2.5 px-2 text-right font-mono border-r border-emerald-200">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.auditoriumRp, 0))}</td>
                    <td className="py-2.5 px-2 text-center border-r border-emerald-200">
                      {formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.soundJml + b.preWedJml + b.programTvJml + b.filmIklanJml, 0))}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono border-r border-emerald-200">
                      {formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.soundRp + b.preWedRp + b.programTvRp + b.filmIklanRp, 0))}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{formatRp(tempatTahunan.monthly.reduce((a, b) => a + b.totalRp, 0))}</td>
                  </tr>
                </tbody>
              </table>
            )}

            {/* TABEL 2A: PROMO BULANAN */}
            {reportType === 'promo' && periodeMode === 'bulanan' && (
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-amber-50 text-amber-950 text-[10px] font-black uppercase border-b border-amber-200">
                    <th className="py-3 px-2.5 text-center border-r border-amber-200/70">No</th>
                    <th className="py-3 px-3 text-center border-r border-amber-200/70">Tanggal Transfer</th>
                    <th className="py-3 px-3 border-r border-amber-200/70">Nama Perusahaan</th>
                    <th className="py-3 px-3 border-r border-amber-200/70">Nama Produk</th>
                    <th className="py-3 px-3 border-r border-amber-200/70">Tanggal Event</th>
                    <th className="py-3 px-2.5 text-center border-r border-amber-200/70">Jml Hari</th>
                    <th className="py-3 px-2.5 text-center border-r border-amber-200/70">Jml Titik</th>
                    <th className="py-3 px-2.5 text-center border-r border-amber-200/70">Banner / Umbul2</th>
                    <th className="py-3 px-2.5 text-center border-r border-amber-200/70">Spanduk</th>
                    <th className="py-3 px-3 text-right border-r border-amber-200/70">Harga (Rp)</th>
                    <th className="py-3 px-3 text-center">Ket</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {promoBulananRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-14 text-center text-slate-400 font-semibold">
                        Belum ada data event promo pada bulan {NAMA_BULAN_ID[selectedMonth]} {selectedYear}.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {(() => {
                        let lastDate = '';
                        return promoBulananRows.map((r, idx) => {
                          const showDate = r.tanggalTransfer !== lastDate;
                          lastDate = r.tanggalTransfer;
                          return (
                            <tr key={r.id || idx} className="hover:bg-amber-50/40 transition-colors">
                              <td className="py-2 px-2.5 text-center text-slate-400 font-bold border-r border-slate-100">{idx + 1}</td>
                              <td className="py-2 px-3 text-center font-mono font-bold text-amber-900 border-r border-slate-100">
                                {showDate ? formatTanggalShortIndo(r.tanggalTransfer) : ''}
                              </td>
                              <td className="py-2 px-3 font-bold text-slate-900 border-r border-slate-100 max-w-[220px] truncate" title={r.namaPerusahaan}>
                                {r.namaPerusahaan}
                              </td>
                              <td className="py-2 px-3 text-slate-700 border-r border-slate-100 max-w-[180px] truncate" title={r.namaProduk}>
                                {r.namaProduk}
                              </td>
                              <td className="py-2 px-3 text-slate-600 border-r border-slate-100 max-w-[260px] truncate" title={r.tanggalEvent}>
                                {r.tanggalEvent}
                              </td>
                              <td className="py-2 px-2.5 text-center font-bold border-r border-slate-100">{r.jumlahHari}</td>
                              <td className="py-2 px-2.5 text-center font-bold border-r border-slate-100">{r.jumlahTitik}</td>
                              <td className="py-2 px-2.5 text-center font-bold text-blue-700 border-r border-slate-100">{r.jumlahBanner > 0 ? r.jumlahBanner : ''}</td>
                              <td className="py-2 px-2.5 text-center font-bold text-indigo-700 border-r border-slate-100">{r.jumlahSpanduk > 0 ? r.jumlahSpanduk : ''}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 border-r border-slate-100">{formatRp(r.harga)}</td>
                              <td className="py-2 px-3 text-center text-slate-600 font-semibold">{r.ket || ''}</td>
                            </tr>
                          );
                        });
                      })()}
                      <tr className="bg-amber-50 font-black text-amber-950 border-t-2 border-amber-300">
                        <td colSpan={2} className="py-2.5 px-3 border-r border-amber-200" />
                        <td colSpan={3} className="py-2.5 px-3 text-center uppercase border-r border-amber-200">JUMLAH</td>
                        <td className="py-2.5 px-2.5 text-center border-r border-amber-200">{formatRp(promoSummary.totalHari)}</td>
                        <td className="py-2.5 px-2.5 text-center border-r border-amber-200">{formatRp(promoSummary.totalTitik)}</td>
                        <td className="py-2.5 px-2.5 text-center border-r border-amber-200">{formatRp(promoSummary.totalBanner)}</td>
                        <td className="py-2.5 px-2.5 text-center border-r border-amber-200">{formatRp(promoSummary.totalSpanduk)}</td>
                        <td className="py-2.5 px-3 text-right font-mono border-r border-amber-200">{formatRp(promoSummary.totalPendapatan)}</td>
                        <td className="py-2.5 px-3" />
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            )}

            {/* TABEL 2B: PROMO TAHUNAN */}
            {reportType === 'promo' && periodeMode === 'tahunan' && (
              <table className="w-full text-left text-xs border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-amber-50 text-amber-950 text-[10px] font-black uppercase border-b border-amber-200">
                    <th rowSpan={2} className="py-2 px-2.5 text-center border-r border-amber-200">No</th>
                    <th rowSpan={2} className="py-2 px-3 border-r border-amber-200">Bulan</th>
                    <th colSpan={2} className="py-1.5 px-3 text-center border-r border-amber-200 border-b">Event Promo</th>
                    <th colSpan={2} className="py-1.5 px-3 text-center border-r border-amber-200 border-b">Banner / Umbul2</th>
                    <th colSpan={2} className="py-1.5 px-3 text-center border-r border-amber-200 border-b">Spanduk</th>
                    <th rowSpan={2} className="py-2 px-3 text-right border-r border-amber-200">Total (Rp)</th>
                    <th rowSpan={2} className="py-2 px-3 text-center">Keterangan</th>
                  </tr>
                  <tr className="bg-amber-50/50 text-amber-800 text-[9.5px] font-black uppercase border-b border-amber-200">
                    <th className="py-1.5 px-2 text-center border-r border-amber-200">Titik</th>
                    <th className="py-1.5 px-2 text-right border-r border-amber-200">( Rp )</th>
                    <th className="py-1.5 px-2 text-center border-r border-amber-200">Unit</th>
                    <th className="py-1.5 px-2 text-right border-r border-amber-200">( Rp )</th>
                    <th className="py-1.5 px-2 text-center border-r border-amber-200">Unit</th>
                    <th className="py-1.5 px-2 text-right border-r border-amber-200">( Rp )</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {promoTahunan.monthly.map((m) => (
                    <tr
                      key={m.bulan}
                      onClick={() => {
                        setSelectedMonth(m.monthIndex);
                        setPeriodeMode('bulanan');
                      }}
                      className="hover:bg-amber-50/40 cursor-pointer transition-colors"
                      title={`Klik untuk melihat rincian promo bulan ${m.bulan}`}
                    >
                      <td className="py-2 px-2.5 text-center text-slate-400 font-bold border-r border-slate-100">{m.no}</td>
                      <td className="py-2 px-3 font-bold text-slate-900 border-r border-slate-100">{m.bulan}</td>
                      <td className="py-2 px-2 text-center font-bold border-r border-slate-100">{m.eventTitik || '-'}</td>
                      <td className="py-2 px-2 text-right font-mono border-r border-slate-100">{m.eventRp ? formatRp(m.eventRp) : '-'}</td>
                      <td className="py-2 px-2 text-center font-bold border-r border-slate-100">{m.bannerUnit || '-'}</td>
                      <td className="py-2 px-2 text-right font-mono border-r border-slate-100">{m.bannerRp ? formatRp(m.bannerRp) : '-'}</td>
                      <td className="py-2 px-2 text-center font-bold border-r border-slate-100">{m.spandukUnit || '-'}</td>
                      <td className="py-2 px-2 text-right font-mono border-r border-slate-100">{m.spandukRp ? formatRp(m.spandukRp) : '-'}</td>
                      <td className="py-2 px-3 text-right font-mono font-black text-amber-900 border-r border-slate-100">{m.totalRp ? formatRp(m.totalRp) : '-'}</td>
                      <td className="py-2 px-3 text-center text-slate-500 font-semibold">{m.jumlahTransaksi > 0 ? `${m.jumlahTransaksi} Event` : '-'}</td>
                    </tr>
                  ))}
                  <tr className="bg-amber-50 font-black text-amber-950 border-t-2 border-amber-300">
                    <td colSpan={2} className="py-2.5 px-3 text-center uppercase border-r border-amber-200">JUMLAH {selectedYear}</td>
                    <td className="py-2.5 px-2 text-center border-r border-amber-200">{formatRp(promoTahunan.monthly.reduce((a, b) => a + b.eventTitik, 0))}</td>
                    <td className="py-2.5 px-2 text-right font-mono border-r border-amber-200">{formatRp(promoTahunan.monthly.reduce((a, b) => a + b.eventRp, 0))}</td>
                    <td className="py-2.5 px-2 text-center border-r border-amber-200">{formatRp(promoTahunan.monthly.reduce((a, b) => a + b.bannerUnit, 0))}</td>
                    <td className="py-2.5 px-2 text-right font-mono border-r border-amber-200">{formatRp(promoTahunan.monthly.reduce((a, b) => a + b.bannerRp, 0))}</td>
                    <td className="py-2.5 px-2 text-center border-r border-amber-200">{formatRp(promoTahunan.monthly.reduce((a, b) => a + b.spandukUnit, 0))}</td>
                    <td className="py-2.5 px-2 text-right font-mono border-r border-amber-200">{formatRp(promoTahunan.monthly.reduce((a, b) => a + b.spandukRp, 0))}</td>
                    <td className="py-2.5 px-3 text-right font-mono border-r border-amber-200">{formatRp(promoTahunan.monthly.reduce((a, b) => a + b.totalRp, 0))}</td>
                    <td className="py-2.5 px-3 text-center">{promoTahunan.allRows.length} Event</td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
