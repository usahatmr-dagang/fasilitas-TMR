import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, collection, getDocs, query, orderBy, doc as firestoreDoc, getDoc } from 'firebase/firestore';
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
            continue;
        }
        clean[key] = val;
    }
    return clean;
}

function serveBase64OrRedirect(res, rawVal, safeName) {
    if (!rawVal || rawVal === 'dummy') {
        return res.status(404).json({ success: false, message: 'Bukti transfer promo tidak ditemukan' });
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

function transformPromoDoc(doc, baseOrigin) {
    const d = doc.data();
    const cleanDoc = stripRawBase64Fields(d);
    const rawBukti = d.buktiTransferUrl || d.bukti_transfer || null;
    const onDemandUrl = `${baseOrigin}/api/promo?buktiId=${encodeURIComponent(doc.id)}`;
    const safeBuktiUrl = isDataUri(rawBukti)
        ? onDemandUrl
        : (rawBukti || d.buktiTransferDocUrl || null);

    const nominalNumeric = d.jumlahTransferNumeric || (typeof d.jumlahTransfer === 'string' ? Number(d.jumlahTransfer.replace(/[^0-9]/g, '')) : Number(d.jumlahTransfer)) || Number(d.totalBiaya || 0) || 0;
    const tgl = normalizeDate(d.tanggalTransfer || d.tanggal_transfer || d.createdAt);

    // Strip any accidental raw base64 inside tambahanList before returning in list JSON
    const rawTambahanList = Array.isArray(d.tambahanList) ? d.tambahanList : [];
    const safeTambahanList = rawTambahanList.map((t) => {
        const cleanItem = stripRawBase64Fields(t);
        const hasBukti = Boolean(t?.hasBukti || t?.buktiUrl);
        return {
            ...cleanItem,
            hasBukti,
            buktiTransferUrl: hasBukti
                ? `${baseOrigin}/api/promo?tambahanBuktiId=${encodeURIComponent(doc.id)}_${encodeURIComponent(t.id)}`
                : null
        };
    });

    const baseTanggalEvent = d.tanggalPromo || d.tanggalEvent || (Array.isArray(d.selectedDates) ? d.selectedDates.map(s => typeof s === 'object' ? s.date : s).join(', ') : '-');

    const rows = [];

    // Transaksi Utama Promo (100% mempertahankan struktur, ID, dan field yang sudah berjalan)
    rows.push({
        ...cleanDoc,
        tambahanList: safeTambahanList,
        hasTambahan: safeTambahanList.length > 0,
        tambahanCount: safeTambahanList.length,
        id: doc.id,
        docId: doc.id,
        isTambahan: false,
        source: 'Promo',
        tipe_transaksi: 'Promo & Event',
        kategori: 'Promo Penjualan Produk',
        nama_penyewa: d.namaPerusahaan || d.namaPenandaTangan || '-',
        namaPerusahaan: d.namaPerusahaan || '-',
        pic_rombongan: d.namaPenandaTangan || '-',
        namaProduk: d.namaProduk || '-',
        tanggalEvent: baseTanggalEvent,
        jumlahHari: Number(d.jumlahHari) || (Array.isArray(d.selectedDates) ? d.selectedDates.length : 1),
        jumlahTitik: Number(d.jumlahTitik) || (d.titik ? Number(d.titik) : 1),
        jumlahBanner: Number(d.jumlahBanner) || Number(d.banner) || 0,
        jumlahSpanduk: Number(d.jumlahSpanduk) || Number(d.spanduk) || 0,
        lokasi_sewa: `Promo (${d.jumlahTitik || 1} Titik, ${d.jumlahBanner || 0} Banner)`,
        keterangan_transaksi: `Promo: ${d.namaProduk || '-'} (${d.namaPerusahaan || '-'})`,
        jumlahTransfer: nominalNumeric,
        jumlahTransferNumeric: nominalNumeric,
        tanggal_transfer: tgl,
        tanggalTransfer: tgl,
        bukti_transfer: isDataUri(d.bukti_transfer) ? onDemandUrl : (d.bukti_transfer || safeBuktiUrl),
        buktiTransferUrl: safeBuktiUrl,
        buktiTransferDocUrl: d.buktiTransferDocUrl || d.pksDriveUrl || null,
        status_pembayaran: d.status || 'Menunggu Verifikasi',
        keterangan: d.keterangan || d.catatan || ''
    });

    // Transaksi Tambahan Promo (mis. Banner Tambahan / Spanduk / Titik Tambahan mendadak)
    // Diterbitkan sebagai baris transaksi mandiri TANPA mewarisi pksDriveUrl / dispensasiDriveUrl / buktiTransferDocUrl induk
    // agar sistem-rekap-tmr tidak salah menganggap transaksi tambahan sudah dipasangkan dengan mutasi promo induknya.
    safeTambahanList.forEach((t, idx) => {
        const tId = t.id || `extra_${idx + 1}`;
        const tNominal = Number(t.nominal) || 0;
        const tTgl = normalizeDate(t.tanggalTransfer || t.createdAt) || tgl;
        const jenisLabel = t.jenis || 'Tambahan Promo';
        const jenisLower = String(jenisLabel).toLowerCase();
        const itemCount = Number(t.jumlahItem) || 0;
        const tHari = Number(t.jumlahHari) || 1;
        // URL bukti memakai parameter tersendiri (?tambahanBuktiId=...) agar tidak pernah dianggap substring dari ?buktiId=<docId> induk
        const tBuktiUrl = t.hasBukti
            ? `${baseOrigin}/api/promo?tambahanBuktiId=${encodeURIComponent(doc.id)}_${encodeURIComponent(tId)}`
            : null;
        const detailNote = t.keterangan ? ` - ${t.keterangan}` : '';
        const qtyNote = itemCount > 0 ? ` (${itemCount} unit × ${tHari} hr)` : '';

        rows.push({
            id: `${doc.id}_tambahan_${tId}`,
            docId: doc.id,
            tambahanId: tId,
            isTambahan: true,
            jenisTambahan: jenisLabel,
            source: 'Promo',
            tipe_transaksi: 'Tambahan Promo',
            kategori: jenisLabel,
            nama_penyewa: d.namaPerusahaan || d.namaPenandaTangan || '-',
            namaPerusahaan: d.namaPerusahaan || '-',
            pic_rombongan: d.namaPenandaTangan || '-',
            namaPenandaTangan: d.namaPenandaTangan || '-',
            noHp: d.noHp || '',
            namaProduk: d.namaProduk || '-',
            tanggalPromo: baseTanggalEvent,
            tanggalEvent: baseTanggalEvent,
            jumlahHari: tHari,
            jumlahTitik: jenisLower.includes('titik') ? itemCount : 0,
            jumlahBanner: jenisLower.includes('banner') ? itemCount : 0,
            jumlahSpanduk: jenisLower.includes('spanduk') ? itemCount : 0,
            lokasi_sewa: `Tambahan Promo: ${jenisLabel}${qtyNote}`,
            keterangan_transaksi: `Tambahan ${jenisLabel}: ${d.namaProduk || '-'} (${d.namaPerusahaan || '-'})${detailNote}`,
            jumlahTransfer: tNominal,
            jumlahTransferNumeric: tNominal,
            tanggal_transfer: tTgl,
            tanggalTransfer: tTgl,
            bukti_transfer: tBuktiUrl,
            buktiTransferUrl: tBuktiUrl,
            buktiTransferDocUrl: t.buktiDocUrl || tBuktiUrl,
            pksDriveUrl: null,
            dispensasiDriveUrl: null,
            status: t.status || 'Terverifikasi',
            status_pembayaran: t.status || 'Terverifikasi',
            keterangan: t.keterangan || jenisLabel,
            createdAt: t.createdAt || d.createdAt || ''
        });
    });

    return rows;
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

        // Mode On-Demand 1: Sajikan 1 file bukti transfer TAMBAHAN promo via ?tambahanBuktiId=<docId>_<tambahanId>
        if (req.query.tambahanBuktiId) {
            const rawKey = String(req.query.tambahanBuktiId).trim();
            const extraBuktiSnap = await getDoc(firestoreDoc(db, 'promoTambahanBukti', rawKey));
            if (extraBuktiSnap.exists() && extraBuktiSnap.data()?.buktiUrl) {
                const safeName = `bukti_promo_tambahan_${rawKey.replace(/[^a-zA-Z0-9_-]/g, '')}`;
                return serveBase64OrRedirect(res, extraBuktiSnap.data().buktiUrl, safeName);
            }
            const sepIdx = rawKey.indexOf('_');
            if (sepIdx > 0) {
                const parentId = rawKey.slice(0, sepIdx);
                const tId = rawKey.slice(sepIdx + 1);
                const parentSnap = await getDoc(firestoreDoc(db, 'promoList', parentId));
                if (parentSnap.exists()) {
                    const extraItem = (parentSnap.data()?.tambahanList || []).find((x) => x.id === tId);
                    if (extraItem?.buktiUrl) {
                        const safeName = `bukti_promo_tambahan_${rawKey.replace(/[^a-zA-Z0-9_-]/g, '')}`;
                        return serveBase64OrRedirect(res, extraItem.buktiUrl, safeName);
                    }
                }
            }
            return res.status(404).json({ success: false, message: 'Bukti transfer tambahan promo tidak ditemukan' });
        }

        // Mode On-Demand 2: Sajikan 1 file bukti transfer promo (utama atau tambahan legacy) saat tombol "Lihat Bukti" dibuka
        if (req.query.buktiId) {
            const targetId = String(req.query.buktiId).trim();
            const tambahanId = req.query.tambahanId ? String(req.query.tambahanId).trim() : '';

            // Jika meminta bukti transfer TAMBAHAN promo
            if (tambahanId) {
                const extraBuktiSnap = await getDoc(firestoreDoc(db, 'promoTambahanBukti', `${targetId}_${tambahanId}`));
                if (extraBuktiSnap.exists() && extraBuktiSnap.data()?.buktiUrl) {
                    const safeName = `bukti_promo_tambahan_${String(targetId).replace(/[^a-zA-Z0-9_-]/g, '')}_${String(tambahanId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
                    return serveBase64OrRedirect(res, extraBuktiSnap.data().buktiUrl, safeName);
                }
                // Fallback jika bukti tersimpan langsung di array tambahanList
                const parentSnap = await getDoc(firestoreDoc(db, 'promoList', targetId));
                if (parentSnap.exists()) {
                    const extraItem = (parentSnap.data()?.tambahanList || []).find((x) => x.id === tambahanId);
                    if (extraItem?.buktiUrl) {
                        const safeName = `bukti_promo_tambahan_${String(targetId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
                        return serveBase64OrRedirect(res, extraItem.buktiUrl, safeName);
                    }
                }
                return res.status(404).json({ success: false, message: 'Bukti transfer tambahan promo tidak ditemukan' });
            }

            const snap = await getDoc(firestoreDoc(db, 'promoList', targetId));
            if (!snap.exists()) {
                return res.status(404).json({ success: false, message: 'Data promo tidak ditemukan' });
            }
            const d = snap.data();
            const rawBukti = d.buktiTransferUrl || d.bukti_transfer || d.buktiTransferDocUrl;
            const safeName = `bukti_promo_${String(targetId).replace(/[^a-zA-Z0-9_-]/g, '')}`;
            return serveBase64OrRedirect(res, rawBukti, safeName);
        }

        const baseOrigin = getBaseOrigin(req);
        let querySnapshot;
        try {
            const q = query(collection(db, 'promoList'), orderBy('createdAt', 'desc'));
            querySnapshot = await getDocs(q);
        } catch(e) {
            querySnapshot = await getDocs(collection(db, 'promoList'));
        }
        
        const dateFilter = req.query.date ? normalizeDate(req.query.date) : null;

        let data = querySnapshot.docs.flatMap(doc => transformPromoDoc(doc, baseOrigin)).filter(Boolean);

        if (dateFilter && dateFilter !== 'semua' && dateFilter !== 'all') {
            data = data.filter(item => item.tanggalTransfer === dateFilter);
        }

        // Edge Cache ringan (30 detik) agar refresh berulang dilayani CDN Vercel tanpa menguras kuota Fast Origin Transfer
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=120');
        res.status(200).json({ success: true, total: data.length, data });
    } catch (error) {
        console.error("Error fetching promo data:", error);
        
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
