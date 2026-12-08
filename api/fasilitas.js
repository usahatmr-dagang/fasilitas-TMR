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

function getBaseOrigin(req) {
    const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const host = (req.headers['x-forwarded-host'] || req.headers.host || 'fasilitas-tmr.vercel.app').split(',')[0].trim();
    return `${proto}://${host}`;
}

function isDataUri(val) {
    return typeof val === 'string' && val.trim().startsWith('data:');
}

function isHttpUrl(val) {
    return typeof val === 'string' && /^https?:\/\//i.test(val.trim());
}

function stripRawBase64Fields(obj) {
    const clean = {};
    for (const [key, val] of Object.entries(obj || {})) {
        if (isDataUri(val)) {
            // Jangan kirim string base64 mentah (ratusan KB per baris) di response list JSON
            continue;
        }
        clean[key] = val;
    }
    return clean;
}

function serveBase64OrRedirect(res, rawVal, safeName) {
    if (!rawVal || rawVal === 'dummy') {
        return res.status(404).json({ success: false, message: 'Bukti transfer tidak ditemukan' });
    }
    if (isHttpUrl(rawVal)) {
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
        return res.redirect(302, rawVal.trim());
    }
    if (isDataUri(rawVal)) {
        const match = rawVal.trim().match(/^data:([^;]+);base64,(.+)$/s);
        if (!match) {
            return res.status(400).json({ success: false, message: 'Format bukti transfer tidak valid' });
        }
        const mimeType = match[1] || 'image/jpeg';
        const buffer = Buffer.from(match[2], 'base64');
        const ext = mimeType.includes('pdf') ? 'pdf' : mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';

        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Disposition', `inline; filename="${safeName}.${ext}"`);
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
        return res.status(200).send(buffer);
    }
    return res.status(404).json({ success: false, message: 'Format bukti transfer tidak didukung' });
}

function normalizeDate(dateStr) {
    if (!dateStr) return '';
    if (typeof dateStr !== 'string') return '';
    const cleanStr = dateStr.trim();
    if (cleanStr.includes('/')) {
        const parts = cleanStr.split(' ')[0].split('/');
        if (parts.length === 3) {
            const y = parts[2].length === 4 ? parts[2] : (parts[0].length === 4 ? parts[0] : parts[2]);
            const m = parts[1].padStart(2, '0');
            const d = (parts[2].length === 4 ? parts[0] : parts[2]).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
    }
    const mYmd = cleanStr.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if (mYmd) {
        return `${mYmd[1]}-${String(mYmd[2]).padStart(2, '0')}-${String(mYmd[3]).padStart(2, '0')}`;
    }
    try {
        const d = new Date(cleanStr.replace(/WIB|WITA|WIT/i, '').trim());
        if (!isNaN(d.getTime())) {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${day}`;
        }
    } catch(e) {}
    return cleanStr;
}

function transformSewaDoc(doc, baseOrigin) {
    const d = doc.data();
    const cleanDoc = stripRawBase64Fields(d);
    const transactions = [];

    const rawTotal = Number(d.total_biaya) || 0;
    const hasBuktiLokasi = Boolean(d.buktiTransferDocUrl || d.bukti_transfer);
    const hasBuktiListrik = Boolean(d.buktiTransferListrikDocUrl || d.bukti_transfer_listrik);

    // Ganti string base64 mentah menjadi URL on-demand ringan (~85 byte vs ~200 KB)
    const safeBuktiLokasi = isDataUri(d.bukti_transfer)
        ? `${baseOrigin}/api/fasilitas?buktiId=${encodeURIComponent(doc.id)}&jenis=lokasi`
        : (d.bukti_transfer || null);
    const safeBuktiListrik = isDataUri(d.bukti_transfer_listrik)
        ? `${baseOrigin}/api/fasilitas?buktiId=${encodeURIComponent(doc.id)}&jenis=listrik`
        : (d.bukti_transfer_listrik || null);

    const biayaListrik = 100000;
    // Jika fasilitas memiliki listrik tambahan dan bukti listrik terpisah, nominal lokasi dipisahkan (karena ada 2 transaksi mutasi bank terpisah).
    // Jika bukti listrik tidak terpisah (dibayar sekaligus dalam satu transfer), nominal lokasi tetap utuh total_biaya.
    const biayaLokasi = (d.listrik_tambahan && hasBuktiListrik)
        ? Math.max(0, rawTotal - biayaListrik)
        : rawTotal;

    const tglLokasi = normalizeDate(d.tanggal_transfer) || normalizeDate(d.tanggal_sewa);
    const tglListrik = normalizeDate(d.tanggal_transfer_listrik) || tglLokasi;
    const tglSewa = normalizeDate(d.tanggal_sewa) || '';
    const luasLahan = Number(d.luas_lahan) || 0;
    const statusNormalized = (d.status_pembayaran || '').trim().toLowerCase();
    const isUnpaid = statusNormalized === 'belum transfer' || statusNormalized === 'belum bayar' || statusNormalized === 'batal' || statusNormalized === 'ditutup';
    const isPaid = statusNormalized === 'sudah transfer' || statusNormalized === 'lunas' || statusNormalized === 'sudah lunas' || statusNormalized === 'menunggu verifikasi';

    // Transaksi 1: Sewa Lokasi / Fasilitas Utama
    // Hanya masukkan jika memiliki bukti transfer nyata atau status pembayaran lunas/terverifikasi (bukan Belum Transfer/Belum Bayar)
    if ((hasBuktiLokasi || isPaid) && !isUnpaid) {
        transactions.push({
            ...cleanDoc,
            id: hasBuktiListrik ? `${doc.id}_lokasi` : doc.id,
            docId: doc.id,
            id_sewa: d.id_sewa || doc.id,
            source: 'Fasilitas',
            tipe_transaksi: 'Sewa Fasilitas',
            kategori: 'Pemakaian Fasilitas',
            nama_penyewa: d.nama_penyewa || '-',
            pic_rombongan: d.pic_rombongan || '-',
            lokasi_sewa: d.lokasi_sewa || '-',
            tanggal_sewa: tglSewa,
            tanggalPemakaian: tglSewa,
            luas_lahan: luasLahan,
            keterangan_transaksi: `Sewa Lokasi: ${d.lokasi_sewa || '-'} (${d.nama_penyewa || '-'})`,
            keterangan: d.keterangan || d.catatan || '',
            detail_lokasi: d.detail_lokasi || '',
            jumlahTransfer: biayaLokasi,
            jumlahTransferNumeric: biayaLokasi,
            tanggal_transfer: tglLokasi,
            tanggalTransfer: tglLokasi,
            bukti_transfer: safeBuktiLokasi,
            bukti_transfer_listrik: safeBuktiListrik,
            buktiTransferUrl: d.buktiTransferDocUrl || safeBuktiLokasi || null,
            buktiTransferDocUrl: d.buktiTransferDocUrl || null,
            status_pembayaran: d.status_pembayaran || 'Sudah Transfer',
            listrik_tambahan: d.listrik_tambahan || false
        });
    }

    // Transaksi 2: Listrik Tambahan
    if (hasBuktiListrik && !isUnpaid) {
        transactions.push({
            ...cleanDoc,
            id: `${doc.id}_listrik`,
            docId: doc.id,
            id_sewa: d.id_sewa ? `${d.id_sewa}-LST` : `${doc.id}-LST`,
            source: 'Fasilitas',
            tipe_transaksi: 'Listrik Tambahan',
            kategori: 'Listrik Tambahan',
            nama_penyewa: d.nama_penyewa || '-',
            pic_rombongan: d.pic_rombongan || '-',
            lokasi_sewa: d.lokasi_sewa || '-',
            tanggal_sewa: tglSewa,
            tanggalPemakaian: tglSewa,
            luas_lahan: 0,
            keterangan_transaksi: `Listrik Tambahan: ${d.lokasi_sewa || '-'} (${d.nama_penyewa || '-'})`,
            keterangan: d.keterangan || d.catatan || '',
            detail_lokasi: d.detail_lokasi || '',
            jumlahTransfer: biayaListrik,
            jumlahTransferNumeric: biayaListrik,
            tanggal_transfer: tglListrik,
            tanggalTransfer: tglListrik,
            bukti_transfer: safeBuktiLokasi,
            bukti_transfer_listrik: safeBuktiListrik,
            buktiTransferUrl: d.buktiTransferListrikDocUrl || safeBuktiListrik || null,
            buktiTransferDocUrl: d.buktiTransferListrikDocUrl || null,
            status_pembayaran: d.status_pembayaran || 'Sudah Transfer',
            listrik_tambahan: true
        });
    }

    return transactions;
}

export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'GET') {
        return res.status(405).json({ success: false, message: 'Method Not Allowed' });
    }

    try {
        // Login sebagai "Sistem API" agar lolos dari Firebase Rules (request.auth != null)
        await ensureApiAuth();

        // Mode On-Demand: Sajikan 1 file bukti transfer saja saat tombol "Lihat Bukti" dibuka
        if (req.query.buktiId) {
            const targetId = String(req.query.buktiId).trim();
            const jenis = String(req.query.jenis || 'lokasi').toLowerCase();
            const snap = await getDoc(firestoreDoc(db, 'sewaList', targetId));
            if (!snap.exists()) {
                return res.status(404).json({ success: false, message: 'Data sewa tidak ditemukan' });
            }
            const d = snap.data();
            const rawBukti = jenis === 'listrik' ? d.bukti_transfer_listrik : d.bukti_transfer;
            const safeName = `bukti_${jenis}_${String(d.id_sewa || targetId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
            return serveBase64OrRedirect(res, rawBukti, safeName);
        }

        const baseOrigin = getBaseOrigin(req);
        const querySnapshot = await getDocs(collection(db, 'sewaList'));
        
        const dateFilter = req.query.date ? normalizeDate(req.query.date) : null;

        let allTransactions = [];
        querySnapshot.docs.forEach(doc => {
            allTransactions.push(...transformSewaDoc(doc, baseOrigin));
        });

        if (dateFilter && dateFilter !== 'semua' && dateFilter !== 'all') {
            allTransactions = allTransactions.filter(item => item.tanggal_transfer === dateFilter);
        }

        // Edge Cache ringan (30 detik) agar refresh berulang dilayani CDN Vercel tanpa menguras kuota Fast Origin Transfer
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=120');
        res.status(200).json({ success: true, total: allTransactions.length, data: allTransactions });
    } catch (error) {
        console.error("Error fetching fasilitas data:", error);
        
        if (error.message && error.message.includes('auth/')) {
            return res.status(401).json({ 
                success: false, 
                error: "Gagal login API. Pastikan Anda sudah membuat akun email dan password ini di Firebase Authentication.",
                detail: error.message
            });
        }

        res.status(500).json({ success: false, error: error.message });
    }
}
