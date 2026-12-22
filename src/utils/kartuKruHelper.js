import QRCode from 'qrcode';
import {
  extractPromoDates,
  formatDatesSummary,
  getPromoTitikAllocations,
  shortMonthNamesUpper
} from './promoDateHelper';

export const TARIF_KRU_PER_HARI = 4000;
export const TARIF_MOTOR_PER_HARI = 3000;
export const TARIF_MOBIL_PER_HARI = 6000;

export const calculateKruTicketBreakdown = ({
  jumlahKru = 0,
  jumlahMotor = 0,
  jumlahMobil = 0,
  jumlahHari = 1
}) => {
  const kru = Math.max(0, parseInt(jumlahKru, 10) || 0);
  const motor = Math.max(0, parseInt(jumlahMotor, 10) || 0);
  const mobil = Math.max(0, parseInt(jumlahMobil, 10) || 0);
  const hari = Math.max(1, parseInt(jumlahHari, 10) || 1);

  const subtotalKru = kru * TARIF_KRU_PER_HARI * hari;
  const subtotalMotor = motor * TARIF_MOTOR_PER_HARI * hari;
  const subtotalMobil = mobil * TARIF_MOBIL_PER_HARI * hari;
  const totalPerHari = kru * TARIF_KRU_PER_HARI + motor * TARIF_MOTOR_PER_HARI + mobil * TARIF_MOBIL_PER_HARI;
  const grandTotal = subtotalKru + subtotalMotor + subtotalMobil;

  return {
    kru,
    motor,
    mobil,
    hari,
    subtotalKru,
    subtotalMotor,
    subtotalMobil,
    totalPerHari,
    grandTotal
  };
};

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatRupiah = (angka) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(Number(angka) || 0);

const terbilang = (angka) => {
  const n = Math.floor(Math.abs(Number(angka) || 0));
  const huruf = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  if (n === 0) return 'Nol';
  if (n < 12) return huruf[n];
  if (n < 20) return `${terbilang(n - 10)} Belas`;
  if (n < 100) return `${terbilang(Math.floor(n / 10))} Puluh ${n % 10 ? terbilang(n % 10) : ''}`.trim();
  if (n < 200) return `Seratus ${n - 100 ? terbilang(n - 100) : ''}`.trim();
  if (n < 1000) return `${terbilang(Math.floor(n / 100))} Ratus ${n % 100 ? terbilang(n % 100) : ''}`.trim();
  if (n < 2000) return `Seribu ${n - 1000 ? terbilang(n - 1000) : ''}`.trim();
  if (n < 1000000) return `${terbilang(Math.floor(n / 1000))} Ribu ${n % 1000 ? terbilang(n % 1000) : ''}`.trim();
  if (n < 1000000000) return `${terbilang(Math.floor(n / 1000000))} Juta ${n % 1000000 ? terbilang(n % 1000000) : ''}`.trim();
  return `${terbilang(Math.floor(n / 1000000000))} Milyar ${n % 1000000000 ? terbilang(n % 1000000000) : ''}`.trim();
};

export const getStandLabelFromPromo = (promo) => {
  const allocs = getPromoTitikAllocations(promo);
  if (allocs.length === 0) return 'AREA PROMO';
  const uniqueIds = [...new Set(allocs.map(a => a.titikId))];
  const labels = uniqueIds.map(id => {
    const n = parseInt(String(id).replace(/\D/g, ''), 10);
    return isNaN(n) ? id : `STAND ${String(n).padStart(2, '0')}`;
  });
  if (labels.length <= 2) return labels.join(' & ');
  return `${labels[0]} (+${labels.length - 1})`;
};

// Membangun kotak paraf tanggal harian adaptif (1-4 hari: 1 baris, 5-10 hari: 5x2, 11-18 hari: 6x3, >18: mingguan)
function buildAdaptiveDateGridHtml(dates = []) {
  const cleanDates = Array.isArray(dates) ? [...new Set(dates)].sort() : [];
  if (cleanDates.length === 0) {
    return `<div class="date-fallback">Sesuai jadwal izin kegiatan promo TMR</div>`;
  }

  if (cleanDates.length > 18) {
    return `
      <div class="date-grid" style="grid-template-columns: repeat(4, 1fr);">
        <div class="date-cell">MGG 1</div>
        <div class="date-cell alt">MGG 2</div>
        <div class="date-cell">MGG 3</div>
        <div class="date-cell alt">MGG 4</div>
      </div>
    `;
  }

  let cols = cleanDates.length;
  let compactMode = false;
  if (cleanDates.length <= 4) {
    cols = cleanDates.length;
    compactMode = false;
  } else if (cleanDates.length <= 10) {
    cols = 5;
    compactMode = true;
  } else {
    cols = 6;
    compactMode = true;
  }

  // Deteksi bulan pertama agar bulan berbeda mendapat gaya bingkai/abu tipis ramah cetak B&W
  const firstMonthKey = cleanDates[0].slice(0, 7);
  const distinctMonths = [...new Set(cleanDates.map(d => d.slice(0, 7)))];

  const cellsHtml = cleanDates
    .map(dStr => {
      const parts = dStr.split('-');
      if (parts.length !== 3) return '';
      const monthIdx = parseInt(parts[1], 10) - 1;
      const dayNum = parseInt(parts[2], 10);
      const monthNum = parseInt(parts[1], 10);
      const monthKey = dStr.slice(0, 7);
      const isAltMonth = distinctMonths.length > 1 && monthKey !== firstMonthKey;
      const label = compactMode
        ? `${dayNum}/${monthNum}`
        : `${dayNum} ${shortMonthNamesUpper[monthIdx] || monthNum}`;
      return `<div class="date-cell ${isAltMonth ? 'alt' : ''} ${cols >= 6 ? 'xs' : ''}">${escapeHtml(label)}</div>`;
    })
    .join('');

  return `<div class="date-grid" style="grid-template-columns: repeat(${cols}, minmax(0, 1fr));">${cellsHtml}</div>`;
}

// Ikon SVG vektor hitam-putih tajam untuk cetak printer B&W (Motor & Mobil)
const MOTOR_SVG_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="17.5" r="3"/><circle cx="18.5" cy="17.5" r="3"/><path d="M15 6h3l2 5.5"/><path d="M5.5 17.5H12l2.5-6H9.5l-2 3"/><path d="M12 17.5l3-6h3.5"/></svg>`;
const MOBIL_SVG_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7l-2 5v5Z"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><path d="M5 12h14"/></svg>`;

function buildVehicleStripHtml(card, isDark = true) {
  const badges = [];
  const isPaid = card.statusBayar === 'Lunas';
  const paidClass = isDark ? 'veh-paid-dark' : 'veh-paid-light';

  if (card.assignedMobil > 0) {
    const seq = card.totalMobil > 0 && card.totalMobil < card.totalKru ? ` (${card.mobilSeq}/${card.totalMobil})` : '';
    const extraCount = card.assignedMobil > 1 ? `${card.assignedMobil}× ` : '';
    const text = isPaid
      ? `${extraCount}LUNAS KENDARAAN MOBIL${seq}`
      : `${extraCount}KENDARAAN MOBIL${seq}`;
    badges.push(`<span class="veh-pill ${isPaid ? paidClass : 'veh-check'}"><span class="veh-ico">${MOBIL_SVG_ICON}</span><span>${escapeHtml(text)}</span></span>`);
  }

  if (card.assignedMotor > 0) {
    const seq = card.totalMotor > 0 && card.totalMotor < card.totalKru ? ` (${card.motorSeq}/${card.totalMotor})` : '';
    const extraCount = card.assignedMotor > 1 ? `${card.assignedMotor}× ` : '';
    const text = isPaid
      ? `${extraCount}LUNAS KENDARAAN MOTOR${seq}`
      : `${extraCount}KENDARAAN MOTOR${seq}`;
    badges.push(`<span class="veh-pill ${isPaid ? paidClass : 'veh-check'}"><span class="veh-ico">${MOTOR_SVG_ICON}</span><span>${escapeHtml(text)}</span></span>`);
  }

  if (badges.length === 0) return '';
  return `<div class="vehicle-strip">${badges.join('')}</div>`;
}

/**
 * Cetak Kartu Tanda Kru Promo format Kertas F4 Landscape (330 x 215 mm) -> 8 Kartu Portrait (~7,6 x 9,8 cm) per lembar
 * @param {Array} promosWithConfig - array of { promo, jumlahKru, jumlahMotor, jumlahMobil, statusBayar, dates? }
 * @param {Object} options - { style: 'dark' | 'light', logoBwContrast: true | false }
 */
export const openKartuKruPrintWindow = async (promosWithConfig = [], options = {}) => {
  const { style = 'dark', logoBwContrast = true } = options;
  const origin = window.location.origin;

  // Bangun daftar kartu individual (1 kartu = 1 kru)
  const cards = [];
  for (const item of promosWithConfig) {
    const promo = item.promo || item;
    const totalKru = Math.max(1, parseInt(item.jumlahKru ?? promo.kruTicket?.jumlahKru, 10) || 1);
    const totalMotor = Math.max(0, parseInt(item.jumlahMotor ?? promo.kruTicket?.jumlahMotor, 10) || 0);
    const totalMobil = Math.max(0, parseInt(item.jumlahMobil ?? promo.kruTicket?.jumlahMobil, 10) || 0);
    const dates = Array.isArray(item.dates) && item.dates.length > 0
      ? item.dates
      : extractPromoDates(promo);
    const dateSummary = formatDatesSummary(dates);
    const standLabel = item.standLabel || getStandLabelFromPromo(promo);
    const produk = promo.namaProduk || promo.namaPerusahaan || 'Promo TMR';
    const perusahaan = promo.namaPerusahaan || '';
    const statusBayar = item.statusBayar || promo.kruTicket?.statusBayar || 'Lunas';

    // Distribusi kuota kendaraan ke kartu 1..N secara adil (anti-penyalahgunaan: jika bayar 2 motor dari 6 kru, hanya 2 kartu yang mendapat lambang motor)
    const vehicleSlots = Array.from({ length: totalKru }, () => ({
      motor: 0,
      mobil: 0,
      motorSeq: 0,
      mobilSeq: 0
    }));
    let cursor = 0;
    for (let m = 1; m <= totalMobil; m++) {
      const slotIdx = cursor % totalKru;
      vehicleSlots[slotIdx].mobil += 1;
      if (!vehicleSlots[slotIdx].mobilSeq) vehicleSlots[slotIdx].mobilSeq = m;
      cursor++;
    }
    for (let b = 1; b <= totalMotor; b++) {
      const slotIdx = cursor % totalKru;
      vehicleSlots[slotIdx].motor += 1;
      if (!vehicleSlots[slotIdx].motorSeq) vehicleSlots[slotIdx].motorSeq = b;
      cursor++;
    }

    for (let k = 1; k <= totalKru; k++) {
      // Gunakan token internal (BUKAN URL web) agar jika di-scan Google Camera/HP pengunjung tidak membuka web fasilitas
      const qrToken = `TMRKRU|${promo.id}|${k}`;
      let qrSvg = '';
      try {
        qrSvg = await QRCode.toString(qrToken, {
          type: 'svg',
          margin: 0,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#ffffff' }
        });
      } catch (err) {
        console.error('QR generate error:', err);
      }

      const vSlot = vehicleSlots[k - 1];
      cards.push({
        promoId: promo.id,
        kruNo: k,
        totalKru,
        totalMotor,
        totalMobil,
        assignedMotor: vSlot.motor,
        assignedMobil: vSlot.mobil,
        motorSeq: vSlot.motorSeq,
        mobilSeq: vSlot.mobilSeq,
        serial: `TMR-KRU-${String(k).padStart(2, '0')}/${String(totalKru).padStart(2, '0')}`,
        produk,
        perusahaan,
        standLabel,
        dates,
        dateSummary,
        statusBayar,
        qrSvg
      });
    }
  }

  if (cards.length === 0) {
    alert('Tidak ada kartu kru yang dipilih untuk dicetak.');
    return;
  }

  // Bagi menjadi lembar-lembar F4 isi 8 kartu per lembar
  const pages = [];
  for (let i = 0; i < cards.length; i += 8) {
    pages.push(cards.slice(i, i + 8));
  }

  const isDark = style !== 'light';
  const logoUrl = `${origin}/logo-ragunan.png`;

  const pagesHtml = pages
    .map((pageCards, pageIdx) => {
      const filledSlots = [...pageCards];
      while (filledSlots.length < 8) {
        filledSlots.push(null);
      }

      const cardsHtml = filledSlots
        .map((c) => {
          if (!c) {
            return `<div class="card-slot empty-slot"></div>`;
          }
          const showCompany = c.perusahaan && c.perusahaan.trim().toLowerCase() !== c.produk.trim().toLowerCase();
          return `
            <div class="card-slot">
              <div class="card-inner">
                <div class="lanyard-slot"></div>

                <div class="card-header ${isDark ? 'hdr-dark' : 'hdr-light'}">
                  <div class="logo-circle">
                    <img src="${logoUrl}" alt="Logo TMR" class="logo-img ${logoBwContrast ? 'logo-bw-sharp' : ''}" />
                  </div>
                  <div class="hdr-text">
                    <div class="hdr-sub">Taman Margasatwa Ragunan</div>
                    <div class="hdr-title">KARTU TANDA KRU PROMO</div>
                  </div>
                </div>

                <div class="badge-row">
                  <span class="badge-stand ${isDark ? 'stand-dark' : 'stand-light'}">${escapeHtml(c.standLabel)}</span>
                  <span class="badge-kru">PETUGAS ${c.kruNo} DARI ${c.totalKru}</span>
                </div>

                <div class="brand-box">
                  <div class="brand-produk">${escapeHtml(c.produk)}</div>
                  ${showCompany ? `<div class="brand-company">${escapeHtml(c.perusahaan)}</div>` : ''}
                  <div class="brand-date">
                    <span class="date-lbl">BERLAKU:</span>
                    <span class="date-val">${escapeHtml(c.dateSummary)}</span>
                  </div>
                </div>

                <div class="name-row">
                  <span class="name-lbl">NAMA KRU:</span>
                  <span class="name-line"></span>
                </div>

                ${buildVehicleStripHtml(c, isDark)}

                <div class="sec-grid">
                  <div class="stamp-box">
                    <div class="stamp-txt">Stempel Basah<br/>&amp; Paraf Pengelola</div>
                    <div class="stamp-status">${c.statusBayar === 'Lunas' ? 'TIKET LUNAS' : 'CEK TIKET'}</div>
                  </div>
                  <div class="qr-box">
                    <div class="qr-svg-wrap">${c.qrSvg}</div>
                    <div class="qr-serial">${escapeHtml(c.serial)}</div>
                  </div>
                </div>

                <div class="check-section">
                  <div class="check-title">PARAF / CORET PETUGAS GERBANG (1&times;/HARI)</div>
                  ${buildAdaptiveDateGridHtml(c.dates)}
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <section class="f4-page ${pageIdx < pages.length - 1 ? 'page-break' : ''}">
          <div class="cards-grid">${cardsHtml}</div>
        </section>
      `;
    })
    .join('');

  const printHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Cetak Kartu Tanda Kru Promo TMR (${cards.length} Kartu — F4)</title>
  <style>
    @page {
      size: 330mm 215mm;
      margin: 5mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #e5e7eb;
      font-family: 'Segoe UI', system-ui, -apple-system, Arial, sans-serif;
      color: #0a0a0a;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: #111827;
      color: #ffffff;
      padding: 10px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.25);
    }
    .toolbar-btn {
      background: #10b981;
      color: #ffffff;
      border: none;
      padding: 8px 16px;
      border-radius: 8px;
      font-weight: 800;
      font-size: 13px;
      cursor: pointer;
    }
    .toolbar-btn:hover { background: #059669; }
    .toolbar-tip {
      font-size: 11.5px;
      color: #cbd5e1;
    }

    .f4-page {
      width: 320mm;
      height: 205mm;
      margin: 12px auto;
      background: #ffffff;
      box-shadow: 0 6px 24px rgba(0,0,0,0.18);
      padding: 0;
    }
    .page-break {
      page-break-after: always;
      break-after: page;
    }
    .cards-grid {
      width: 100%;
      height: 100%;
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      grid-template-rows: repeat(2, 1fr);
      gap: 2.5mm;
    }
    .card-slot {
      border: 0.4mm dashed #737373;
      border-radius: 2.5mm;
      padding: 1.6mm;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .empty-slot {
      border: 0.3mm dashed #d4d4d4;
      background: #fafafa;
    }
    .card-inner {
      flex: 1;
      border: 0.55mm solid #111111;
      border-radius: 2mm;
      padding: 2mm 2.2mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .lanyard-slot {
      width: 11mm;
      height: 1.8mm;
      border: 0.3mm solid #a3a3a3;
      border-radius: 2mm;
      margin: 0 auto 1.2mm auto;
      background: #f5f5f5;
    }
    .card-header {
      border-radius: 1.5mm;
      padding: 1.4mm 1.8mm;
      display: flex;
      align-items: center;
      gap: 1.8mm;
    }
    .hdr-dark {
      background: #111111;
      color: #ffffff;
    }
    .hdr-light {
      background: #ffffff;
      color: #111111;
      border-bottom: 0.6mm solid #111111;
      border-radius: 0;
      padding: 0.6mm 0.5mm 1.4mm 0.5mm;
    }
    .logo-circle {
      width: 8.5mm;
      height: 8.5mm;
      border-radius: 999px;
      background: #ffffff;
      border: 0.3mm solid #d4d4d4;
      padding: 0.7mm;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .logo-img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .logo-bw-sharp {
      filter: grayscale(100%) brightness(42%) contrast(235%);
    }
    .hdr-text {
      min-width: 0;
      line-height: 1.15;
    }
    .hdr-sub {
      font-size: 5.5pt;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.88;
    }
    .hdr-title {
      font-size: 8.5pt;
      font-weight: 900;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .badge-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.2mm;
      margin-top: 1.4mm;
    }
    .badge-stand {
      padding: 0.7mm 2mm;
      border-radius: 1.2mm;
      font-size: 8pt;
      font-weight: 900;
      letter-spacing: 0.04em;
      white-space: nowrap;
    }
    .stand-dark {
      background: #111111;
      color: #ffffff;
    }
    .stand-light {
      background: #e5e5e5;
      color: #111111;
      border: 0.4mm solid #111111;
    }
    .badge-kru {
      padding: 0.6mm 1.8mm;
      border-radius: 1.2mm;
      border: 0.45mm solid #111111;
      background: #ffffff;
      color: #111111;
      font-size: 7.5pt;
      font-weight: 900;
      letter-spacing: 0.02em;
      white-space: nowrap;
    }
    .brand-box {
      margin-top: 1.4mm;
      border-top: 0.45mm solid #111111;
      border-bottom: 0.45mm solid #111111;
      background: #f5f5f5;
      padding: 1.3mm 1.5mm;
      text-align: center;
    }
    .brand-produk {
      font-size: 9.5pt;
      font-weight: 900;
      text-transform: uppercase;
      line-height: 1.15;
      color: #000000;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .brand-company {
      font-size: 6.8pt;
      font-weight: 700;
      color: #404040;
      margin-top: 0.4mm;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .brand-date {
      margin-top: 1mm;
      padding-top: 0.8mm;
      border-top: 0.25mm solid #bdbdbd;
      font-size: 7pt;
      line-height: 1.15;
    }
    .date-lbl {
      font-weight: 800;
      color: #525252;
      margin-right: 0.8mm;
    }
    .date-val {
      font-weight: 900;
      color: #000000;
    }
    .name-row {
      margin-top: 1.4mm;
      display: flex;
      align-items: flex-end;
      gap: 1.2mm;
      padding: 0 0.5mm;
    }
    .name-lbl {
      font-size: 6.8pt;
      font-weight: 900;
      color: #262626;
      white-space: nowrap;
    }
    .name-line {
      flex: 1;
      border-bottom: 0.35mm dotted #262626;
      height: 3.8mm;
    }
    .vehicle-strip {
      margin-top: 1.2mm;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 1mm;
    }
    .veh-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 1.2mm;
      width: 100%;
      padding: 0.7mm 1.8mm;
      border-radius: 1.2mm;
      font-size: 6.3pt;
      font-weight: 900;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      line-height: 1.1;
    }
    .veh-paid-dark {
      background: #111111;
      color: #ffffff;
      border: 0.4mm solid #111111;
    }
    .veh-paid-light {
      background: #efefef;
      color: #111111;
      border: 0.45mm solid #111111;
    }
    .veh-check {
      background: #f5f5f5;
      color: #111111;
      border: 0.4mm dashed #111111;
    }
    .veh-ico {
      width: 3.4mm;
      height: 3.4mm;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .veh-ico svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .sec-grid {
      margin-top: 1.4mm;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.6mm;
      align-items: stretch;
    }
    .stamp-box {
      border: 0.35mm dashed #525252;
      border-radius: 1.4mm;
      padding: 1.2mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
      background: #ffffff;
    }
    .stamp-txt {
      font-size: 5.8pt;
      font-weight: 800;
      color: #525252;
      text-transform: uppercase;
      line-height: 1.2;
      margin-top: 1mm;
    }
    .stamp-status {
      font-size: 5.8pt;
      font-weight: 900;
      color: #000000;
      border: 0.35mm solid #111111;
      padding: 0.3mm 1.5mm;
      border-radius: 0.8mm;
      letter-spacing: 0.05em;
    }
    .qr-box {
      border: 0.4mm solid #111111;
      border-radius: 1.4mm;
      padding: 1mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: #ffffff;
    }
    .qr-svg-wrap {
      width: 13.5mm;
      height: 13.5mm;
    }
    .qr-svg-wrap svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .qr-serial {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 5.3pt;
      font-weight: 900;
      color: #171717;
      margin-top: 0.5mm;
    }
    .check-section {
      margin-top: 1.4mm;
      padding-top: 1mm;
      border-top: 0.4mm solid #111111;
    }
    .check-title {
      font-size: 5.4pt;
      font-weight: 900;
      text-align: center;
      letter-spacing: 0.04em;
      color: #262626;
      margin-bottom: 0.9mm;
    }
    .date-grid {
      display: grid;
      gap: 0.8mm;
    }
    .date-cell {
      border: 0.3mm solid #404040;
      border-radius: 0.8mm;
      padding: 0.7mm 0.4mm;
      text-align: center;
      font-size: 6.2pt;
      font-weight: 900;
      color: #000000;
      background: #ffffff;
      line-height: 1.1;
    }
    .date-cell.alt {
      border: 0.45mm solid #111111;
      background: #e5e5e5;
    }
    .date-cell.xs {
      font-size: 5.5pt;
      padding: 0.5mm 0.2mm;
    }
    .date-fallback {
      font-size: 6pt;
      font-weight: 700;
      text-align: center;
      color: #404040;
    }

    @media print {
      html, body {
        background: #ffffff;
      }
      .toolbar {
        display: none !important;
      }
      .f4-page {
        margin: 0;
        box-shadow: none;
        width: 100%;
        height: 204mm;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>Cetak Kartu Tanda Kru Promo TMR</strong> &bull; Total ${cards.length} Kartu (${pages.length} Lembar F4 Landscape)
      <div class="toolbar-tip">Pengaturan Print: Pilih Kertas <b>F4 / Folio (215 &times; 330 mm)</b>, Orientasi <b>Landscape</b>, Skala <b>100%</b>, Centang <b>Background graphics</b>.</div>
    </div>
    <button class="toolbar-btn" onclick="window.print()">🖨️ Cetak Sekarang (F4)</button>
  </div>
  ${pagesHtml}
</body>
</html>`;

  const w = window.open('', '_blank', 'width=1180,height=800');
  if (!w) {
    alert('Pop-up diblokir browser. Izinkan pop-up untuk mencetak Kartu Tanda Kru Promo.');
    return;
  }
  w.document.open();
  w.document.write(printHtml);
  w.document.close();
};

/**
 * Cetak Kuitansi Resmi Tiket Masuk Kru & Parkir Kendaraan Promo TMR
 */
export const openKuitansiTiketKruWindow = ({
  promo,
  jumlahKru = 0,
  jumlahMotor = 0,
  jumlahMobil = 0,
  jumlahHari = 1,
  noRef = '',
  printDate = new Date()
}) => {
  const calc = calculateKruTicketBreakdown({ jumlahKru, jumlahMotor, jumlahMobil, jumlahHari });
  const dates = extractPromoDates(promo);
  const dateSummary = formatDatesSummary(dates);
  const standLabel = getStandLabelFromPromo(promo);
  const origin = window.location.origin;

  const d = printDate instanceof Date && !isNaN(printDate.getTime()) ? printDate : new Date();
  const bulanFull = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const tglCetak = `${d.getDate()} ${bulanFull[d.getMonth()]} ${d.getFullYear()}`;
  const refCode =
    noRef ||
    `KWT-KRU-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(
      Math.floor(100 + Math.random() * 900)
    )}`;

  const rows = [];
  if (calc.kru > 0) {
    rows.push(`
      <tr>
        <td>Tiket Masuk Kru Promo</td>
        <td style="text-align:center;">${calc.kru} Orang &times; ${calc.hari} Hari</td>
        <td style="text-align:right;">${formatRupiah(TARIF_KRU_PER_HARI)}</td>
        <td style="text-align:right;font-weight:800;">${formatRupiah(calc.subtotalKru)}</td>
      </tr>
    `);
  }
  if (calc.motor > 0) {
    rows.push(`
      <tr>
        <td>Tiket Parkir Motor Kru</td>
        <td style="text-align:center;">${calc.motor} Unit &times; ${calc.hari} Hari</td>
        <td style="text-align:right;">${formatRupiah(TARIF_MOTOR_PER_HARI)}</td>
        <td style="text-align:right;font-weight:800;">${formatRupiah(calc.subtotalMotor)}</td>
      </tr>
    `);
  }
  if (calc.mobil > 0) {
    rows.push(`
      <tr>
        <td>Tiket Parkir Mobil Kru</td>
        <td style="text-align:center;">${calc.mobil} Unit &times; ${calc.hari} Hari</td>
        <td style="text-align:right;">${formatRupiah(TARIF_MOBIL_PER_HARI)}</td>
        <td style="text-align:right;font-weight:800;">${formatRupiah(calc.subtotalMobil)}</td>
      </tr>
    `);
  }

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Kuitansi Tiket Kru Promo — ${escapeHtml(promo.namaPerusahaan || promo.namaProduk || '')}</title>
  <style>
    @page { size: A5 landscape; margin: 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 16px; background: #f3f4f6; font-family: 'Segoe UI', Arial, sans-serif; color: #111827; }
    .bar { max-width: 760px; margin: 0 auto 12px auto; display: flex; justify-content: flex-end; gap: 8px; }
    .btn { background: #065f46; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 800; cursor: pointer; }
    .sheet {
      max-width: 760px; margin: 0 auto; background: #ffffff;
      border: 2px solid #111827; border-radius: 10px; padding: 18px 22px;
      box-shadow: 0 4px 16px rgba(0,0,0,0.08);
    }
    .hdr { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #111827; padding-bottom: 10px; margin-bottom: 12px; }
    .hdr-left { display: flex; align-items: center; gap: 10px; }
    .hdr-left img { width: 42px; height: 42px; object-fit: contain; }
    .title { font-size: 16px; font-weight: 900; letter-spacing: 0.04em; text-transform: uppercase; }
    .sub { font-size: 11px; font-weight: 700; color: #4b5563; }
    .ref { text-align: right; font-size: 11px; }
    .ref b { display: block; font-size: 12px; font-family: monospace; }
    .meta { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 12.5px; }
    .meta td { padding: 3px 0; vertical-align: top; }
    .meta td:first-child { width: 160px; font-weight: 700; color: #374151; }
    .items { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 12px; }
    .items th, .items td { border: 1px solid #111827; padding: 6px 8px; }
    .items th { background: #f3f4f6; font-weight: 800; text-transform: uppercase; font-size: 10.5px; }
    .total-box {
      display: flex; align-items: center; justify-content: space-between;
      border: 1.5px solid #111827; background: #f9fafb; border-radius: 6px; padding: 8px 12px; margin-bottom: 14px;
    }
    .terbilang { font-size: 11.5px; font-style: italic; font-weight: 700; max-width: 68%; }
    .grand { font-size: 17px; font-weight: 900; }
    .foot { display: flex; justify-content: space-between; align-items: flex-end; font-size: 11.5px; margin-top: 8px; }
    .sig { text-align: center; min-width: 190px; }
    .sig-space { height: 48px; }
    @media print {
      body { background: #fff; padding: 0; }
      .bar { display: none !important; }
      .sheet { box-shadow: none; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="bar">
    <button class="btn" onclick="window.print()">🖨️ Cetak Kuitansi Tiket Kru</button>
  </div>
  <div class="sheet">
    <div class="hdr">
      <div class="hdr-left">
        <img src="${origin}/logo-ragunan.png" alt="Logo TMR" />
        <div>
          <div class="sub">TAMAN MARGASATWA RAGUNAN</div>
          <div class="title">KUITANSI TIKET KRU &amp; KENDARAAN PROMO</div>
        </div>
      </div>
      <div class="ref">
        No. Referensi
        <b>${escapeHtml(refCode)}</b>
      </div>
    </div>

    <table class="meta">
      <tr><td>Telah Terima Dari</td><td>: <b>${escapeHtml(promo.namaPerusahaan || '-')}</b> (${escapeHtml(promo.namaProduk || '-')})</td></tr>
      <tr><td>Lokasi Stand</td><td>: <b>${escapeHtml(standLabel)}</b></td></tr>
      <tr><td>Masa Berlaku</td><td>: <b>${escapeHtml(dateSummary)}</b> (${calc.hari} Hari)</td></tr>
    </table>

    <table class="items">
      <thead>
        <tr>
          <th style="text-align:left;">Uraian Tiket</th>
          <th>Volume</th>
          <th style="text-align:right;">Tarif Satuan</th>
          <th style="text-align:right;">Jumlah</th>
        </tr>
      </thead>
      <tbody>
        ${rows.join('') || '<tr><td colspan="4" style="text-align:center;">Belum ada rincian tiket</td></tr>'}
      </tbody>
    </table>

    <div class="total-box">
      <div class="terbilang">Terbilang: # ${escapeHtml(terbilang(calc.grandTotal))} Rupiah #</div>
      <div class="grand">${formatRupiah(calc.grandTotal)}</div>
    </div>

    <div class="foot">
      <div>
        <div>* Berlaku sebagai bukti pembayaran tiket masuk kru/kendaraan promo TMR.</div>
        <div>* Kartu Tanda Kru Promo wajib ditunjukkan di gerbang masuk.</div>
      </div>
      <div class="sig">
        <div>Jakarta, ${escapeHtml(tglCetak)}</div>
        <div>Petugas Pengelola TMR,</div>
        <div class="sig-space"></div>
        <div><b>( _______________________ )</b></div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=860,height=640');
  if (!w) {
    alert('Pop-up diblokir browser. Izinkan pop-up untuk mencetak kuitansi.');
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
};
