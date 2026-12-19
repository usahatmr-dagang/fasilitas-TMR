// src/utils/promoDateHelper.js
// Utility terpadu untuk pengolahan tanggal promo, ekstraksi tanggal event, dan validasi ketersediaan titik promo

export const monthNames = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

export const shortMonthNamesUpper = [
  "JAN", "FEB", "MAR", "APR", "MEI", "JUN",
  "JUL", "AGU", "SEP", "OKT", "NOV", "DES"
];

export const monthMap = {
  januari: 1, jan: 1,
  februari: 2, feb: 2,
  maret: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5,
  juni: 6, jun: 6,
  juli: 7, jul: 7,
  agustus: 8, agu: 8, ags: 8,
  september: 9, sep: 9,
  oktober: 10, okt: 10,
  november: 11, nov: 11,
  desember: 12, des: 12
};

// Normalisasi format tanggal ke YYYY-MM-DD
export const normalizeDateToYMD = (dateInput) => {
  if (!dateInput) return '';
  const s = String(dateInput).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (s.includes('/')) {
    const p = s.split('/');
    if (p.length === 3 && p[2].length === 4) {
      return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
    }
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return s;
};

// Format tanggal ringkas (2026-10-18 -> 18 Okt 2026)
export const formatShortDate = (dateStr) => {
  if (!dateStr) return '-';
  const norm = normalizeDateToYMD(dateStr);
  const parts = norm.split('-');
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${parseInt(d, 10)} ${shortMonths[parseInt(m, 10) - 1] || ''} ${y}`;
};

// Parsing seluruh tanggal dari teks deskriptif seperti:
// "2 titik untuk tanggal 18 Oktober 2026", "18 dan 19 Oktober 2026", "1 - 3 Mei 2026"
export const parseDatesFromText = (text) => {
  if (!text || typeof text !== 'string') return [];
  const dates = new Set();
  const str = text.trim();

  // 1. Direct YYYY-MM-DD
  const isoMatches = str.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (isoMatches) isoMatches.forEach(d => dates.add(d));

  // 2. Format DD/MM/YYYY atau DD-MM-YYYY
  const slashMatches = str.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/g);
  if (slashMatches) {
    slashMatches.forEach(m => {
      const parts = m.split(/[\/\-]/);
      if (parts.length === 3) {
        const d = parts[0].padStart(2, '0');
        const mo = parts[1].padStart(2, '0');
        const y = parts[2];
        dates.add(`${y}-${mo}-${d}`);
      }
    });
  }

  // 3. Bersihkan "X titik" agar jumlah titik tidak disangka angka hari (misal '2 titik untuk tanggal 18 Oktober')
  const cleaned = str.replace(/\b\d+\s*titik\b/gi, ' ');

  // Temukan tahun 4 digit jika ada
  const yearMatches = [...cleaned.matchAll(/\b(20\d\d)\b/g)];
  const fallbackYear = yearMatches.length > 0 ? parseInt(yearMatches[0][1], 10) : new Date().getFullYear();

  // Pola nama bulan bahasa Indonesia
  const monthRegex = /\b(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|ags|sep|okt|nov|des)\b/gi;
  
  let match;
  let lastMonthEnd = 0;
  while ((match = monthRegex.exec(cleaned)) !== null) {
    const monthKey = match[1].toLowerCase();
    const monthNum = monthMap[monthKey];
    if (!monthNum) continue;

    const monthIndex = match.index;
    const preText = cleaned.slice(Math.max(lastMonthEnd, monthIndex - 40), monthIndex);
    const postText = cleaned.slice(monthIndex + match[0].length, Math.min(cleaned.length, monthIndex + match[0].length + 20));

    // Tahun setelah bulan jika ada, misal 'Oktober 2026'
    const postYearMatch = postText.match(/^\s*(20\d\d)\b/);
    const year = postYearMatch ? parseInt(postYearMatch[1], 10) : fallbackYear;

    // Rentang hari: '18 - 20' atau '18 s/d 20' atau '18 sampai 20'
    const rangeMatch = preText.match(/\b(\d{1,2})\s*(?:-|s\/d|sd|sampai)\s*(\d{1,2})\s*$/);
    if (rangeMatch) {
      const startDay = parseInt(rangeMatch[1], 10);
      const endDay = parseInt(rangeMatch[2], 10);
      for (let day = startDay; day <= endDay; day++) {
        const y = String(year);
        const m = String(monthNum).padStart(2, '0');
        const d = String(day).padStart(2, '0');
        dates.add(`${y}-${m}-${d}`);
      }
    } else {
      // Angka hari individual sebelum bulan ini, misal '18 dan 19' atau '18'
      const daysMatches = [...preText.matchAll(/\b(\d{1,2})\b/g)];
      if (daysMatches.length > 0) {
        daysMatches.forEach(dm => {
          const day = parseInt(dm[1], 10);
          if (day >= 1 && day <= 31) {
            const y = String(year);
            const m = String(monthNum).padStart(2, '0');
            const d = String(day).padStart(2, '0');
            dates.add(`${y}-${m}-${d}`);
          }
        });
      }
    }

    lastMonthEnd = monthIndex + match[0].length;
  }

  return Array.from(dates).sort();
};

// Helper: Ekstraksi seluruh tanggal YYYY-MM-DD dari promo
// HANYA MENGGUNAKAN TANGGAL KEGIATAN PROMO (bukan tanggalTransfer pembayaran!)
export const extractPromoDates = (promo) => {
  const dates = new Set();
  if (!promo) return [];

  // 1. Array selectedDates (dari form booking pendaftaran)
  if (promo.selectedDates && Array.isArray(promo.selectedDates)) {
    promo.selectedDates.forEach(d => {
      const dStr = typeof d === 'object' && d !== null ? d.date : d;
      const norm = normalizeDateToYMD(dStr);
      if (norm) dates.add(norm);
    });
  }

  // 2. Array dates jika ada
  if (promo.dates && Array.isArray(promo.dates)) {
    promo.dates.forEach(d => {
      const norm = normalizeDateToYMD(d);
      if (norm) dates.add(norm);
    });
  }

  // 3. String deskripsi tanggalPromo (misal: "2 titik untuk tanggal 18 Oktober 2026")
  if (promo.tanggalPromo) {
    const parsed = parseDatesFromText(promo.tanggalPromo);
    parsed.forEach(d => dates.add(d));
  }

  // CATATAN KRUSIAL:
  // promo.tanggalTransfer SENGAJA TIDAK dimasukkan ke sini!
  // tanggalTransfer adalah tanggal bukti setor uang bank, bukan tanggal pelaksanaan promo di lapangan!

  return Array.from(dates).sort();
};

// Helper: Cek apakah promo aktif pada tanggal tertentu (YYYY-MM-DD)
export const isPromoOnDate = (promo, targetDateYMD) => {
  if (!promo || !targetDateYMD) return false;
  const normTarget = normalizeDateToYMD(targetDateYMD);

  const dates = extractPromoDates(promo);
  if (dates.length > 0) {
    return dates.includes(normTarget);
  }

  // Fallback cadangan jika teks tanggalPromo tidak ter-parse
  if (promo.tanggalPromo) {
    const parts = normTarget.split('-');
    if (parts.length === 3) {
      const [, m, d] = parts;
      const mIdx = parseInt(m, 10) - 1;
      const monthName = monthNames[mIdx] || '';
      const dayNum = parseInt(d, 10);
      
      const cleaned = String(promo.tanggalPromo).replace(/\b\d+\s*titik\b/gi, ' ').toLowerCase();
      const dayRegex = new RegExp(`\\b${dayNum}\\b`);
      if (dayRegex.test(cleaned) && cleaned.includes(monthName.toLowerCase())) {
        return true;
      }
    }
  }

  return false;
};

// Helper: Menentukan jumlah titik yang diminta promo pada tanggal tertentu
export const getPromoRequestedTitikQty = (promo, dateYMD) => {
  if (!promo) return 1;
  const normDate = dateYMD ? normalizeDateToYMD(dateYMD) : '';
  
  if (normDate && promo.selectedDates && Array.isArray(promo.selectedDates)) {
    const match = promo.selectedDates.find(d => {
      const dStr = typeof d === 'object' && d !== null ? d.date : d;
      return normalizeDateToYMD(dStr) === normDate;
    });
    if (match && typeof match === 'object' && match.titik) {
      const q = parseInt(match.titik, 10);
      if (!isNaN(q) && q > 0) return q;
    }
  }

  if (promo.jumlahTitik) {
    const q = parseInt(promo.jumlahTitik, 10);
    if (!isNaN(q) && q > 0) return q;
  }

  if (promo.tanggalPromo) {
    const m = String(promo.tanggalPromo).match(/(\d+)\s*titik/i);
    if (m) {
      const q = parseInt(m[1], 10);
      if (!isNaN(q) && q > 0) return q;
    }
  }

  return 1;
};

// Helper: Menentukan apakah promo memasang banner pada tanggal tertentu
export const hasPromoBannerOnDate = (promo, dateYMD) => {
  if (!promo) return false;
  const normDate = dateYMD ? normalizeDateToYMD(dateYMD) : '';
  
  if (normDate && promo.selectedDates && Array.isArray(promo.selectedDates)) {
    const match = promo.selectedDates.find(d => {
      const dStr = typeof d === 'object' && d !== null ? d.date : d;
      return normalizeDateToYMD(dStr) === normDate;
    });
    if (match && typeof match === 'object' && match.banner) {
      if (parseInt(match.banner, 10) > 0) return true;
    }
  }

  if (promo.hasBanner) return true;
  if (parseInt(promo.jumlahBanner, 10) > 0) return true;

  return false;
};

// Helper: Menentukan jumlah banner promo pada tanggal tertentu
export const getPromoBannerCountOnDate = (promo, dateYMD) => {
  if (!promo) return 0;
  const normDate = dateYMD ? normalizeDateToYMD(dateYMD) : '';
  
  if (normDate && promo.selectedDates && Array.isArray(promo.selectedDates)) {
    const match = promo.selectedDates.find(d => {
      const dStr = typeof d === 'object' && d !== null ? d.date : d;
      return normalizeDateToYMD(dStr) === normDate;
    });
    if (match && typeof match === 'object' && match.banner) {
      const b = parseInt(match.banner, 10);
      if (!isNaN(b) && b > 0) return b;
    }
  }

  const b = parseInt(promo.jumlahBanner, 10);
  if (!isNaN(b) && b > 0) return b;
  return promo.hasBanner ? 1 : 0;
};

// Helper: Ringkasan teks rentang tanggal berderet rapi (bulan 3 huruf agar ringkas di peta)
// Contoh: "24-27, 31 DES 2026, 1-3, 9-10 JAN 2027"
export const formatDatesSummary = (dateStrings) => {
  if (!dateStrings || dateStrings.length === 0) return '-';
  const sorted = [...new Set(dateStrings.map(normalizeDateToYMD).filter(Boolean))].sort();
  const byMonthYear = new Map();

  sorted.forEach(dStr => {
    const parts = dStr.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      const mIdx = parseInt(m, 10) - 1;
      const dayNum = parseInt(d, 10);
      if (mIdx >= 0 && mIdx < 12 && !isNaN(dayNum)) {
        const key = `${y}-${m}`;
        if (!byMonthYear.has(key)) {
          byMonthYear.set(key, { label: `${shortMonthNamesUpper[mIdx]} ${y}`, days: [] });
        }
        byMonthYear.get(key).days.push(dayNum);
      }
    }
  });

  const monthParts = [];
  for (const { label, days } of byMonthYear.values()) {
    const uniqueDays = [...new Set(days)].sort((a, b) => a - b);
    if (uniqueDays.length === 0) continue;

    const ranges = [];
    let start = uniqueDays[0];
    let end = uniqueDays[0];

    for (let i = 1; i < uniqueDays.length; i++) {
      if (uniqueDays[i] === end + 1) {
        end = uniqueDays[i];
      } else {
        ranges.push(start === end ? `${start}` : `${start}-${end}`);
        start = uniqueDays[i];
        end = uniqueDays[i];
      }
    }
    ranges.push(start === end ? `${start}` : `${start}-${end}`);
    monthParts.push(`${ranges.join(', ')} ${label}`);
  }

  return monthParts.length > 0 ? monthParts.join(', ') : '-';
};

// Helper: Menghitung rentang tanggal YYYY-MM-DD
export const generateDatesRange = (startDateStr, endDateStr) => {
  if (!startDateStr) return [];
  if (!endDateStr) return [startDateStr];
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return [startDateStr];

  const dates = [];
  const curr = new Date(start);
  while (curr <= end) {
    const y = curr.getFullYear();
    const m = String(curr.getMonth() + 1).padStart(2, '0');
    const d = String(curr.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
};

// Helper: Mengambil kebutuhan jumlah titik maksimal per hari dari sebuah promo
// Memprioritaskan isian per tanggal (selectedDates[].titik) karena di form publik jumlahTitik bisa tetap '1'
export const getPromoMaxRequestedTitikQty = (promo, targetDates = []) => {
  if (!promo) return 1;
  let maxQty = 0;

  if (Array.isArray(promo.selectedDates) && promo.selectedDates.length > 0) {
    const targetSet = Array.isArray(targetDates) && targetDates.length > 0
      ? new Set(targetDates.map(normalizeDateToYMD))
      : null;

    promo.selectedDates.forEach(d => {
      if (typeof d === 'object' && d !== null) {
        const dNorm = normalizeDateToYMD(d.date);
        if (!targetSet || (dNorm && targetSet.has(dNorm))) {
          const q = parseInt(d.titik, 10);
          if (!isNaN(q) && q > maxQty) maxQty = q;
        }
      }
    });
  }

  if (maxQty > 0) return maxQty;

  const fromField = parseInt(promo.jumlahTitik, 10);
  if (!isNaN(fromField) && fromField > 0) return fromField;

  if (promo.tanggalPromo) {
    const matches = [...String(promo.tanggalPromo).matchAll(/(\d+)\s*titik/gi)];
    matches.forEach(m => {
      const q = parseInt(m[1], 10);
      if (!isNaN(q) && q > maxQty) maxQty = q;
    });
  }

  return Math.max(1, maxQty);
};

// Helper: Format tampilan gabungan Nama Produk & Nama Perusahaan/CV agar tidak tertukar
// Contoh: "Es Potong Singapore (Es pot dhorid)" — jika sama persis tampilkan sekali saja
export const formatPromoDisplayName = (brand = '', produk = '') => {
  const b = String(brand || '').trim();
  const p = String(produk || '').trim();
  if (!b && !p) return 'Promo';
  if (!b) return p;
  if (!p) return b;
  if (b.toLowerCase() === p.toLowerCase()) return p;
  return `${p} (${b})`;
};

// Helper: Mengambil peta jumlah titik yang diajukan per tanggal { 'YYYY-MM-DD': qty }
// Mendukung skenario variasi jumlah titik per hari (misal: tgl 1,2,5 = 1 titik; tgl 3,4 = 2 titik)
export const getPromoDateQtyMap = (promo, targetDates = []) => {
  const result = {};
  if (!promo) return result;
  const dates = Array.isArray(targetDates) && targetDates.length > 0
    ? [...new Set(targetDates.map(normalizeDateToYMD).filter(Boolean))].sort()
    : extractPromoDates(promo);

  dates.forEach(dStr => {
    const q = getPromoRequestedTitikQty(promo, dStr);
    result[dStr] = Math.max(1, q || 1);
  });
  return result;
};

// Helper: Cek apakah sebuah promo memiliki variasi jumlah titik antar tanggal (misal ada yg 1 titik dan ada yg 2 titik)
export const hasVariableTitikPerDate = (dateQtyMap = {}) => {
  const values = Object.values(dateQtyMap);
  if (values.length <= 1) return false;
  return new Set(values).size > 1;
};

// Helper: Ringkasan jadwal berderet berdasarkan jumlah titik per hari
// Jika sama semua -> "25-27 Desember 2026"
// Jika beda per hari -> "1-2, 5 Jan 2027 (1 titik) • 3-4 Jan 2027 (2 titik)"
export const formatPerDateQtySummary = (dateQtyMap = {}) => {
  const entries = Object.entries(dateQtyMap).filter(([, qty]) => qty > 0);
  if (entries.length === 0) return '-';

  const byQty = new Map();
  entries.forEach(([dStr, qty]) => {
    if (!byQty.has(qty)) byQty.set(qty, []);
    byQty.get(qty).push(dStr);
  });

  if (byQty.size === 1) {
    const [dates] = byQty.values();
    return formatDatesSummary(dates);
  }

  return Array.from(byQty.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([qty, dates]) => `${formatDatesSummary(dates)} (${qty} titik)`)
    .join(' • ');
};

// Helper: Tanggal efektif untuk 1 baris alokasi (jika alloc.dates kosong -> seluruh promoDates)
export const getAllocationEffectiveDates = (alloc, promoDates = []) => {
  const baseDates = Array.isArray(promoDates) ? promoDates : [];
  if (alloc && Array.isArray(alloc.dates) && alloc.dates.length > 0) {
    const norm = [...new Set(alloc.dates.map(normalizeDateToYMD).filter(Boolean))].sort();
    if (baseDates.length > 0) {
      const baseSet = new Set(baseDates);
      return norm.filter(d => baseSet.has(d));
    }
    return norm;
  }
  return baseDates;
};

// Helper: Normalisasi alokasi pemecahan titik per promo (kompatibel dengan titikIds lama maupun titikAllocations baru + dates opsional)
// Output: [{ titikId: 'TP-009', qty: 3, dates: null | ['2027-01-03', '2027-01-04'] }]
export const getPromoTitikAllocations = (promo, validTitikIds = null) => {
  if (!promo) return [];
  const list = [];

  if (Array.isArray(promo.titikAllocations) && promo.titikAllocations.length > 0) {
    const merged = new Map();
    promo.titikAllocations.forEach(item => {
      if (!item || !item.titikId) return;
      const tId = String(item.titikId).trim();
      if (!tId) return;
      if (validTitikIds && !validTitikIds.has(tId)) return;
      const qty = Math.max(1, parseInt(item.qty, 10) || 1);
      const normDates = Array.isArray(item.dates) && item.dates.length > 0
        ? [...new Set(item.dates.map(normalizeDateToYMD).filter(Boolean))].sort()
        : null;
      const key = `${tId}::${normDates ? normDates.join(',') : 'ALL'}`;
      if (merged.has(key)) {
        merged.get(key).qty += qty;
      } else {
        merged.set(key, { titikId: tId, qty, dates: normDates });
      }
    });
    return Array.from(merged.values());
  }

  let rawIds = [];
  if (Array.isArray(promo.titikIds) && promo.titikIds.length > 0) {
    rawIds = promo.titikIds.filter(Boolean);
  } else if (promo.titikId) {
    rawIds = [promo.titikId];
  }
  const seen = new Set();
  rawIds.forEach(id => {
    const tId = String(id).trim();
    if (!tId || seen.has(tId)) return;
    if (validTitikIds && !validTitikIds.has(tId)) return;
    seen.add(tId);
    list.push({ titikId: tId, qty: 1, dates: null });
  });

  return list;
};

// Helper: Hitung sisa kuota titik per tanggal yang belum ditempatkan
export const getRemainingDateQtyMap = (promo, upcomingDates = [], validTitikIds = null) => {
  const requestedMap = getPromoDateQtyMap(promo, upcomingDates);
  const allocs = getPromoTitikAllocations(promo, validTitikIds);
  const allocatedMap = {};
  const remainingMap = {};

  Object.keys(requestedMap).forEach(dStr => {
    allocatedMap[dStr] = 0;
  });

  allocs.forEach(alloc => {
    const effDates = getAllocationEffectiveDates(alloc, Object.keys(requestedMap));
    effDates.forEach(dStr => {
      if (allocatedMap[dStr] !== undefined) {
        allocatedMap[dStr] += alloc.qty;
      }
    });
  });

  Object.keys(requestedMap).forEach(dStr => {
    remainingMap[dStr] = Math.max(0, requestedMap[dStr] - (allocatedMap[dStr] || 0));
  });

  const remainingDates = Object.keys(remainingMap).filter(d => remainingMap[d] > 0).sort();
  const maxRemainingQty = remainingDates.reduce((m, d) => Math.max(m, remainingMap[d]), 0);
  const minRemainingQtyOnPendingDates = remainingDates.length > 0
    ? remainingDates.reduce((m, d) => Math.min(m, remainingMap[d]), Infinity)
    : 0;
  const totalRequestedSlotDays = Object.values(requestedMap).reduce((s, q) => s + q, 0);
  const totalAllocatedSlotDays = Object.keys(requestedMap).reduce(
    (s, d) => s + Math.min(requestedMap[d], allocatedMap[d] || 0),
    0
  );

  return {
    requestedMap,
    allocatedMap,
    remainingMap,
    remainingDates,
    maxRemainingQty,
    minRemainingQtyOnPendingDates,
    totalRequestedSlotDays,
    totalAllocatedSlotDays,
    hasRemaining: remainingDates.length > 0
  };
};

// Helper: Total jumlah titik/slot yang sudah ditempatkan dari seluruh pecahan
export const getTotalAllocatedQty = (promo, validTitikIds = null) => {
  return getPromoTitikAllocations(promo, validTitikIds).reduce((sum, a) => sum + a.qty, 0);
};

// Helper: Membangun payload Firestore yang sinkron antara titikAllocations, titikIds, dan titikId
export const buildTitikAllocationPayload = (allocations = [], allPromoDates = []) => {
  const allDatesSorted = Array.isArray(allPromoDates) && allPromoDates.length > 0
    ? [...new Set(allPromoDates.map(normalizeDateToYMD).filter(Boolean))].sort()
    : [];

  const merged = new Map();
  (allocations || []).forEach(item => {
    if (!item || !item.titikId) return;
    const tId = String(item.titikId).trim();
    const qty = parseInt(item.qty, 10) || 0;
    if (!tId || qty <= 0) return;

    let normDates = Array.isArray(item.dates) && item.dates.length > 0
      ? [...new Set(item.dates.map(normalizeDateToYMD).filter(Boolean))].sort()
      : null;

    // Jika tanggal yang dipilih sama persis dengan seluruh tanggal promo, simpan tanpa field dates agar ringkas
    if (
      normDates &&
      allDatesSorted.length > 0 &&
      normDates.length === allDatesSorted.length &&
      normDates.every((d, i) => d === allDatesSorted[i])
    ) {
      normDates = null;
    }

    const key = `${tId}::${normDates ? normDates.join(',') : 'ALL'}`;
    if (merged.has(key)) {
      merged.get(key).qty += qty;
    } else {
      merged.set(key, normDates ? { titikId: tId, qty, dates: normDates } : { titikId: tId, qty });
    }
  });

  const normalized = Array.from(merged.values());
  const titikIds = [...new Set(normalized.map(a => a.titikId))];
  return {
    titikAllocations: normalized,
    titikIds,
    titikId: titikIds[0] || ''
  };
};
