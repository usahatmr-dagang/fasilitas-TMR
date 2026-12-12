import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export const NAMA_BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const DEFAULT_TTD_CONFIG = {
  kota: 'Jakarta',
  tanggalCetak: '',
  jabatanMengetahui1: 'Kepala Seksi Pelayanan dan Informasi',
  jabatanMengetahui2: 'Unit Pengelola Taman Margasatwa Ragunan',
  jabatanMengetahui3: 'Dinas Pertamanan dan Hutan Kota',
  jabatanMengetahui4: 'Provinsi DKI Jakarta,',
  namaMengetahui: 'Afriana Pulungan, S.Si., M.AP.',
  nipMengetahui: 'NIP 197304212007012021',
  jabatanPelapor: 'Pelapor,',
  namaPelapor: 'Hermawati',
  nipPelapor: 'NIP 198201262010012015'
};

export const normalizeDateYmd = (dateInput) => {
  if (!dateInput) return '';
  if (typeof dateInput === 'object') {
    if (dateInput instanceof Date && !isNaN(dateInput.getTime())) {
      const y = dateInput.getFullYear();
      const m = String(dateInput.getMonth() + 1).padStart(2, '0');
      const d = String(dateInput.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if (dateInput.seconds !== undefined) {
      const dt = new Date(dateInput.seconds * 1000);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if (typeof dateInput.toDate === 'function') {
      return normalizeDateYmd(dateInput.toDate());
    }
  }
  const s = String(dateInput).trim();
  if (!s || s === '-') return '';
  const isoMatch = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  const parsed = new Date(s.replace(/WIB|WITA|WIT/i, '').trim());
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
};

export const ymdToExcelDate = (ymd) => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

export const formatTanggalShortIndo = (ymd) => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y.slice(-2)}`;
};

export const formatTanggalPanjangIndo = (ymd) => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const now = new Date();
    return `${now.getDate()} ${NAMA_BULAN_ID[now.getMonth()]} ${now.getFullYear()}`;
  }
  const [y, m, d] = ymd.split('-').map(Number);
  return `${d} ${NAMA_BULAN_ID[m - 1] || ''} ${y}`;
};

const formatSingkatLokasi = (rawLokasi) => {
  if (!rawLokasi) return '-';
  return String(rawLokasi)
    .split(',')
    .map((part) => {
      const t = part.trim();
      const upper = t.toUpperCase();
      if (upper === 'PENDOPO TSA 1') return 'TSA 1';
      if (upper === 'PENDOPO TSA 2') return 'TSA 2';
      if (upper === 'PENDOPO TSA 3') return 'TSA 3';
      if (upper === 'PENDOPO TSA 4') return 'TSA 4';
      if (upper === 'GAZEBO') return 'Gazebo';
      if (upper === 'TERAS INFORMASI') return 'Teras Informasi';
      if (upper === 'AULA SERBAGUNA') return 'Aula Serbaguna';
      if (upper.startsWith('LAP ')) return 'Lapangan ' + t.slice(4);
      return t;
    })
    .filter(Boolean)
    .join(' dan ');
};

const parseNominalNumber = (val) => {
  if (typeof val === 'number' && !isNaN(val)) return val;
  if (!val) return 0;
  const cleaned = String(val).replace(/[^0-9-]/g, '');
  return Number(cleaned) || 0;
};

/**
 * Klasifikasikan 1 baris transaksi sewaList menjadi struktur kolom format resmi:
 * REKAP PEMAKAIAN TEMPAT (Panggung, Gedung Auditorium, Lahan M2, Wireles, Lain-Lain, Pendapatan, Keterangan)
 */
const classifySewaRecord = (sewa, { isListrikRow = false, nominalMutasi = 0 }) => {
  const lokasiRaw = String(sewa.lokasi_sewa || '').trim();
  const lokasiUpper = lokasiRaw.toUpperCase();
  const isKegiatan = sewa.kategori_sewa === 'kegiatan';

  // Baris khusus pembayaran listrik / wireles terpisah
  if (isListrikRow) {
    return {
      panggung: 0,
      auditorium: 0,
      lahanM2: 0,
      wireles: 1,
      lainLain: '',
      pendapatan: nominalMutasi || 100000,
      keterangan: `${formatSingkatLokasi(lokasiRaw)} (Wireles)`,
      kategoriTahunan: 'wireles'
    };
  }

  // Baris kegiatan non-tempat (Tagihan Kegiatan: Pre-Wedding, Shooting, Sound System, Program TV, dll)
  if (isKegiatan) {
    const namaKegiatan = String(sewa.kegiatan || sewa.lokasi_sewa || 'Kegiatan Lainnya').trim();
    const kegUpper = namaKegiatan.toUpperCase();
    let kategoriTahunan = 'filmIklan';
    if (kegUpper.includes('SOUND')) kategoriTahunan = 'soundSystem';
    else if (kegUpper.includes('PRE') && kegUpper.includes('WED')) kategoriTahunan = 'preWedding';
    else if (kegUpper.includes('TV') || kegUpper.includes('TELEVISI')) kategoriTahunan = 'programTv';
    else if (kegUpper.includes('FILM') || kegUpper.includes('IKLAN') || kegUpper.includes('SHOOTING')) kategoriTahunan = 'filmIklan';

    const ketExtra = (sewa.keterangan && sewa.keterangan !== '-' && !sewa.keterangan.startsWith('Kegiatan:'))
      ? sewa.keterangan
      : (sewa.catatan && sewa.catatan !== '-' ? sewa.catatan : '');

    return {
      panggung: 0,
      auditorium: 0,
      lahanM2: 0,
      wireles: 0,
      lainLain: namaKegiatan,
      pendapatan: nominalMutasi,
      keterangan: ketExtra || namaKegiatan,
      kategoriTahunan
    };
  }

  // Fasilitas tempat reguler (Pendopo / Gazebo / Teras Informasi / Aula / Lapangan)
  let panggung = 0;
  let auditorium = 0;
  let lahanM2 = 0;
  const hasSeparateListrik = Boolean(sewa.bukti_transfer_listrik || sewa.buktiTransferListrikDocUrl);
  const wireles = (sewa.listrik_tambahan && !hasSeparateListrik) ? 1 : 0;
  let lainLain = '';

  const detailItems = Array.isArray(sewa.detail_lokasi) && sewa.detail_lokasi.length > 0
    ? sewa.detail_lokasi
    : lokasiRaw.split(',').map((name) => ({ nama: name.trim(), luas: null, biaya: null })).filter((x) => x.nama);

  const lapanganCount = detailItems.filter((item) => {
    const n = String(item.nama || '').toUpperCase();
    return n.includes('LAP') || (item.luas && Number(item.luas) > 0);
  }).length;

  detailItems.forEach((item) => {
    const nameUpper = String(item.nama || '').trim().toUpperCase();
    if (!nameUpper) return;

    if (nameUpper.includes('AULA') || nameUpper.includes('AUDITORIUM')) {
      auditorium += 1;
    } else if (nameUpper.includes('LAP') || (item.luas && Number(item.luas) > 0)) {
      const luasVal = Number(item.luas) || (lapanganCount > 0 ? Math.round((Number(sewa.luas_lahan) || 50) / lapanganCount) : (Number(sewa.luas_lahan) || 50));
      lahanM2 += luasVal;
    } else if (nameUpper === 'PENDOPO TSA 1' || nameUpper === 'TSA 1' || nameUpper === 'TSA-1') {
      // Sesuai contoh format resmi (OKtober R10): TSA 1 tarif Rp 500.000 = 2 unit panggung
      panggung += 2;
    } else if (nameUpper === 'GAZEBO' && sewa.is_gazebo_package) {
      // Paket Gazebo Rp 650.000 = 1 Panggung (250rb) + 200 m2 Lahan (400rb)
      panggung += 1;
      lahanM2 += 200;
    } else {
      // Pendopo TSA 2/3/4, Gazebo reguler, Teras Informasi (Rp 250.000 = 1 unit panggung)
      panggung += 1;
    }
  });

  // Fallback jika nama lokasi tidak terdeteksi tetapi luas_lahan terisi
  if (panggung === 0 && auditorium === 0 && lahanM2 === 0 && Number(sewa.luas_lahan) > 0) {
    lahanM2 = Number(sewa.luas_lahan);
  }

  let ket = formatSingkatLokasi(lokasiRaw);
  if (wireles > 0 && !ket.toLowerCase().includes('wireles') && !ket.toLowerCase().includes('listrik')) {
    ket = `${ket} + Wireles`;
  }
  if (sewa.is_gazebo_package) {
    ket = `${ket} (Paket Lahan)`;
  }

  return {
    panggung,
    auditorium,
    lahanM2,
    wireles,
    lainLain,
    pendapatan: nominalMutasi,
    keterangan: ket,
    kategoriTahunan: auditorium > 0 ? 'auditorium' : (lahanM2 > 0 && panggung === 0 ? 'lahan' : 'panggung')
  };
};

/**
 * Mengubah sewaList menjadi baris-baris laporan REKAP PEMAKAIAN TEMPAT
 * Filter berdasarkan Tanggal Bayar (Transfer) sesuai format resmi TMR.
 * @param {Array} sewaList
 * @param {number} year - misal 2026
 * @param {number|null} monthIndex - 0..11 untuk bulanan, null untuk seluruh tahun
 */
export const buildLaporanTempatRows = (sewaList = [], year, monthIndex = null) => {
  const validStatuses = ['Sudah Transfer', 'Lunas', 'Sudah Lunas', 'Menunggu Verifikasi'];
  const rows = [];

  for (const sewa of sewaList) {
    if (!sewa) continue;
    const status = String(sewa.status_pembayaran || '').trim();
    const isPaidOrPending = validStatuses.includes(status);
    const hasBuktiListrik = Boolean(sewa.bukti_transfer_listrik || sewa.buktiTransferListrikDocUrl);

    if (!isPaidOrPending && !hasBuktiListrik) continue;
    if (status === 'Ditutup' || status === 'Batal') continue;

    const rawTotal = parseNominalNumber(sewa.total_biaya);
    const biayaLokasi = (sewa.listrik_tambahan && hasBuktiListrik)
      ? Math.max(0, rawTotal - 100000)
      : rawTotal;

    const tglPemakaian = normalizeDateYmd(sewa.tanggal_sewa);

    // 1. Transaksi utama (Lokasi / Kegiatan)
    if (isPaidOrPending) {
      const tglBayar = normalizeDateYmd(sewa.tanggal_transfer);
      if (tglBayar && /^\d{4}-\d{2}-\d{2}$/.test(tglBayar)) {
        const [y, m] = tglBayar.split('-').map(Number);
        const matchYear = !year || y === Number(year);
        const matchMonth = monthIndex === null || monthIndex === undefined || (m - 1) === Number(monthIndex);
        if (matchYear && matchMonth) {
          const classified = classifySewaRecord(sewa, { isListrikRow: false, nominalMutasi: biayaLokasi });
          rows.push({
            id: `${sewa.docId || sewa.id || sewa.id_sewa}_utama`,
            idSewa: sewa.id_sewa || '-',
            monthIndex: m - 1,
            tanggalBayar: tglBayar,
            namaInstansi: sewa.nama_penyewa || '-',
            tanggalPemakaian: tglPemakaian,
            ...classified
          });
        }
      }
    }

    // 2. Transaksi listrik / wireles terpisah
    if (hasBuktiListrik) {
      const tglBayarListrik = normalizeDateYmd(sewa.tanggal_transfer_listrik || sewa.tanggal_transfer);
      if (tglBayarListrik && /^\d{4}-\d{2}-\d{2}$/.test(tglBayarListrik)) {
        const [y, m] = tglBayarListrik.split('-').map(Number);
        const matchYear = !year || y === Number(year);
        const matchMonth = monthIndex === null || monthIndex === undefined || (m - 1) === Number(monthIndex);
        if (matchYear && matchMonth) {
          const classified = classifySewaRecord(sewa, { isListrikRow: true, nominalMutasi: 100000 });
          rows.push({
            id: `${sewa.docId || sewa.id || sewa.id_sewa}_listrik`,
            idSewa: sewa.id_sewa ? `${sewa.id_sewa}-LST` : '-',
            monthIndex: m - 1,
            tanggalBayar: tglBayarListrik,
            namaInstansi: sewa.nama_penyewa || '-',
            tanggalPemakaian: tglPemakaian,
            ...classified
          });
        }
      }
    }
  }

  rows.sort((a, b) => {
    const cmpDate = (a.tanggalBayar || '').localeCompare(b.tanggalBayar || '');
    if (cmpDate !== 0) return cmpDate;
    return (a.namaInstansi || '').localeCompare(b.namaInstansi || '');
  });

  return rows;
};

/**
 * Ringkasan Tahunan Pemakaian Tempat (12 bulan, cocok dengan sheet REKAP 2026)
 */
export const buildRekapTahunanTempat = (sewaList = [], year) => {
  const allRows = buildLaporanTempatRows(sewaList, year, null);
  const monthly = NAMA_BULAN_ID.map((bulan, idx) => ({
    no: idx + 1,
    bulan,
    monthIndex: idx,
    panggungJml: 0,
    panggungRp: 0,
    lahanJml: 0,
    lahanRp: 0,
    wirelesJml: 0,
    wirelesRp: 0,
    auditoriumJml: 0,
    auditoriumRp: 0,
    soundJml: 0,
    soundRp: 0,
    preWedJml: 0,
    preWedRp: 0,
    programTvJml: 0,
    programTvRp: 0,
    filmIklanJml: 0,
    filmIklanRp: 0,
    totalRp: 0,
    jumlahTransaksi: 0
  }));

  for (const r of allRows) {
    const m = monthly[r.monthIndex];
    if (!m) continue;
    m.jumlahTransaksi += 1;
    m.totalRp += r.pendapatan;

    if (r.lainLain) {
      if (r.kategoriTahunan === 'soundSystem') {
        m.soundJml += 1;
        m.soundRp += r.pendapatan;
      } else if (r.kategoriTahunan === 'preWedding') {
        m.preWedJml += 1;
        m.preWedRp += r.pendapatan;
      } else if (r.kategoriTahunan === 'programTv') {
        m.programTvJml += 1;
        m.programTvRp += r.pendapatan;
      } else {
        m.filmIklanJml += 1;
        m.filmIklanRp += r.pendapatan;
      }
    } else {
      let sisa = r.pendapatan;
      if (r.wireles > 0) {
        const wRp = Math.min(sisa, r.wireles * 100000);
        m.wirelesJml += r.wireles;
        m.wirelesRp += wRp;
        sisa = Math.max(0, sisa - wRp);
      }
      if (r.auditorium > 0) {
        m.auditoriumJml += r.auditorium;
        const aRp = (r.panggung === 0 && r.lahanM2 === 0) ? sisa : Math.min(sisa, r.auditorium * 2000000);
        m.auditoriumRp += aRp;
        sisa = Math.max(0, sisa - aRp);
      }
      if (r.lahanM2 > 0) {
        m.lahanJml += r.lahanM2;
        const lRp = r.panggung === 0 ? sisa : Math.min(sisa, r.lahanM2 * 2000);
        m.lahanRp += lRp;
        sisa = Math.max(0, sisa - lRp);
      }
      if (r.panggung > 0) {
        m.panggungJml += r.panggung;
        m.panggungRp += sisa;
      }
    }
  }

  return { monthly, allRows };
};

/**
 * Mengubah promoList menjadi baris-baris laporan REKAP PROMO (Sampling / Selling)
 */
export const buildLaporanPromoRows = (promoList = [], year, monthIndex = null) => {
  const rows = [];

  for (const p of promoList) {
    if (!p) continue;
    const statusLower = String(p.status || '').trim().toLowerCase();
    if (statusLower === 'batal' || statusLower === 'ditolak') continue;

    const tglTransfer = normalizeDateYmd(p.tanggalTransfer || p.tanggal_transfer || p.createdAt);
    if (!tglTransfer || !/^\d{4}-\d{2}-\d{2}$/.test(tglTransfer)) continue;

    const [y, m] = tglTransfer.split('-').map(Number);
    const matchYear = !year || y === Number(year);
    const matchMonth = monthIndex === null || monthIndex === undefined || (m - 1) === Number(monthIndex);
    if (!matchYear || !matchMonth) continue;

    const jumlahHari = Number(p.jumlahHari) || (Array.isArray(p.selectedDates) && p.selectedDates.length > 0 ? p.selectedDates.length : 1);
    const jumlahTitik = Number(p.jumlahTitik) || Number(p.titik) || 1;
    const jumlahBanner = Number(p.jumlahBanner) || Number(p.banner) || 0;
    const jumlahSpanduk = Number(p.jumlahSpanduk) || Number(p.spanduk) || 0;
    const harga = parseNominalNumber(p.jumlahTransferNumeric || p.jumlahTransfer || p.totalBiaya);

    // Format Tanggal Event
    let tanggalEvent = p.tanggalPromo || p.tanggalEvent || '';
    if (!tanggalEvent && Array.isArray(p.selectedDates) && p.selectedDates.length > 0) {
      tanggalEvent = p.selectedDates
        .map((d) => (typeof d === 'object' ? d.date : d))
        .filter(Boolean)
        .join(', ');
    }

    // Keterangan (PKS / catatan / info variasi titik per hari)
    let ket = String(p.keterangan || p.catatan || '').trim();
    if (!ket && p.pksDriveUrl) {
      ket = 'PKS';
    }

    // Hitung akumulasi hari x titik untuk Rekap Tahunan (EVENT PROMO TITIK)
    const bannerSpandukRp = (jumlahBanner + jumlahSpanduk) * 100000;
    const eventRp = Math.max(0, harga - bannerSpandukRp);
    const totalTitikEvent = eventRp > 0 ? Math.round(eventRp / 1000000) : (jumlahHari * jumlahTitik);

    rows.push({
      id: p.id || p.docId || `${tglTransfer}_${p.namaPerusahaan}`,
      monthIndex: m - 1,
      tanggalTransfer: tglTransfer,
      namaPerusahaan: p.namaPerusahaan || p.namaPenandaTangan || '-',
      namaProduk: p.namaProduk || '-',
      tanggalEvent: tanggalEvent || '-',
      jumlahHari,
      jumlahTitik,
      jumlahBanner,
      jumlahSpanduk,
      harga,
      ket,
      totalTitikEvent,
      eventRp,
      bannerRp: jumlahBanner * 100000,
      spandukRp: jumlahSpanduk * 100000
    });
  }

  rows.sort((a, b) => {
    const cmpDate = (a.tanggalTransfer || '').localeCompare(b.tanggalTransfer || '');
    if (cmpDate !== 0) return cmpDate;
    return (a.namaPerusahaan || '').localeCompare(b.namaPerusahaan || '');
  });

  return rows;
};

/**
 * Ringkasan Tahunan Promo (12 bulan, cocok dengan sheet TAHUN 2026 di REKAP PROMO 2026.xlsx)
 */
export const buildRekapTahunanPromo = (promoList = [], year) => {
  const allRows = buildLaporanPromoRows(promoList, year, null);
  const monthly = NAMA_BULAN_ID.map((bulan, idx) => ({
    no: idx + 1,
    bulan,
    monthIndex: idx,
    eventTitik: 0,
    eventRp: 0,
    bannerUnit: 0,
    bannerRp: 0,
    spandukUnit: 0,
    spandukRp: 0,
    totalRp: 0,
    jumlahTransaksi: 0,
    keterangan: ''
  }));

  for (const r of allRows) {
    const m = monthly[r.monthIndex];
    if (!m) continue;
    m.jumlahTransaksi += 1;
    m.eventTitik += r.totalTitikEvent;
    m.eventRp += r.eventRp;
    m.bannerUnit += r.jumlahBanner;
    m.bannerRp += r.bannerRp;
    m.spandukUnit += r.jumlahSpanduk;
    m.spandukRp += r.spandukRp;
    m.totalRp += r.harga;
  }

  return { monthly, allRows };
};

// =========================================================================
// STYLING HELPERS (PERSIS FORMAT RESMI ARIAL 12 TMR RAGUNAN)
// =========================================================================
const ACCOUNTING_FMT = '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)';
const DATE_FMT = 'dd/mm/yy';
const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } }
};

/**
 * Mengisi 1 worksheet bulanan REKAP PEMAKAIAN TEMPAT (Format resmi TMR)
 */
const populateTempatMonthSheet = (workbook, sheetName, rows, monthNameUpper, year, ttdConfig) => {
  const ws = workbook.addWorksheet(sheetName, {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.25, top: 0.5, bottom: 0.4, header: 0.3, footer: 0.3 },
      printTitlesRow: '6:6'
    }
  });
  ws.views = [{ showGridLines: true }];

  // Lebar kolom persis template REKAP PEMAKAIAN TEMPAT 2026.xlsx
  const widths = [5.5, 16, 36, 15, 11.5, 12.5, 10, 9.5, 18, 19.5, 25];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  // Kop Resmi 4 Baris
  const kopLines = [
    'REKAPITULASI DATA PEMAKAIAN FASILITAS',
    'UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN',
    'DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA',
    `BULAN ${monthNameUpper} ${year}`
  ];
  kopLines.forEach((text, i) => {
    const rIdx = i + 1;
    ws.mergeCells(`A${rIdx}:K${rIdx}`);
    const cell = ws.getCell(`A${rIdx}`);
    cell.value = text;
    cell.font = { name: 'Arial', size: 12, bold: i === 0 || i === 3 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(rIdx).height = i === 0 ? 21.75 : 16;
  });

  ws.getRow(5).height = 10;

  // Header Tabel Row 6
  const headers = [
    'No',
    'Tanggal Bayar\n( Transfer )',
    'Nama / Instansi',
    'Tanggal Pemakaian',
    'Panggung',
    'Gedung Auditorium',
    'Lahan M2',
    'Wireles',
    'Lain - Lain',
    'Pendapatan ( Rp )',
    'Keterangan'
  ];
  const headerRow = ws.getRow(6);
  headerRow.height = 32;
  headers.forEach((title, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = title;
    cell.font = { name: 'Arial', size: 11, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.border = THIN_BORDER;
  });

  // Baris Data
  let currentRow = 7;
  let lastTanggalBayar = '';

  rows.forEach((item, idx) => {
    const row = ws.getRow(currentRow);
    row.height = 20;

    const showTglBayar = item.tanggalBayar !== lastTanggalBayar;
    lastTanggalBayar = item.tanggalBayar;

    const vals = [
      idx + 1,
      showTglBayar ? (ymdToExcelDate(item.tanggalBayar) || item.tanggalBayar) : null,
      item.namaInstansi || '-',
      ymdToExcelDate(item.tanggalPemakaian) || item.tanggalPemakaian || '-',
      item.panggung > 0 ? item.panggung : null,
      item.auditorium > 0 ? item.auditorium : null,
      item.lahanM2 > 0 ? item.lahanM2 : null,
      item.wireles > 0 ? item.wireles : null,
      item.lainLain || null,
      item.pendapatan || 0,
      item.keterangan || ''
    ];

    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Arial', size: 11 };
      cell.border = THIN_BORDER;

      if (cIdx === 0 || cIdx === 1 || cIdx === 3 || cIdx === 4 || cIdx === 5 || cIdx === 6 || cIdx === 7) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (cIdx === 9) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: cIdx === 2 || cIdx === 10 };
      }

      if ((cIdx === 1 || cIdx === 3) && v instanceof Date) {
        cell.numFmt = DATE_FMT;
      }
      if (cIdx === 4 || cIdx === 5 || cIdx === 6 || cIdx === 7 || cIdx === 9) {
        cell.numFmt = ACCOUNTING_FMT;
      }
    });

    currentRow++;
  });

  // Jika tidak ada data, buat 1 baris kosong informatif agar formula SUM tetap valid
  const dataEndRow = rows.length > 0 ? currentRow - 1 : 7;
  if (rows.length === 0) {
    const emptyRow = ws.getRow(7);
    emptyRow.height = 22;
    ws.mergeCells('A7:K7');
    const c = emptyRow.getCell(1);
    c.value = `Belum ada data transaksi transfer pada bulan ${monthNameUpper} ${year}`;
    c.font = { name: 'Arial', size: 11, italic: true, color: { argb: 'FF64748B' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    for (let col = 1; col <= 11; col++) emptyRow.getCell(col).border = THIN_BORDER;
    currentRow = 8;
  }

  // Baris Jumlah
  const totalRowIdx = currentRow;
  const totalRow = ws.getRow(totalRowIdx);
  totalRow.height = 22;
  ws.mergeCells(`C${totalRowIdx}:D${totalRowIdx}`);

  for (let col = 1; col <= 11; col++) {
    const cell = totalRow.getCell(col);
    cell.font = { name: 'Arial', size: 11, bold: true };
    cell.border = THIN_BORDER;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
  }

  totalRow.getCell(3).value = 'Jumlah';
  totalRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };

  if (rows.length > 0) {
    const sumCols = [
      { idx: 5, col: 'E', align: 'center' },
      { idx: 6, col: 'F', align: 'center' },
      { idx: 7, col: 'G', align: 'center' },
      { idx: 8, col: 'H', align: 'center' },
      { idx: 10, col: 'J', align: 'right' }
    ];
    sumCols.forEach(({ idx, col, align }) => {
      const cell = totalRow.getCell(idx);
      cell.value = { formula: `SUM(${col}7:${col}${dataEndRow})` };
      cell.numFmt = ACCOUNTING_FMT;
      cell.alignment = { vertical: 'middle', horizontal: align };
    });
  } else {
    [5, 6, 7, 8, 10].forEach((idx) => {
      totalRow.getCell(idx).value = 0;
      totalRow.getCell(idx).numFmt = ACCOUNTING_FMT;
      totalRow.getCell(idx).alignment = { vertical: 'middle', horizontal: idx === 10 ? 'right' : 'center' };
    });
  }

  // Blok Tanda Tangan Resmi (Persis Template OKtober)
  const ttd = { ...DEFAULT_TTD_CONFIG, ...(ttdConfig || {}) };
  const tanggalTeks = ttd.tanggalCetak ? formatTanggalPanjangIndo(ttd.tanggalCetak) : formatTanggalPanjangIndo('');

  const rDate = totalRowIdx + 2;
  ws.mergeCells(`I${rDate}:K${rDate}`);
  ws.getCell(`I${rDate}`).value = `${ttd.kota}, ${tanggalTeks}`;
  ws.getCell(`I${rDate}`).font = { name: 'Arial', size: 11 };
  ws.getCell(`I${rDate}`).alignment = { horizontal: 'center', vertical: 'middle' };

  const rMengetahui = rDate + 2;
  const leftLines = [
    'Mengetahui,',
    ttd.jabatanMengetahui1,
    ttd.jabatanMengetahui2,
    ttd.jabatanMengetahui3,
    ttd.jabatanMengetahui4
  ];
  leftLines.forEach((line, i) => {
    const r = rMengetahui + i;
    ws.mergeCells(`A${r}:D${r}`);
    const c = ws.getCell(`A${r}`);
    c.value = line;
    c.font = { name: 'Arial', size: 11 };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(r).height = 16;
  });

  // Pelapor di kanan sejajar baris jabatan 1
  const rPelapor = rMengetahui + 1;
  ws.mergeCells(`I${rPelapor}:K${rPelapor}`);
  ws.getCell(`I${rPelapor}`).value = ttd.jabatanPelapor;
  ws.getCell(`I${rPelapor}`).font = { name: 'Arial', size: 11 };
  ws.getCell(`I${rPelapor}`).alignment = { horizontal: 'center', vertical: 'middle' };

  const rNama = rMengetahui + 7;
  const rNip = rNama + 1;
  ws.mergeCells(`A${rNama}:D${rNama}`);
  ws.getCell(`A${rNama}`).value = ttd.namaMengetahui;
  ws.getCell(`A${rNama}`).font = { name: 'Arial', size: 11, bold: true };
  ws.getCell(`A${rNama}`).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`A${rNip}:D${rNip}`);
  ws.getCell(`A${rNip}`).value = ttd.nipMengetahui;
  ws.getCell(`A${rNip}`).font = { name: 'Arial', size: 11 };
  ws.getCell(`A${rNip}`).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`I${rNama}:K${rNama}`);
  ws.getCell(`I${rNama}`).value = ttd.namaPelapor;
  ws.getCell(`I${rNama}`).font = { name: 'Arial', size: 11, bold: true };
  ws.getCell(`I${rNama}`).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`I${rNip}:K${rNip}`);
  ws.getCell(`I${rNip}`).value = ttd.nipPelapor;
  ws.getCell(`I${rNip}`).font = { name: 'Arial', size: 11 };
  ws.getCell(`I${rNip}`).alignment = { horizontal: 'center', vertical: 'middle' };
};

/**
 * Mengisi sheet REKAP [TAHUN] untuk REKAP PEMAKAIAN TEMPAT (19 kolom persis template)
 */
const populateTempatRekapTahunanSheet = (workbook, monthly, year) => {
  const ws = workbook.addWorksheet(`REKAP ${year}`, {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.3, right: 0.2, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 }
    }
  });
  ws.views = [{ showGridLines: true }];

  const widths = [4.8, 12, 6.5, 13.5, 7.5, 13.5, 6, 12, 6, 13, 6, 12, 6, 12, 6, 12, 6, 13, 16];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const kop = [
    'REKAPITULASI DATA PEMAKAIAN FASILITAS/SARANA',
    'UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN',
    'DINAS PERTAMANAN DAN HUTAN KOTA',
    `TAHUN ${year}`
  ];
  kop.forEach((t, i) => {
    const r = i + 1;
    ws.mergeCells(`A${r}:S${r}`);
    const c = ws.getCell(`A${r}`);
    c.value = t;
    c.font = { name: 'Arial', size: 12, bold: i === 0 || i === 3 };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(r).height = 18;
  });

  // Header 2 baris (Row 6 & 7)
  ws.mergeCells('A6:A7');
  ws.mergeCells('B6:B7');
  ws.mergeCells('C6:D6');
  ws.mergeCells('E6:F6');
  ws.mergeCells('G6:H6');
  ws.mergeCells('I6:J6');
  ws.mergeCells('K6:L6');
  ws.mergeCells('M6:N6');
  ws.mergeCells('O6:P6');
  ws.mergeCells('Q6:R6');

  const topHeaders = [
    [1, 'NO'], [2, 'BULAN'], [3, 'PANGGUNG'], [5, 'LAHAN'],
    [7, 'WIRELES'], [9, 'AUDITORIUM'], [11, 'SOUND SYSTEM'],
    [13, 'PRE WEDING'], [15, 'PROGRAM TELEVISI'], [17, 'FILM IKLAN / LAINNYA'], [19, 'TOTAL']
  ];
  topHeaders.forEach(([col, val]) => {
    ws.getRow(6).getCell(col).value = val;
  });

  const subHeaders = [
    [3, 'JML'], [4, '( Rp )'], [5, 'JML'], [6, '( Rp )'],
    [7, 'UNIT'], [8, '( Rp )'], [9, 'JML'], [10, '( Rp )'],
    [11, 'JML'], [12, '( Rp )'], [13, 'JML'], [14, '( Rp )'],
    [15, 'JML'], [16, '( Rp )'], [17, 'JML'], [18, '( Rp )'], [19, '( Rp )']
  ];
  subHeaders.forEach(([col, val]) => {
    ws.getRow(7).getCell(col).value = val;
  });

  [6, 7].forEach((r) => {
    ws.getRow(r).height = 17;
    for (let col = 1; col <= 19; col++) {
      const cell = ws.getRow(r).getCell(col);
      cell.font = { name: 'Arial', size: 9, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = THIN_BORDER;
    }
  });

  monthly.forEach((m, idx) => {
    const r = 8 + idx;
    const row = ws.getRow(r);
    row.height = 18;
    const vals = [
      m.no, m.bulan,
      m.panggungJml || null, m.panggungRp || 0,
      m.lahanJml || null, m.lahanRp || 0,
      m.wirelesJml || null, m.wirelesRp || 0,
      m.auditoriumJml || null, m.auditoriumRp || 0,
      m.soundJml || null, m.soundRp || 0,
      m.preWedJml || null, m.preWedRp || 0,
      m.programTvJml || null, m.programTvRp || 0,
      m.filmIklanJml || null, m.filmIklanRp || 0,
      { formula: `D${r}+F${r}+H${r}+J${r}+L${r}+N${r}+P${r}+R${r}` }
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Arial', size: 9 };
      cell.border = THIN_BORDER;
      if (cIdx === 0 || cIdx === 1) {
        cell.alignment = { vertical: 'middle', horizontal: cIdx === 0 ? 'center' : 'left' };
      } else if (cIdx % 2 === 0 && cIdx < 18) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.numFmt = ACCOUNTING_FMT;
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.numFmt = ACCOUNTING_FMT;
      }
    });
  });

  // Row 20: TOTAL
  ws.mergeCells('A20:B20');
  const totRow = ws.getRow(20);
  totRow.height = 20;
  totRow.getCell(1).value = 'TOTAL';
  totRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  const colLetters = ['C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S'];
  colLetters.forEach((letter, idx) => {
    const colNum = idx + 3;
    const cell = totRow.getCell(colNum);
    cell.value = { formula: `SUM(${letter}8:${letter}19)` };
    cell.numFmt = ACCOUNTING_FMT;
    cell.alignment = { vertical: 'middle', horizontal: colNum % 2 === 1 && colNum < 19 ? 'center' : 'right' };
  });
  for (let col = 1; col <= 19; col++) {
    const cell = totRow.getCell(col);
    cell.font = { name: 'Arial', size: 9, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    cell.border = THIN_BORDER;
  }
};

/**
 * Mengisi 1 worksheet bulanan REKAP PROMO (Format resmi TMR)
 */
const populatePromoMonthSheet = (workbook, sheetName, rows, monthNameUpper, year, ttdConfig) => {
  const ws = workbook.addWorksheet(sheetName, {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.3, right: 0.2, top: 0.3, bottom: 0.3, header: 0.2, footer: 0.2 },
      printTitlesRow: '6:6'
    }
  });
  ws.views = [{ showGridLines: true }];

  // Lebar kolom persis template REKAP PROMO 2026.xlsx
  const widths = [4.8, 14.5, 38, 27, 48, 9, 9, 11, 10.5, 18, 16];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  // Kop Resmi 4 Baris
  const kopLines = [
    'REKAPITULASI DATA EVENT PROMO SAMPLING / SELLING',
    'UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN',
    'DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA',
    `BULAN ${monthNameUpper} ${year}`
  ];
  kopLines.forEach((text, i) => {
    const rIdx = i + 1;
    ws.mergeCells(`A${rIdx}:K${rIdx}`);
    const cell = ws.getCell(`A${rIdx}`);
    cell.value = text;
    cell.font = { name: 'Arial', size: i === 0 ? 14 : 12, bold: i === 0 || i === 3 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(rIdx).height = i === 0 ? 22 : 18;
  });

  ws.getRow(5).height = 10;

  // Header Tabel Row 6
  const headers = [
    'No',
    'Tanggal\nTransfer',
    'Nama Perusahaan',
    'Nama Produk',
    'Tanggal Event',
    'Jumlah hari',
    'Jumlah titik',
    'Banner/Umbul2',
    'Spanduk',
    'Harga (Rp)',
    'Ket'
  ];
  const headerRow = ws.getRow(6);
  headerRow.height = 32;
  headers.forEach((title, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = title;
    cell.font = { name: 'Arial', size: 11, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
    cell.border = THIN_BORDER;
  });

  // Baris Data
  let currentRow = 7;
  let lastTanggalTransfer = '';

  rows.forEach((item, idx) => {
    const row = ws.getRow(currentRow);
    row.height = item.tanggalEvent && item.tanggalEvent.length > 48 ? 30 : 21;

    const showTgl = item.tanggalTransfer !== lastTanggalTransfer;
    lastTanggalTransfer = item.tanggalTransfer;

    const vals = [
      idx + 1,
      showTgl ? (ymdToExcelDate(item.tanggalTransfer) || item.tanggalTransfer) : null,
      item.namaPerusahaan || '-',
      item.namaProduk || '-',
      item.tanggalEvent || '-',
      item.jumlahHari || 0,
      item.jumlahTitik || 0,
      item.jumlahBanner > 0 ? item.jumlahBanner : null,
      item.jumlahSpanduk > 0 ? item.jumlahSpanduk : null,
      item.harga || 0,
      item.ket || ''
    ];

    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Arial', size: 11 };
      cell.border = THIN_BORDER;

      if (cIdx === 0 || cIdx === 1 || cIdx === 5 || cIdx === 6 || cIdx === 7 || cIdx === 8 || cIdx === 10) {
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: cIdx === 10 };
      } else if (cIdx === 9) {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      }

      if (cIdx === 1 && v instanceof Date) {
        cell.numFmt = DATE_FMT;
      }
      if (cIdx === 9) {
        cell.numFmt = ACCOUNTING_FMT;
      }
    });

    currentRow++;
  });

  const dataEndRow = rows.length > 0 ? currentRow - 1 : 7;
  if (rows.length === 0) {
    const emptyRow = ws.getRow(7);
    emptyRow.height = 22;
    ws.mergeCells('A7:K7');
    const c = emptyRow.getCell(1);
    c.value = `Belum ada data event promo pada bulan ${monthNameUpper} ${year}`;
    c.font = { name: 'Arial', size: 11, italic: true, color: { argb: 'FF64748B' } };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    for (let col = 1; col <= 11; col++) emptyRow.getCell(col).border = THIN_BORDER;
    currentRow = 8;
  }

  // Baris JUMLAH
  const totalRowIdx = currentRow;
  const totalRow = ws.getRow(totalRowIdx);
  totalRow.height = 22;
  ws.mergeCells(`C${totalRowIdx}:E${totalRowIdx}`);

  for (let col = 1; col <= 11; col++) {
    const cell = totalRow.getCell(col);
    cell.font = { name: 'Arial', size: 11, bold: true };
    cell.border = THIN_BORDER;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
  }

  totalRow.getCell(3).value = 'JUMLAH';
  totalRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };

  if (rows.length > 0) {
    const sumCols = [
      { idx: 6, col: 'F', align: 'center' },
      { idx: 7, col: 'G', align: 'center' },
      { idx: 8, col: 'H', align: 'center' },
      { idx: 9, col: 'I', align: 'center' },
      { idx: 10, col: 'J', align: 'right' }
    ];
    sumCols.forEach(({ idx, col, align }) => {
      const cell = totalRow.getCell(idx);
      cell.value = { formula: `SUM(${col}7:${col}${dataEndRow})` };
      cell.alignment = { vertical: 'middle', horizontal: align };
      if (idx === 10) cell.numFmt = ACCOUNTING_FMT;
    });
  } else {
    [6, 7, 8, 9, 10].forEach((idx) => {
      totalRow.getCell(idx).value = 0;
      totalRow.getCell(idx).alignment = { vertical: 'middle', horizontal: idx === 10 ? 'right' : 'center' };
      if (idx === 10) totalRow.getCell(idx).numFmt = ACCOUNTING_FMT;
    });
  }

  // Blok Tanda Tangan Resmi (Persis Template REKAP PROMO)
  const ttd = { ...DEFAULT_TTD_CONFIG, ...(ttdConfig || {}) };
  const tanggalTeks = ttd.tanggalCetak ? formatTanggalPanjangIndo(ttd.tanggalCetak) : formatTanggalPanjangIndo('');

  const rDate = totalRowIdx + 2;
  ws.mergeCells(`H${rDate}:K${rDate}`);
  ws.getCell(`H${rDate}`).value = `${ttd.kota}, ${tanggalTeks}`;
  ws.getCell(`H${rDate}`).font = { name: 'Arial', size: 11 };
  ws.getCell(`H${rDate}`).alignment = { horizontal: 'center', vertical: 'middle' };

  const rMengetahui = rDate + 1;
  const leftLines = [
    'Mengetahui,',
    ttd.jabatanMengetahui1,
    ttd.jabatanMengetahui2,
    ttd.jabatanMengetahui3,
    ttd.jabatanMengetahui4
  ];
  leftLines.forEach((line, i) => {
    const r = rMengetahui + i;
    ws.mergeCells(`B${r}:D${r}`);
    const c = ws.getCell(`B${r}`);
    c.value = line;
    c.font = { name: 'Arial', size: 11 };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(r).height = 16;
  });

  const rPelapor = rMengetahui + 1;
  ws.mergeCells(`H${rPelapor}:K${rPelapor}`);
  ws.getCell(`H${rPelapor}`).value = ttd.jabatanPelapor;
  ws.getCell(`H${rPelapor}`).font = { name: 'Arial', size: 11 };
  ws.getCell(`H${rPelapor}`).alignment = { horizontal: 'center', vertical: 'middle' };

  const rNama = rMengetahui + 7;
  const rNip = rNama + 1;
  ws.mergeCells(`B${rNama}:D${rNama}`);
  ws.getCell(`B${rNama}`).value = ttd.namaMengetahui;
  ws.getCell(`B${rNama}`).font = { name: 'Arial', size: 11, bold: true };
  ws.getCell(`B${rNama}`).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`B${rNip}:D${rNip}`);
  ws.getCell(`B${rNip}`).value = ttd.nipMengetahui;
  ws.getCell(`B${rNip}`).font = { name: 'Arial', size: 11 };
  ws.getCell(`B${rNip}`).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`H${rNama}:K${rNama}`);
  ws.getCell(`H${rNama}`).value = ttd.namaPelapor;
  ws.getCell(`H${rNama}`).font = { name: 'Arial', size: 11, bold: true };
  ws.getCell(`H${rNama}`).alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`H${rNip}:K${rNip}`);
  ws.getCell(`H${rNip}`).value = ttd.nipPelapor;
  ws.getCell(`H${rNip}`).font = { name: 'Arial', size: 11 };
  ws.getCell(`H${rNip}`).alignment = { horizontal: 'center', vertical: 'middle' };
};

/**
 * Mengisi sheet TAHUN [TAHUN] untuk REKAP PROMO (10 kolom persis template TAHUN 2026)
 */
const populatePromoRekapTahunanSheet = (workbook, monthly, year) => {
  const ws = workbook.addWorksheet(`TAHUN ${year}`, {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.35, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 }
    }
  });
  ws.views = [{ showGridLines: true }];

  const widths = [5, 14, 10, 18, 10, 16, 10, 16, 20, 18];
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const kop = [
    'REKAPITULASI DATA PROMO SAMPLING / SELLING',
    'UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN',
    'DINAS PERTAMANAN DAN HUTAN KOTA',
    `TAHUN ${year}`
  ];
  kop.forEach((t, i) => {
    const r = i + 1;
    ws.mergeCells(`A${r}:J${r}`);
    const c = ws.getCell(`A${r}`);
    c.value = t;
    c.font = { name: 'Arial', size: 12, bold: i === 0 || i === 3 };
    c.alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(r).height = 18;
  });

  ws.mergeCells('A6:A7');
  ws.mergeCells('B6:B7');
  ws.mergeCells('C6:D6');
  ws.mergeCells('E6:F6');
  ws.mergeCells('G6:H6');
  ws.mergeCells('I6:I7');
  ws.mergeCells('J6:J7');

  ws.getRow(6).getCell(1).value = 'No';
  ws.getRow(6).getCell(2).value = 'BULAN';
  ws.getRow(6).getCell(3).value = 'EVENT PROMO';
  ws.getRow(6).getCell(5).value = 'PENEMPATAN BANNER/UMBUL2';
  ws.getRow(6).getCell(7).value = 'PENEMPATAN SPANDUK';
  ws.getRow(6).getCell(9).value = 'TOTAL ( RP )';
  ws.getRow(6).getCell(10).value = 'KETERANGAN';

  ws.getRow(7).getCell(3).value = 'TITIK';
  ws.getRow(7).getCell(4).value = '( RP )';
  ws.getRow(7).getCell(5).value = 'UNIT';
  ws.getRow(7).getCell(6).value = '( RP )';
  ws.getRow(7).getCell(7).value = 'UNIT';
  ws.getRow(7).getCell(8).value = '( RP )';

  [6, 7].forEach((r) => {
    ws.getRow(r).height = 18;
    for (let col = 1; col <= 10; col++) {
      const cell = ws.getRow(r).getCell(col);
      cell.font = { name: 'Arial', size: 10, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
      cell.border = THIN_BORDER;
    }
  });

  monthly.forEach((m, idx) => {
    const r = 8 + idx;
    const row = ws.getRow(r);
    row.height = 19;
    const vals = [
      m.no, m.bulan,
      m.eventTitik || null, m.eventRp || 0,
      m.bannerUnit || null, m.bannerRp || 0,
      m.spandukUnit || null, m.spandukRp || 0,
      { formula: `D${r}+F${r}+H${r}` },
      m.jumlahTransaksi > 0 ? `${m.jumlahTransaksi} Event` : ''
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { name: 'Arial', size: 10 };
      cell.border = THIN_BORDER;
      if (cIdx === 0 || cIdx === 2 || cIdx === 4 || cIdx === 6 || cIdx === 9) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (cIdx === 1) {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.numFmt = ACCOUNTING_FMT;
      }
    });
  });

  // Row 20: JUMLAH
  ws.mergeCells('A20:B20');
  const totRow = ws.getRow(20);
  totRow.height = 21;
  totRow.getCell(1).value = 'JUMLAH';
  totRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  const cols = ['C', 'D', 'E', 'F', 'G', 'H', 'I'];
  cols.forEach((letter, idx) => {
    const colNum = idx + 3;
    const cell = totRow.getCell(colNum);
    cell.value = { formula: `SUM(${letter}8:${letter}19)` };
    cell.alignment = { vertical: 'middle', horizontal: colNum % 2 === 1 && colNum < 9 ? 'center' : 'right' };
    if (colNum % 2 === 0 || colNum === 9) cell.numFmt = ACCOUNTING_FMT;
  });
  for (let col = 1; col <= 10; col++) {
    const cell = totRow.getCell(col);
    cell.font = { name: 'Arial', size: 10, bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
    cell.border = THIN_BORDER;
  }
};

/**
 * EXPORT 1: Download Excel REKAP PEMAKAIAN TEMPAT (Bulanan atau Full Tahunan + Sheet REKAP)
 */
export const downloadLaporanTempatExcel = async ({ sewaList = [], mode = 'bulanan', year = new Date().getFullYear(), monthIndex = new Date().getMonth(), ttdConfig = {} }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistem Informasi Fasilitas TMR Ragunan';
  workbook.created = new Date();

  let filename = '';
  if (mode === 'tahunan') {
    const { monthly, allRows } = buildRekapTahunanTempat(sewaList, year);
    NAMA_BULAN_ID.forEach((bulanName, mIdx) => {
      const mRows = allRows.filter((r) => r.monthIndex === mIdx);
      populateTempatMonthSheet(workbook, bulanName, mRows, bulanName.toUpperCase(), year, ttdConfig);
    });
    populateTempatRekapTahunanSheet(workbook, monthly, year);
    filename = `REKAP PEMAKAIAN TEMPAT ${year}.xlsx`;
  } else {
    const bulanName = NAMA_BULAN_ID[monthIndex] || 'Bulan';
    const rows = buildLaporanTempatRows(sewaList, year, monthIndex);
    populateTempatMonthSheet(workbook, bulanName, rows, bulanName.toUpperCase(), year, ttdConfig);
    filename = `REKAP PEMAKAIAN TEMPAT ${bulanName.toUpperCase()} ${year}.xlsx`;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  saveAs(blob, filename);
  return filename;
};

/**
 * EXPORT 2: Download Excel REKAP PROMO (Bulanan atau Full Tahunan + Sheet TAHUN)
 */
export const downloadLaporanPromoExcel = async ({ promoList = [], mode = 'bulanan', year = new Date().getFullYear(), monthIndex = new Date().getMonth(), ttdConfig = {} }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sistem Informasi Fasilitas TMR Ragunan';
  workbook.created = new Date();

  let filename = '';
  if (mode === 'tahunan') {
    const { monthly, allRows } = buildRekapTahunanPromo(promoList, year);
    NAMA_BULAN_ID.forEach((bulanName, mIdx) => {
      const mRows = allRows.filter((r) => r.monthIndex === mIdx);
      const shortYear = String(year).slice(-2);
      populatePromoMonthSheet(workbook, `${bulanName} ${shortYear}`, mRows, bulanName.toUpperCase(), year, ttdConfig);
    });
    populatePromoRekapTahunanSheet(workbook, monthly, year);
    filename = `REKAP PROMO ${year}.xlsx`;
  } else {
    const bulanName = NAMA_BULAN_ID[monthIndex] || 'Bulan';
    const rows = buildLaporanPromoRows(promoList, year, monthIndex);
    populatePromoMonthSheet(workbook, bulanName, rows, bulanName.toUpperCase(), year, ttdConfig);
    filename = `REKAP PROMO ${bulanName.toUpperCase()} ${year}.xlsx`;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  saveAs(blob, filename);
  return filename;
};
