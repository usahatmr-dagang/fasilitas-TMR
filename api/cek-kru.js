import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  doc as firestoreDoc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where
} from 'firebase/firestore';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyDRPLoFws3I_JoagIKpdj28JSX4hw_DvUk",
  authDomain: "fasilitas-tmr.firebaseapp.com",
  projectId: "fasilitas-tmr",
  storageBucket: "fasilitas-tmr.firebasestorage.app",
  messagingSenderId: "905355425334",
  appId: "1:905355425334:web:71aa3289c7cb54e1a60a97"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);
const auth = getAuth(app);

const DEFAULT_GATE_PIN = '123456';

async function ensureApiAuth() {
  if (auth.currentUser) return;
  const email = process.env.FIREBASE_API_EMAIL || "api_service@ragunan.com";
  const password = process.env.FIREBASE_API_PASSWORD || "SandiApiRahasia123!";
  await signInWithEmailAndPassword(auth, email, password);
}

// Tanggal & jam lokal Jakarta (WIB = UTC+7) agar tidak meleset di server Vercel UTC
function getJakartaNow() {
  const now = new Date();
  const wibMs = now.getTime() + 7 * 60 * 60 * 1000;
  const d = new Date(wibMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return {
    ymd: `${y}-${m}-${day}`,
    timeWIB: `${hh}:${mm} WIB`,
    iso: now.toISOString()
  };
}

const MONTH_MAP = {
  januari: 1, jan: 1, februari: 2, feb: 2, maret: 3, mar: 3,
  april: 4, apr: 4, mei: 5, juni: 6, jun: 6, juli: 7, jul: 7,
  agustus: 8, agu: 8, ags: 8, september: 9, sep: 9,
  oktober: 10, okt: 10, november: 11, nov: 11, desember: 12, des: 12
};

const SHORT_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];

function normalizeYMD(val) {
  if (!val) return '';
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (s.includes('/')) {
    const p = s.split('/');
    if (p.length === 3 && p[2].length === 4) {
      return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
    }
  }
  return '';
}

function extractDatesServer(promo) {
  const set = new Set();
  if (!promo) return [];
  if (Array.isArray(promo.selectedDates)) {
    promo.selectedDates.forEach(item => {
      const raw = typeof item === 'object' && item !== null ? item.date : item;
      const n = normalizeYMD(raw);
      if (n) set.add(n);
    });
  }
  if (Array.isArray(promo.dates)) {
    promo.dates.forEach(item => {
      const n = normalizeYMD(item);
      if (n) set.add(n);
    });
  }
  if (set.size === 0 && promo.tanggalPromo) {
    const str = String(promo.tanggalPromo).replace(/\b\d+\s*titik\b/gi, ' ');
    const yearMatch = str.match(/\b(20\d\d)\b/);
    const fallbackYear = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();
    const monthRegex = /\b(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|ags|sep|okt|nov|des)\b/gi;
    let m;
    let lastEnd = 0;
    while ((m = monthRegex.exec(str)) !== null) {
      const mo = MONTH_MAP[m[1].toLowerCase()];
      if (!mo) continue;
      const pre = str.slice(Math.max(lastEnd, m.index - 40), m.index);
      const post = str.slice(m.index + m[0].length, m.index + m[0].length + 15);
      const postY = post.match(/^\s*(20\d\d)\b/);
      const yr = postY ? parseInt(postY[1], 10) : fallbackYear;
      const rangeM = pre.match(/\b(\d{1,2})\s*(?:-|s\/d|sd|sampai)\s*(\d{1,2})\s*$/);
      if (rangeM) {
        for (let d = parseInt(rangeM[1], 10); d <= parseInt(rangeM[2], 10); d++) {
          set.add(`${yr}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
        }
      } else {
        const nums = [...pre.matchAll(/\b(\d{1,2})\b/g)];
        nums.forEach(nm => {
          const d = parseInt(nm[1], 10);
          if (d >= 1 && d <= 31) {
            set.add(`${yr}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
          }
        });
      }
      lastEnd = m.index + m[0].length;
    }
  }
  return Array.from(set).sort();
}

function formatCompactDates(dates) {
  if (!dates || dates.length === 0) return '-';
  const byMY = new Map();
  dates.forEach(dStr => {
    const [y, m, d] = dStr.split('-');
    const key = `${y}-${m}`;
    const label = `${SHORT_MONTHS[parseInt(m, 10) - 1] || m} ${y}`;
    if (!byMY.has(key)) byMY.set(key, { label, days: [] });
    byMY.get(key).days.push(parseInt(d, 10));
  });
  const parts = [];
  for (const { label, days } of byMY.values()) {
    const uniq = [...new Set(days)].sort((a, b) => a - b);
    const ranges = [];
    let s = uniq[0];
    let e = uniq[0];
    for (let i = 1; i < uniq.length; i++) {
      if (uniq[i] === e + 1) {
        e = uniq[i];
      } else {
        ranges.push(s === e ? `${s}` : `${s}-${e}`);
        s = uniq[i];
        e = uniq[i];
      }
    }
    ranges.push(s === e ? `${s}` : `${s}-${e}`);
    parts.push(`${ranges.join(', ')} ${label}`);
  }
  return parts.join(', ');
}

function buildStandLabel(promo) {
  const ids = [];
  if (Array.isArray(promo.titikAllocations) && promo.titikAllocations.length > 0) {
    promo.titikAllocations.forEach(a => {
      if (a?.titikId && !ids.includes(a.titikId)) ids.push(a.titikId);
    });
  } else if (Array.isArray(promo.titikIds) && promo.titikIds.length > 0) {
    promo.titikIds.forEach(id => {
      if (id && !ids.includes(id)) ids.push(id);
    });
  } else if (promo.titikId) {
    ids.push(promo.titikId);
  }
  if (ids.length === 0) return 'AREA PROMO TMR';
  return ids
    .map(id => {
      const n = parseInt(String(id).replace(/\D/g, ''), 10);
      return isNaN(n) ? id : `STAND ${String(n).padStart(2, '0')}`;
    })
    .join(' & ');
}

async function getActiveGatePin() {
  try {
    const pinSnap = await getDoc(firestoreDoc(db, 'appConfig', 'kruGateConfig'));
    if (pinSnap.exists() && pinSnap.data()?.pin) {
      return String(pinSnap.data().pin).trim();
    }
  } catch {
    // fallback default PIN
  }
  return DEFAULT_GATE_PIN;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-gate-pin');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    await ensureApiAuth();
    const nowWIB = getJakartaNow();
    const activePin = await getActiveGatePin();

    const headerPin = String(req.headers['x-gate-pin'] || '').trim();

    // Mode Validasi PIN Petugas sebelum membuka kamera scanner (GET /api/cek-kru?action=verifyPin)
    if (req.method === 'GET' && req.query?.action === 'verifyPin') {
      if (!headerPin || headerPin !== activePin) {
        return res.status(403).json({
          success: false,
          message: 'PIN petugas gerbang salah.'
        });
      }
      return res.status(200).json({
        success: true,
        todayYMD: nowWIB.ymd,
        currentTimeWIB: nowWIB.timeWIB
      });
    }

    // Mode Ringkasan Scan Harian untuk Admin (GET /api/cek-kru?summaryDate=YYYY-MM-DD)
    if (req.method === 'GET' && req.query?.summaryDate) {
      if (!headerPin || headerPin !== activePin) {
        return res.status(403).json({ success: false, message: 'Akses ditolak. PIN petugas diperlukan.' });
      }
      const targetDate = normalizeYMD(req.query.summaryDate) || nowWIB.ymd;
      const snap = await getDocs(
        query(collection(db, 'kruScanLogs'), where('date', '==', targetDate))
      );
      const byPromo = {};
      snap.forEach(d => {
        const data = d.data() || {};
        if (!data.promoId) return;
        if (!byPromo[data.promoId]) byPromo[data.promoId] = [];
        byPromo[data.promoId].push({
          kruNo: data.kruNo,
          scannedTimeWIB: data.scannedTimeWIB || '',
          gateOfficer: data.gateOfficer || ''
        });
      });
      return res.status(200).json({
        success: true,
        date: targetDate,
        byPromo
      });
    }

    // Mode Verifikasi Kartu QR (GET /api/cek-kru?p=<promoId>&k=<kruNo>) — WAJIB PIN Petugas
    if (req.method === 'GET') {
      if (!headerPin || headerPin !== activePin) {
        return res.status(403).json({
          success: false,
          authRequired: true,
          message: 'Akses khusus petugas gerbang. Silakan masukkan PIN petugas terlebih dahulu.'
        });
      }
      const promoId = String(req.query?.p || '').trim();
      const kruNo = Math.max(1, parseInt(req.query?.k, 10) || 1);
      if (!promoId) {
        return res.status(400).json({ success: false, message: 'Parameter kartu tidak lengkap.' });
      }

      const promoSnap = await getDoc(firestoreDoc(db, 'promoList', promoId));
      if (!promoSnap.exists()) {
        return res.status(404).json({
          success: false,
          notFound: true,
          message: 'Kartu tidak terdaftar atau data promo sudah tidak aktif di sistem TMR.'
        });
      }

      const promo = promoSnap.data() || {};
      const kruTicket = promo.kruTicket || {};
      const totalKru = Math.max(1, parseInt(kruTicket.jumlahKru, 10) || kruNo);
      const validDates = extractDatesServer(promo);
      const isValidToday = validDates.includes(nowWIB.ymd);
      const isKruNumberValid = kruNo >= 1 && kruNo <= totalKru;

      const scanDocId = `${promoId}_k${kruNo}_${nowWIB.ymd}`;
      const scanSnap = await getDoc(firestoreDoc(db, 'kruScanLogs', scanDocId));
      const scanData = scanSnap.exists() ? scanSnap.data() : null;

      return res.status(200).json({
        success: true,
        todayYMD: nowWIB.ymd,
        currentTimeWIB: nowWIB.timeWIB,
        card: {
          promoId,
          kruNo,
          totalKru,
          isKruNumberValid,
          namaPerusahaan: promo.namaPerusahaan || '-',
          namaProduk: promo.namaProduk || promo.namaPerusahaan || '-',
          standLabel: buildStandLabel(promo),
          validDates,
          dateSummary: formatCompactDates(validDates),
          isValidToday,
          statusBayarKru: kruTicket.statusBayar || 'Belum Diatur',
          jumlahMotor: parseInt(kruTicket.jumlahMotor, 10) || 0,
          jumlahMobil: parseInt(kruTicket.jumlahMobil, 10) || 0
        },
        scanStatus: scanData
          ? {
              scannedToday: true,
              scannedAt: scanData.scannedAt || '',
              scannedTimeWIB: scanData.scannedTimeWIB || '',
              gateOfficer: scanData.gateOfficer || 'Petugas Gerbang'
            }
          : {
              scannedToday: false
            }
      });
    }

    // Mode Check-In Scan Gerbang (POST /api/cek-kru)
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const promoId = String(body.promoId || '').trim();
      const kruNo = Math.max(1, parseInt(body.kruNo, 10) || 1);
      const pin = String(body.pin || headerPin || '').trim();
      const gateOfficer = String(body.gateOfficer || 'Petugas Gerbang').trim().slice(0, 60);

      if (!promoId) {
        return res.status(400).json({ success: false, message: 'ID kartu tidak valid.' });
      }

      if (pin !== activePin) {
        return res.status(403).json({ success: false, message: 'PIN petugas gerbang salah.' });
      }

      const promoSnap = await getDoc(firestoreDoc(db, 'promoList', promoId));
      if (!promoSnap.exists()) {
        return res.status(404).json({ success: false, message: 'Data promo tidak ditemukan.' });
      }

      const promo = promoSnap.data() || {};
      const validDates = extractDatesServer(promo);
      if (!validDates.includes(nowWIB.ymd)) {
        return res.status(400).json({
          success: false,
          message: `Kartu tidak berlaku hari ini (${nowWIB.ymd}). Masa berlaku: ${formatCompactDates(validDates)}.`
        });
      }

      const scanDocId = `${promoId}_k${kruNo}_${nowWIB.ymd}`;
      const scanRef = firestoreDoc(db, 'kruScanLogs', scanDocId);
      const existing = await getDoc(scanRef);
      if (existing.exists()) {
        const ex = existing.data();
        return res.status(200).json({
          success: true,
          alreadyScanned: true,
          scanStatus: {
            scannedToday: true,
            scannedAt: ex.scannedAt || '',
            scannedTimeWIB: ex.scannedTimeWIB || '',
            gateOfficer: ex.gateOfficer || 'Petugas Gerbang'
          }
        });
      }

      const kruTicket = promo.kruTicket || {};
      const totalKru = Math.max(1, parseInt(kruTicket.jumlahKru, 10) || kruNo);
      const logPayload = {
        promoId,
        kruNo,
        totalKru,
        date: nowWIB.ymd,
        scannedAt: nowWIB.iso,
        scannedTimeWIB: nowWIB.timeWIB,
        gateOfficer,
        namaPerusahaan: promo.namaPerusahaan || '',
        namaProduk: promo.namaProduk || ''
      };

      await setDoc(scanRef, logPayload);

      return res.status(200).json({
        success: true,
        alreadyScanned: false,
        scanStatus: {
          scannedToday: true,
          scannedAt: logPayload.scannedAt,
          scannedTimeWIB: logPayload.scannedTimeWIB,
          gateOfficer: logPayload.gateOfficer
        }
      });
    }

    return res.status(405).json({ success: false, message: 'Method not allowed' });
  } catch (error) {
    console.error('Error api/cek-kru:', error);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server verifikasi.' });
  }
}
