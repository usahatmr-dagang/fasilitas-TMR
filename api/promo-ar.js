import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc as firestoreDoc, getDoc } from 'firebase/firestore';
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

async function ensureApiAuth() {
  if (auth.currentUser) return;
  const email = process.env.FIREBASE_API_EMAIL || "api_service@ragunan.com";
  const password = process.env.FIREBASE_API_PASSWORD || "SandiApiRahasia123!";
  await signInWithEmailAndPassword(auth, email, password);
}

/**
 * Endpoint publik aman KHUSUS untuk halaman WebAR Promo (/ar-promo).
 * - HANYA mengembalikan informasi penempatan titik yang aman untuk publik:
 *   id, namaPerusahaan, namaProduk, titikAllocations, titikIds, titikId, selectedDates, dates, tanggalPromo, jumlahTitik, hasBanner, jumlahBanner.
 * - TIDAK PERNAH mengirimkan noHp, nominal transfer, bukti transfer, noReferensi, atau link PKS.
 * - Mendukung ?photoTitikId=TP-001 untuk mengambil foto kustom / foto simulasi tenda AI secara on-demand.
 */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    await ensureApiAuth();

    // Mode 1: On-demand ambil foto kustom & foto simulasi tenda AI untuk 1 titik stand
    const photoTitikId = req.query?.photoTitikId;
    if (photoTitikId) {
      const snap = await getDoc(firestoreDoc(db, 'titikPromoPhotos', String(photoTitikId)));
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
      if (!snap.exists()) {
        return res.status(200).json({
          success: true,
          titikId: String(photoTitikId),
          aiTentPhoto: null,
          customPhotos: [],
          removedDefaultPhotos: []
        });
      }
      const data = snap.data() || {};
      return res.status(200).json({
        success: true,
        titikId: String(photoTitikId),
        aiTentPhoto: data.aiTentPhoto || null,
        customPhotos: Array.isArray(data.customPhotos) ? data.customPhotos : [],
        removedDefaultPhotos: Array.isArray(data.removedDefaultPhotos) ? data.removedDefaultPhotos : []
      });
    }

    // Mode 2: Daftar publik aman promo yang sudah ditempatkan di titik stand
    // Opsional ?titikIds=TP-011,TP-012,TP-013 agar halaman PIC super ringan (hanya kiri-kanan stand)
    const rawTitikFilter = String(req.query?.titikIds || '').trim();
    const filterSet = rawTitikFilter
      ? new Set(
          rawTitikFilter
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        )
      : null;

    const snapshot = await getDocs(collection(db, 'promoList'));
    const publicPlacements = [];

    snapshot.forEach((d) => {
      const data = d.data() || {};
      const hasPlacement =
        (Array.isArray(data.titikAllocations) && data.titikAllocations.length > 0) ||
        (Array.isArray(data.titikIds) && data.titikIds.length > 0) ||
        Boolean(data.titikId);

      if (!hasPlacement) return;

      if (filterSet) {
        const promoTitikIds = [];
        if (Array.isArray(data.titikAllocations)) {
          data.titikAllocations.forEach((a) => {
            if (a?.titikId) promoTitikIds.push(a.titikId);
          });
        }
        if (Array.isArray(data.titikIds)) {
          data.titikIds.forEach((id) => {
            if (id) promoTitikIds.push(id);
          });
        }
        if (data.titikId) promoTitikIds.push(data.titikId);
        const matches = promoTitikIds.some((id) => filterSet.has(id));
        if (!matches) return;
      }

      publicPlacements.push({
        id: d.id,
        namaPerusahaan: data.namaPerusahaan || '',
        namaProduk: data.namaProduk || '',
        titikAllocations: Array.isArray(data.titikAllocations) ? data.titikAllocations : null,
        titikIds: Array.isArray(data.titikIds) ? data.titikIds : null,
        titikId: data.titikId || '',
        selectedDates: Array.isArray(data.selectedDates) ? data.selectedDates : null,
        dates: Array.isArray(data.dates) ? data.dates : null,
        tanggalPromo: data.tanggalPromo || '',
        jumlahTitik: data.jumlahTitik || '1',
        hasBanner: Boolean(data.hasBanner),
        jumlahBanner: data.jumlahBanner || '0'
      });
    });

    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res.status(200).json({
      success: true,
      total: publicPlacements.length,
      data: publicPlacements
    });
  } catch (error) {
    console.error('Error api/promo-ar:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memuat data AR Promo.'
    });
  }
}
