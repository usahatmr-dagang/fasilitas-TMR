/* eslint-disable */
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { 
  LayoutDashboard, 
  Users, 
  Search, 
  Calendar, 
  X,
  Tent,
  TreePine,
  Leaf,
  MapPin,
  Menu,
  ChevronRight,
  ChevronLeft,
  UploadCloud,
  Wallet,
  ScanLine,
  CheckCircle2,
  AlertCircle,
  Settings,
  Edit,
  CalendarDays,
  Send,
  History,
  Lock,
  Save,
  Zap,
  CreditCard,
  FileText,
  LayoutGrid,
  List,
  Printer,
  Trash2,
  ArrowLeft,
  Image,
  Film,
  Camera,
  Loader2,
  Pencil,
  ShoppingCart,
  Database,
  Clock,
  LogOut,
  Plus,
  Eye,
  PanelLeftClose,
  PanelLeft,
  Bell,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  LockOpen,
  FileSpreadsheet,
  ClipboardList
} from 'lucide-react';
import { db, storage, auth } from './firebase';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, setDoc, getDoc } from 'firebase/firestore';
import { ref, uploadString, getDownloadURL, uploadBytes } from 'firebase/storage';
import { onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth';
import Login from './Login';
import MainDashboard from './MainDashboard';
import PromoDashboard from './PromoDashboard';
import PublicPromoForm from './PublicPromoForm';
import MigrateData from './MigrateData';
import SyncPembayaran from './SyncPembayaran';
import SuratDispensasi from './SuratDispensasi';
import CetakKwitansi from './CetakKwitansi';
import BackupExcelView from './components/BackupExcelView';
import LaporanRekapView from './components/LaporanRekapView';
import PenagihanKegiatanView, { DAFTAR_KEGIATAN_NON_TEMPAT } from './components/PenagihanKegiatanView';
import CheckoutModal from './components/CheckoutModal';
import MediaModal from './components/MediaModal';
import { openKwitansiPrintWindow } from './utils/kwitansiHelper';
import PizZip from 'pizzip';
// --- DATA LOKASI ---
const defaultDataLokasi = [
  { id: 1, nama: 'PENDOPO TSA 1', tipe: 'pendopo', harga: 500000, urutan: 1 },
  { id: 2, nama: 'PENDOPO TSA 2', tipe: 'pendopo', harga: 250000, urutan: 2 },
  { id: 3, nama: 'PENDOPO TSA 3', tipe: 'pendopo', harga: 250000, urutan: 3 },
  { id: 4, nama: 'PENDOPO TSA 4', tipe: 'pendopo', harga: 250000, urutan: 4 },
  { id: 5, nama: 'GAZEBO', tipe: 'pendopo', harga: 250000, urutan: 5 },
  { id: 6, nama: 'TERAS INFORMASI', tipe: 'pendopo', harga: 250000, urutan: 6 }, 
  { id: 7, nama: 'AULA SERBAGUNA', tipe: 'pendopo', harga: 2000000, urutan: 7 }, 
  { id: 8, nama: 'LAP ATM 1', tipe: 'lapangan', harga: 2000, urutan: 8 },
  { id: 9, nama: 'LAP ATM 2', tipe: 'lapangan', harga: 2000, urutan: 9 },
  { id: 10, nama: 'LAP ATM 3', tipe: 'lapangan', harga: 2000, urutan: 10 },
  { id: 11, nama: 'LAP ATM 4', tipe: 'lapangan', harga: 2000, urutan: 11 },
  { id: 12, nama: 'LAP SEBRANG TSA 1', tipe: 'lapangan', harga: 2000, urutan: 12 },
  { id: 13, nama: 'LAP SEBRANG TSA 2', tipe: 'lapangan', harga: 2000, urutan: 13 },
  { id: 14, nama: 'LAP SEBRANG TSA (PEL)', tipe: 'lapangan', harga: 2000, urutan: 14 }, 
  { id: 15, nama: 'LAP BERINGIN', tipe: 'lapangan', harga: 2000, urutan: 15 },
  { id: 16, nama: 'LAP TIMUR INF 1', tipe: 'lapangan', harga: 2000, urutan: 16 },
  { id: 17, nama: 'LAP TIMUR INF 2', tipe: 'lapangan', harga: 2000, urutan: 17 },
];

// --- DATA PIC DEFAULT ---
const defaultPicData = [
  { id: '1', nama: 'Tari' },
  { id: '2', nama: 'Rizmy' },
  { id: '3', nama: 'Alan' },
  { id: '4', nama: 'Isna' },
  { id: '5', nama: 'Erna' },
  { id: '6', nama: 'Suhendra' },
  { id: '7', nama: 'Putri' }
];

const initialDataSewa = [
  { id_sewa: 'TMR-52967', tanggal_sewa: '2025-06-01', lokasi_sewa: 'PENDOPO TSA 1', nama_penyewa: 'PATRA IMPO', pic_rombongan: 'PATRA IMPO', no_hp_penyewa: '082152000262', pic_kantor: '-', keterangan: '', status_pembayaran: 'Belum Transfer', tanggal_booking: '16/04/2025, 08:30:00', tanggal_transfer: null, bukti_transfer: null, bukti_transfer_listrik: null, ocr_data: null, history_reschedule: [], listrik_tambahan: false, akses_upload_listrik: false, luas_lahan: null, total_biaya: 500000 },
  { id_sewa: 'TMR-51403', tanggal_sewa: '2025-06-01', lokasi_sewa: 'PENDOPO TSA 2', nama_penyewa: 'IBU TARI', pic_rombongan: 'IBU TARI', no_hp_penyewa: '087887154285', pic_kantor: '-', keterangan: '', status_pembayaran: 'Belum Transfer', tanggal_booking: '23/04/2025, 09:15:00', tanggal_transfer: null, bukti_transfer: null, bukti_transfer_listrik: null, ocr_data: null, history_reschedule: [], listrik_tambahan: false, akses_upload_listrik: false, luas_lahan: null, total_biaya: 250000 },
  { id_sewa: 'TMR-57113', tanggal_sewa: '2025-06-01', lokasi_sewa: 'GAZEBO', nama_penyewa: 'H. NASIR ALL BASE', pic_rombongan: 'H. NASIR', no_hp_penyewa: '085775767028', pic_kantor: 'RIZMY', keterangan: 'Simulasi Listrik Aktif', status_pembayaran: 'Sudah Transfer', tanggal_booking: '12/04/2025, 13:00:00', tanggal_transfer: '2025-05-15', bukti_transfer: 'dummy', bukti_transfer_listrik: null, ocr_data: null, history_reschedule: [], listrik_tambahan: true, akses_upload_listrik: true, luas_lahan: null, total_biaya: 350000 },
  { id_sewa: 'TMR-14906', tanggal_sewa: '2026-06-07', lokasi_sewa: 'LAP TIMUR INF 1', nama_penyewa: 'SDIT At Taqwa 02 bekasi', pic_rombongan: 'Panitia Sekolah', no_hp_penyewa: '08568598510', pic_kantor: 'ISNA', keterangan: 'Luas Lahan: 50m', status_pembayaran: 'Sudah Transfer', tanggal_booking: '14/05/2026, 10:00:00', tanggal_transfer: '2026-05-14', bukti_transfer: 'dummy', bukti_transfer_listrik: null, ocr_data: null, history_reschedule: [], listrik_tambahan: false, akses_upload_listrik: false, luas_lahan: 50, total_biaya: 100000 },
  { id_sewa: 'TMR-88214', tanggal_sewa: '2025-06-01', lokasi_sewa: 'LAP ATM 1', nama_penyewa: 'Bapak Rudi', pic_rombongan: '-', no_hp_penyewa: '081299384756', pic_kantor: 'Alan', keterangan: 'Sewa area luas', status_pembayaran: 'Menunggu Verifikasi', tanggal_booking: '10/05/2025, 10:00:00', tanggal_transfer: '2025-05-15', bukti_transfer: 'dummy', bukti_transfer_listrik: null, ocr_data: null, history_reschedule: [], listrik_tambahan: false, akses_upload_listrik: false, luas_lahan: 150, total_biaya: 300000 },
];

const getTodayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const normalizeDateString = (dateStr) => {
  if (!dateStr) return '';
  if (typeof dateStr === 'object') {
    if (dateStr instanceof Date && !isNaN(dateStr.getTime())) {
      const y = dateStr.getFullYear();
      const m = String(dateStr.getMonth() + 1).padStart(2, '0');
      const d = String(dateStr.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if (dateStr.seconds !== undefined) {
      const d = new Date(dateStr.seconds * 1000);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
  }
  const s = String(dateStr).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (s.includes('/')) {
    const parts = s.split('/');
    if (parts.length === 3 && parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return s;
};

const isBatasPembayaranExpired = (dateStr) => {
  if (!dateStr) return false;
  const norm = normalizeDateString(dateStr);
  if (!norm || !/^\d{4}-\d{2}-\d{2}$/.test(norm)) return false;
  const [year, month, day] = norm.split('-').map(Number);
  // Berlaku penuh sepanjang tanggal batas pembayaran hingga pukul 23:59:59.999; baru kedaluwarsa mulai 00:00 hari berikutnya
  const deadlineEnd = new Date(year, month - 1, day, 23, 59, 59, 999);
  return new Date() > deadlineEnd;
};

const formatTanggalIndo = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const norm = normalizeDateString(dateStr);
    const [year, month, day] = norm.split('-');
    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime())) return dateStr;
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  } catch(e) {
    return dateStr;
  }
};

const formatTanggalPendek = (dateStr) => {
  if (!dateStr) return '';
  try {
    const norm = normalizeDateString(dateStr);
    const [year, month, day] = norm.split('-');
    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime())) return dateStr;
    const hari = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(date);
    const tgl = String(date.getDate()).padStart(2, '0');
    const bln = new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(date);
    return `${hari}, ${tgl} ${bln} ${date.getFullYear()}`;
  } catch(e) {
    return dateStr;
  }
};

const getMonthColorClass = (dateStr) => {
  if (!dateStr) return 'text-slate-700';
  try {
    const norm = normalizeDateString(dateStr);
    if (!norm) return 'text-slate-700';
    const parts = norm.split('-');
    if (parts.length < 2) return 'text-slate-700';
    const mNum = parseInt(parts[1], 10);
    // Warna font unik dan kontras untuk tiap bulan agar mudah dibedakan:
    const monthColors = {
      1: 'text-sky-700',      // Jan - Biru Langit
      2: 'text-pink-700',     // Feb - Pink / Magenta
      3: 'text-emerald-700',  // Mar - Hijau Zamrud
      4: 'text-amber-600',    // Apr - Kuning Emas
      5: 'text-indigo-700',   // Mei - Nila / Indigo
      6: 'text-teal-700',     // Jun - Toska
      7: 'text-orange-700',   // Jul - Oranye Cerah
      8: 'text-rose-700',     // Agu - Merah Rose
      9: 'text-purple-700',   // Sep - Ungu / Violet
      10: 'text-blue-700',    // Okt - Biru Pekat
      11: 'text-amber-800',   // Nov - Cokelat / Bronze
      12: 'text-red-700'      // Des - Merah Tua / Crimson
    };
    return monthColors[mNum] || 'text-slate-700';
  } catch(e) {
    return 'text-slate-700';
  }
};

const formatRupiah = (angka) => {
    if (angka === undefined || angka === null || isNaN(angka)) return '-';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka);
};

const formatAppSheetDate = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const norm = normalizeDateString(dateStr);
    if (!norm) return dateStr;
    const [y, m, d] = norm.split('-');
    const date = new Date(Number(y), Number(m) - 1, Number(d));
    if (isNaN(date.getTime())) return dateStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${months[date.getMonth()]} ${String(d).padStart(2, '0')}, ${y}`;
  } catch(e) {
    return dateStr;
  }
};

const formatAppSheetDay = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const norm = normalizeDateString(dateStr);
    if (!norm) return '-';
    const [y, m, d] = norm.split('-');
    const date = new Date(Number(y), Number(m) - 1, Number(d));
    if (isNaN(date.getTime())) return '-';
    const days = ['MING..', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
    return days[date.getDay()];
  } catch(e) {
    return '-';
  }
};

const formatBookingDateShort = (bookingStr) => {
  if (!bookingStr) return '-';
  try {
    const str = String(bookingStr).trim();
    const datePart = str.split(',')[0].trim();
    const norm = normalizeDateString(datePart);
    if (norm && /^\d{4}-\d{2}-\d{2}$/.test(norm)) {
      return formatAppSheetDate(norm);
    }
    return datePart || bookingStr;
  } catch(e) {
    return bookingStr;
  }
};


const formatBookingDateDetail = (bookingStr) => {
  if (!bookingStr) return '-';
  try {
    let dt = null;
    let timeStr = '';

    if (typeof bookingStr === 'object') {
      if (bookingStr instanceof Date && !isNaN(bookingStr.getTime())) {
        dt = bookingStr;
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        if (dt.getHours() !== 0 || dt.getMinutes() !== 0) {
          timeStr = `${hh}:${mm} WIB`;
        }
      } else if (bookingStr.seconds !== undefined) {
        dt = new Date(bookingStr.seconds * 1000);
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        if (dt.getHours() !== 0 || dt.getMinutes() !== 0) {
          timeStr = `${hh}:${mm} WIB`;
        }
      }
    } else {
      const s = String(bookingStr).trim();
      if (!s || s === '-') return '-';

      const normalizedS = s.replace('T', ' ');
      const parts = normalizedS.split(/[,\s]+/);
      const datePart = parts[0];

      if (parts.length > 1 && parts[1]) {
        const rawTime = parts[1].trim();
        const tSegments = rawTime.split(/[:.]+/);
        if (tSegments.length >= 2) {
          const hh = tSegments[0].padStart(2, '0');
          const mm = tSegments[1].padStart(2, '0');
          timeStr = `${hh}:${mm} WIB`;
        } else if (tSegments.length === 1 && tSegments[0]) {
          timeStr = `${tSegments[0]} WIB`;
        }
      }

      if (datePart.includes('/')) {
        const dParts = datePart.split('/');
        if (dParts.length === 3) {
          const d = parseInt(dParts[0], 10);
          const m = parseInt(dParts[1], 10) - 1;
          let y = parseInt(dParts[2], 10);
          if (y < 100) y += 2000;
          dt = new Date(y, m, d);
        }
      } else if (datePart.includes('-')) {
        const dParts = datePart.split('-');
        if (dParts.length === 3) {
          const y = parseInt(dParts[0], 10);
          const m = parseInt(dParts[1], 10) - 1;
          const d = parseInt(dParts[2], 10);
          dt = new Date(y, m, d);
        }
      } else {
        const parsed = new Date(s);
        if (!isNaN(parsed.getTime())) {
          dt = parsed;
          if (!timeStr && (dt.getHours() !== 0 || dt.getMinutes() !== 0)) {
            const hh = String(dt.getHours()).padStart(2, '0');
            const mm = String(dt.getMinutes()).padStart(2, '0');
            timeStr = `${hh}:${mm} WIB`;
          }
        }
      }
    }

    if (!dt || isNaN(dt.getTime())) return bookingStr;

    const hari = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(dt);
    const day = String(dt.getDate()).padStart(2, '0');
    const bln = new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(dt);
    const year = dt.getFullYear();

    const dateFormatted = `${hari}, ${day} ${bln} ${year}`;
    return timeStr ? `${dateFormatted}, ${timeStr}` : dateFormatted;
  } catch (e) {
    return bookingStr;
  }
};

const parseBookingDateForSort = (bookingStr) => {
  if (!bookingStr) return 0;
  try {
    const str = String(bookingStr).trim();
    if (str.includes('/')) {
      const parts = str.split(/[,\s]+/);
      const datePart = parts[0];
      const timePart = parts[1] || '00:00:00';
      const [d, m, y] = datePart.split('/').map(n => parseInt(n, 10));
      const cleanTime = timePart.replace('.', ':');
      const timeComponents = cleanTime.split(':').map(n => parseInt(n, 10));
      const hh = timeComponents[0] || 0;
      const mm = timeComponents[1] || 0;
      const ss = timeComponents[2] || 0;
      const dt = new Date(y, m - 1, d, hh, mm, ss);
      if (!isNaN(dt.getTime())) return dt.getTime();
    }
    const dt = new Date(str);
    if (!isNaN(dt.getTime())) return dt.getTime();
    return 0;
  } catch(e) {
    return 0;
  }
};

const parseSewaDateForSort = (dateStr) => {
  if (!dateStr) return 0;
  try {
    const norm = normalizeDateString(dateStr);
    if (!norm) return 0;
    const dt = new Date(norm);
    return isNaN(dt.getTime()) ? 0 : dt.getTime();
  } catch(e) {
    return 0;
  }
};

const CLIENT_ID = '905355425334-tbtvuvufgvnom6vnlb5d0rka00ih03if.apps.googleusercontent.com';
const SCOPES = 'https://www.googleapis.com/auth/drive.file';

const requestGoogleToken = () => {
    return new Promise((resolve, reject) => {
        if (!window.google || !window.google.accounts) {
            reject(new Error("Google Identity Services library not loaded."));
            return;
        }
        const client = window.google.accounts.oauth2.initTokenClient({
            client_id: CLIENT_ID,
            scope: SCOPES,
            callback: (tokenResponse) => {
                if (tokenResponse && tokenResponse.access_token) {
                    resolve(tokenResponse.access_token);
                } else {
                    reject(new Error("Failed to get access token"));
                }
            },
            error_callback: (err) => reject(err)
        });
        client.requestAccessToken({ prompt: 'consent' });
    });
};

const uploadToGoogleDrive = async (blob, fileName, recordId, urlField) => {
    try {
        const token = await requestGoogleToken();
        const metadata = { name: fileName, mimeType: 'application/vnd.google-apps.document' };
        const form = new FormData();
        form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
        form.append('file', blob);

        const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
            method: 'POST',
            headers: new Headers({ 'Authorization': 'Bearer ' + token }),
            body: form,
        });

        if (!response.ok) throw new Error("Gagal mengunggah ke Google Drive");
        const result = await response.json();
        const fileId = result.id;
        
        await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: 'writer', type: 'anyone' })
        });

        const docUrl = `https://docs.google.com/document/d/${fileId}/edit`;
        
        if (recordId && urlField) {
          await updateDoc(doc(db, 'sewaList', recordId), { [urlField]: docUrl });
        }
        return docUrl;
    } catch (error) {
        console.error("Drive Error:", error);
        throw error;
    }
};

export default function App() {
  // Routing & Authentication State
  const isPortalRoute = window.location.pathname === '/portal';
  const isPromoRoute = window.location.pathname === '/promo';
  const isMigrateRoute = window.location.pathname === '/migrate' || window.location.search.includes('migrate=secret');
  const isSyncRoute = window.location.search.includes('sync=secret');
  const [adminUser, setAdminUser] = useState(null);
  const [activeApp, setActiveApp] = useState('dashboard'); // 'dashboard', 'fasilitas'
  
  const isKp3User = useMemo(() => {
    const email = adminUser?.email;
    if (!email) return false;
    const clean = String(email).trim().toLowerCase();
    return clean === 'kp3@ragunanzoo.com' || clean.startsWith('kp3@');
  }, [adminUser]);

  useEffect(() => {
    if (isKp3User) {
      setActiveApp('fasilitas');
      setActiveTab('portal');
    }
  }, [isKp3User]);

  const sidebarMenuItems = useMemo(() => {
    if (isKp3User) {
      return [
        { id: 'portal', label: 'Tagihan Kegiatan', icon: Wallet }
      ];
    }
    return [
      { id: 'reservasi', label: 'Reservasi Lokasi', icon: LayoutDashboard },
      { id: 'sewa', label: 'Data Pengunjung', icon: Users },
      { id: 'pembayaran', label: 'Keuangan / Pembayaran', icon: CreditCard },
      { id: 'dispensasi', label: 'Surat Dispensasi', icon: FileText },
      { id: 'kwitansi', label: 'Cetak Kwitansi', icon: Printer },
      { id: 'laporan', label: 'Laporan Rekap', icon: ClipboardList },
      { id: 'backup', label: 'Backup ke Excel', icon: FileSpreadsheet },
      { id: 'master', label: 'Master Data', icon: Settings },
      { id: 'portal', label: 'Tagihan Kegiatan', icon: Wallet }
    ];
  }, [isKp3User]);
  
  // Data State (Firebase)
  const [masterLokasi, setMasterLokasi] = useState([]);
  const [sewaList, setSewaList] = useState([]);
  const [picList, setPicList] = useState([]);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmittingPortal, setIsSubmittingPortal] = useState(false);
  const [isUploadingListrik, setIsUploadingListrik] = useState(false);

  useEffect(() => {
    // Secret Route
    if (window.location.search.includes('migrate=secret') || window.location.search.includes('sync=secret')) {
      setIsAuthChecking(false);
      return;
    }

    // Auth Listener
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setAdminUser(user);
      setIsAuthChecking(false);
      const cleanEmail = String(user?.email || '').trim().toLowerCase();
      if (cleanEmail === 'kp3@ragunanzoo.com' || cleanEmail.startsWith('kp3@')) {
        setActiveApp('fasilitas');
        setActiveTab('portal');
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!adminUser) return;

    // Firestore Listeners
    const unsubLokasi = onSnapshot(collection(db, 'masterLokasi'), (snapshot) => {
      const lokasiData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      let finalData = lokasiData.length > 0 ? lokasiData : defaultDataLokasi;
      
      finalData.sort((a, b) => {
          const urutanA = a.urutan ?? 999;
          const urutanB = b.urutan ?? 999;
          
          if (urutanA !== urutanB) {
              return urutanA - urutanB;
          }

          if (a.tipe !== b.tipe) {
              return a.tipe === 'pendopo' ? -1 : 1;
          }
          return (a.nama || '').localeCompare(b.nama || '');
      });

      setMasterLokasi([...finalData]);
    });

    const unsubSewa = onSnapshot(collection(db, 'sewaList'), (snapshot) => {
      const rawDocs = snapshot.docs.map(doc => ({ id: doc.id, docId: doc.id, ...doc.data() }));

      // Deduplikasi aman di memori (tanpa menghapus data di Firebase):
      // Jika ada record dengan tanggal_sewa + lokasi_sewa + nama_penyewa yang sama persis akibat double/triple klik,
      // utamakan record yang sudah LUNAS / Sudah Transfer / memiliki Bukti Transfer, dan gabungkan catatan/keterangan yang ada.
      const getRecordPriority = (rec) => {
        let score = 0;
        const st = String(rec.status_pembayaran || '').trim();
        if (st === 'Lunas' || st === 'Sudah Lunas' || st === 'Sudah Transfer') score += 10000;
        else if (st === 'Menunggu Verifikasi') score += 5000;
        else if (st === 'Belum Transfer') score += 1000;
        else if (st === 'Batal') score -= 5000;

        if (rec.bukti_transfer && rec.bukti_transfer !== 'dummy') score += 2000;
        if (rec.buktiTransferDocUrl) score += 500;
        if (rec.bukti_transfer_listrik) score += 500;
        if (rec.buktiTransferListrikDocUrl) score += 200;
        if (rec.tanggal_transfer) score += 300;
        if (rec.catatan && String(rec.catatan).trim() !== '' && String(rec.catatan).trim() !== '-') score += 100;
        if (rec.keterangan && String(rec.keterangan).trim() !== '' && String(rec.keterangan).trim() !== '-') score += 100;
        if (rec.nomorSuratDispensasi || rec.dispensasiDriveUrl) score += 200;
        return score;
      };

      const isNonEmptyField = (val) => val !== undefined && val !== null && String(val).trim() !== '' && String(val).trim() !== '-';

      const groupedMap = new Map();
      const nonGroupable = [];

      for (const item of rawDocs) {
        if (item.status_pembayaran === 'Ditutup') {
          nonGroupable.push(item);
          continue;
        }
        const normDate = normalizeDateString(item.tanggal_sewa);
        const normLok = String(item.lokasi_sewa || '').trim().toUpperCase();
        const normNama = String(item.nama_penyewa || '').trim().toUpperCase();

        if (!normDate || !normLok || !normNama || normNama === '-') {
          nonGroupable.push(item);
          continue;
        }

        const dedupKey = `${normDate}||${normLok}||${normNama}`;
        if (!groupedMap.has(dedupKey)) {
          groupedMap.set(dedupKey, item);
        } else {
          const existing = groupedMap.get(dedupKey);
          const scoreExisting = getRecordPriority(existing);
          const scoreNew = getRecordPriority(item);

          const winner = scoreNew > scoreExisting ? { ...item } : { ...existing };
          const loser = scoreNew > scoreExisting ? existing : item;

          // Gabungkan field penting dari duplikat jika di record utama kosong, agar tidak ada informasi yang hilang
          if (!isNonEmptyField(winner.catatan) && isNonEmptyField(loser.catatan)) winner.catatan = loser.catatan;
          if (!isNonEmptyField(winner.keterangan) && isNonEmptyField(loser.keterangan)) winner.keterangan = loser.keterangan;
          if (!winner.bukti_transfer && loser.bukti_transfer) winner.bukti_transfer = loser.bukti_transfer;
          if (!winner.buktiTransferDocUrl && loser.buktiTransferDocUrl) winner.buktiTransferDocUrl = loser.buktiTransferDocUrl;
          if (!winner.bukti_transfer_listrik && loser.bukti_transfer_listrik) winner.bukti_transfer_listrik = loser.bukti_transfer_listrik;
          if (!winner.buktiTransferListrikDocUrl && loser.buktiTransferListrikDocUrl) winner.buktiTransferListrikDocUrl = loser.buktiTransferListrikDocUrl;
          if (!winner.nomorSuratDispensasi && loser.nomorSuratDispensasi) winner.nomorSuratDispensasi = loser.nomorSuratDispensasi;
          if (!winner.dispensasiDriveUrl && loser.dispensasiDriveUrl) winner.dispensasiDriveUrl = loser.dispensasiDriveUrl;

          groupedMap.set(dedupKey, winner);
        }
      }

      setSewaList([...Array.from(groupedMap.values()), ...nonGroupable]);
      setDataLoaded(true);
    });

    const unsubPic = onSnapshot(collection(db, 'masterPic'), (snapshot) => {
      const picData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPicList(picData.length > 0 ? picData : defaultPicData);
    });

    return () => { unsubLokasi(); unsubSewa(); unsubPic(); };
  }, [adminUser]);

  const masterLokasiMap = useMemo(() => {
    const map = new Map();
    for (const l of masterLokasi) {
      if (l.nama) map.set(l.nama, l);
    }
    return map;
  }, [masterLokasi]);

  const getBiayaLokasi = useCallback((namaLokasi, luasLahan = 50) => {
    if (!namaLokasi) return 0;
    const lokasiObj = masterLokasiMap.get(namaLokasi) || masterLokasi.find(l => l.nama === namaLokasi);
    
    const isLapangan = lokasiObj?.tipe === 'lapangan' || (!lokasiObj && namaLokasi.startsWith('LAP '));

    let baseHarga = 250000;
    if (namaLokasi === 'PENDOPO TSA 1') baseHarga = 500000;
    if (namaLokasi === 'AULA SERBAGUNA') baseHarga = 2000000;
    if (isLapangan) baseHarga = 2000;
    
    let hargaSewa = (lokasiObj && lokasiObj.harga) ? Number(lokasiObj.harga) : baseHarga;
    if (isLapangan && hargaSewa > 50000) hargaSewa = 2000; // Force 2000 per meter jika data master kotor

    if (isLapangan) {
        const luasValid = Math.max(Number(luasLahan) || 50, 50);
        return luasValid * hargaSewa;
    }
    
    return hargaSewa;
  }, [masterLokasiMap, masterLokasi]);

  const getSanitizedDetailLokasi = useCallback((record) => {
    if (!record || !record.lokasi_sewa) return record?.detail_lokasi || null;
    if (record.kategori_sewa === 'kegiatan') {
      return Array.isArray(record.detail_lokasi) && record.detail_lokasi.length > 0
        ? record.detail_lokasi
        : [{ nama: record.kegiatan || record.lokasi_sewa, luas: null, biaya: Number(record.total_biaya) || 0 }];
    }
    if (Array.isArray(record.detail_lokasi) && record.detail_lokasi.length > 0) {
      const lokasiSewaParts = String(record.lokasi_sewa).split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
      const detailNames = record.detail_lokasi.map(d => (d?.nama || '').trim().toUpperCase()).filter(Boolean);
      const isMismatch = !record.detail_lokasi.every(d => d.nama && record.lokasi_sewa.toUpperCase().includes(d.nama.trim().toUpperCase())) ||
                         !lokasiSewaParts.every(name => detailNames.includes(name));
      if (!isMismatch) {
        return record.detail_lokasi;
      }
    }
    const parts = String(record.lokasi_sewa).split(',').map(s => s.trim()).filter(Boolean);
    return parts.map(locName => {
      const locInfo = masterLokasiMap.get(locName) || masterLokasi.find(l => l.nama === locName);
      const isLap = locInfo?.tipe === 'lapangan' || locName.toUpperCase().includes('LAP');
      const luas = isLap ? (record.luas_lahan || 50) : null;
      return {
        nama: locName,
        luas: luas,
        biaya: getBiayaLokasi(locName, luas)
      };
    });
  }, [masterLokasiMap, masterLokasi, getBiayaLokasi]);

  const [newMasterLokasiNama, setNewMasterLokasiNama] = useState('');
  const [newMasterLokasiTipe, setNewMasterLokasiTipe] = useState('pendopo');
  const [editingLokasiId, setEditingLokasiId] = useState(null);
  const [editingLokasiData, setEditingLokasiData] = useState({ nama: '', tipe: 'pendopo', harga: 0, urutan: 0 });
  const [activeTab, setActiveTab] = useState(isPortalRoute ? 'portal' : 'reservasi');
  const [toast, setToast] = useState(null); 

  const [newPic, setNewPic] = useState('');
  const [blockData, setBlockData] = useState({ tanggal: '', tanggalSampai: '', lokasi: 'Semua Lokasi' });
  const [unblockFilter, setUnblockFilter] = useState({ tanggal: '', lokasi: 'Semua Lokasi' });
  const [unblockSelectedIds, setUnblockSelectedIds] = useState([]);

  const [selectedDate, setSelectedDate] = useState(getTodayString());
  const reservasiDateInputRef = useRef(null);
  const pembayaranDateInputRef = useRef(null);
  const [filterTipe, setFilterTipe] = useState('semua');
  const [filterDateSewa, setFilterDateSewa] = useState('');
  const [filterStatusSewa, setFilterStatusSewa] = useState('Semua');
  const [sewaSearchQuery, setSewaSearchQuery] = useState('');
  const [sidebarDateSearch, setSidebarDateSearch] = useState('');
  const [filterDatePembayaran, setFilterDatePembayaran] = useState('');
  const [sewaSortField, setSewaSortField] = useState(null);
  const [sewaSortDirection, setSewaSortDirection] = useState('asc'); // 'asc' | 'desc'

  const handleToggleSewaSort = (field) => {
    if (sewaSortField === field) {
      setSewaSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSewaSortField(field);
      setSewaSortDirection(field === 'tanggal_booking' ? 'desc' : 'asc');
    }
  };
  
  // Rendering optimization limits to prevent massive DOM freezes
  const [sewaDisplayLimit, setSewaDisplayLimit] = useState(50);
  const [pembayaranDisplayLimit, setPembayaranDisplayLimit] = useState(15);

  useEffect(() => {
    setSewaDisplayLimit(50);
  }, [filterDateSewa, sewaSearchQuery, filterStatusSewa]);
  
  const [pembayaranViewMode, setPembayaranViewMode] = useState('list');
  const [calendarMonth, setCalendarMonth] = useState(new Date()); 
  
  const [cartLokasi, setCartLokasi] = useState([]);

  // Navigation & Sidebar state (Burger Menu)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);

  const toggleSidebar = () => {
    if (window.innerWidth >= 1024) {
      setIsDesktopSidebarOpen(prev => !prev);
    } else {
      setIsMobileMenuOpen(prev => !prev);
    }
  };

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);
  const isSubmittingBookingRef = useRef(false);
  const [isCustomPicCheckout, setIsCustomPicCheckout] = useState(false);
  const [isCustomPicEdit, setIsCustomPicEdit] = useState(false);
  const [formData, setFormData] = useState({
    namaRombongan: '', picRombongan: '', noWa: '', picKantor: '', keterangan: '', catatan: '', statusPembayaran: 'Belum Transfer', listrikTambahan: false, luasLahan: 50, isGazeboPackage: false
  });

  const [selectedRecord, setSelectedRecord] = useState(null); 
  const [detailMode, setDetailMode] = useState('view'); 
  const [deletePassword, setDeletePassword] = useState('');
  const [editFormData, setEditFormData] = useState({});
  const [rescheduleData, setRescheduleData] = useState({ tanggal: '', lokasi: '' });
  const [isEditingTanggalTransfer, setIsEditingTanggalTransfer] = useState(false);
  const [tempTanggalTransfer, setTempTanggalTransfer] = useState('');
  const [isEditingTanggalTransferListrik, setIsEditingTanggalTransferListrik] = useState(false);
  const [tempTanggalTransferListrik, setTempTanggalTransferListrik] = useState('');

  const [portalSearchId, setPortalSearchId] = useState('');
  const [portalBooking, setPortalBooking] = useState(null);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadListrikFile, setUploadListrikFile] = useState(null); 
  const [isScanning, setIsScanning] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);
  const [fullScreenImage, setFullScreenImage] = useState(null);
  const [scanError, setScanError] = useState('');
  const [tanggalUploadPortal, setTanggalUploadPortal] = useState(getTodayString());

  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [selectedMediaLokasi, setSelectedMediaLokasi] = useState(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaUploadProgress, setMediaUploadProgress] = useState('');
  const [isEditingVideo, setIsEditingVideo] = useState(false);
  const [videoInputUrl, setVideoInputUrl] = useState('');

  const handleOpenMediaModal = (lokasi) => {
    setSelectedMediaLokasi(lokasi);
    setIsEditingVideo(false);
    setVideoInputUrl(lokasi.video || '');
    setMediaModalOpen(true);
  };

  const handleUploadMedia = async (e, type, index = 0) => {
    if (type !== 'photo') return;
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 900 * 1024) {
        showToast('Ukuran foto maksimal 900 KB agar muat di Database!', 'error');
        return;
    }
    
    setUploadingMedia(true);
    setMediaUploadProgress('Menyimpan foto...');
    
    const reader = new FileReader();
    reader.onload = async (event) => {
        try {
            const rawDataUrl = event.target.result;
            let updatedData = { ...selectedMediaLokasi };
            const currentPhotos = updatedData.photos || [];
            let newPhotos = [...currentPhotos];
            newPhotos[index] = rawDataUrl;
            updatedData.photos = newPhotos;
            
            const setDocPromise = setDoc(doc(db, 'masterLokasi', String(selectedMediaLokasi.id)), updatedData, { merge: true });
            const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout: Database Firebase tidak merespon setelah 10 detik.")), 10000));
            
            await Promise.race([setDocPromise, timeoutPromise]);
            
            setSelectedMediaLokasi(updatedData);
            showToast('Foto berhasil disimpan!');
        } catch (error) {
            console.error("Upload Error:", error);
            alert(`BANTU SAYA BACA INI:\n${error.message || 'Unknown error'}`);
            showToast(`Gagal: ${error.message || 'Terjadi kesalahan sistem'}`, 'error');
        } finally {
            setUploadingMedia(false);
            setMediaUploadProgress('');
        }
    };
    reader.onerror = () => {
        setUploadingMedia(false);
        showToast('Gagal membaca file dari komputer Anda!', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveVideoLink = async (link) => {
    const trimmed = (link || '').trim();
    if (!trimmed) {
      showToast('Link YouTube tidak boleh kosong!', 'error');
      return;
    }
    setUploadingMedia(true);
    setMediaUploadProgress('Menyimpan link video...');
    try {
        let updatedData = { ...selectedMediaLokasi };
        updatedData.video = trimmed;
        await setDoc(doc(db, 'masterLokasi', String(selectedMediaLokasi.id)), updatedData, { merge: true });
        setSelectedMediaLokasi(updatedData);
        setIsEditingVideo(false);
        showToast('Link Video YouTube berhasil disimpan!');
    } catch (error) {
        showToast('Gagal menyimpan link video!', 'error');
    } finally {
        setUploadingMedia(false);
        setMediaUploadProgress('');
    }
  };

  const handleDeleteMedia = async (type, index = 0) => {
    let updatedData = { ...selectedMediaLokasi };
    if (type === 'photo') {
        const currentPhotos = updatedData.photos || [];
        let newPhotos = [...currentPhotos];
        newPhotos[index] = null;
        updatedData.photos = newPhotos;
    } else if (type === 'video') {
        updatedData.video = null;
        setVideoInputUrl('');
        setIsEditingVideo(false);
    }
    try {
        await setDoc(doc(db, 'masterLokasi', String(selectedMediaLokasi.id)), updatedData, { merge: true });
        setSelectedMediaLokasi(updatedData);
        showToast(`${type === 'photo' ? 'Foto' : 'Video'} dihapus!`);
    } catch (error) {
        showToast('Gagal menghapus referensi media!', 'error');
    }
  };

  const showToast = (msg, type = 'success') => {
      setToast({ msg, type });
      setTimeout(() => setToast(null), 4000);
  };

  const fasilitasHarian = useMemo(() => {
    const sewaHariIni = sewaList.filter(sewa => sewa.tanggal_sewa === selectedDate);
    let filteredLokasi = masterLokasi;
    if (filterTipe !== 'semua') filteredLokasi = masterLokasi.filter(lokasi => lokasi.tipe === filterTipe);
    return filteredLokasi.map(lokasi => {
      const booking = sewaHariIni.find(sewa => {
          const detail = sewa.detail_lokasi;
          const isDetailValid = Array.isArray(detail) && detail.length > 0 &&
            detail.every(l => l.nama && sewa.lokasi_sewa && sewa.lokasi_sewa.includes(l.nama));
          if (isDetailValid) return detail.some(l => l.nama === lokasi.nama);
          return sewa.lokasi_sewa === lokasi.nama || (sewa.lokasi_sewa && sewa.lokasi_sewa.split(',').map(s => s.trim()).includes(lokasi.nama));
      });
      return { ...lokasi, status: booking ? 'Disewa' : 'Tersedia', bookingInfo: booking || null };
    });
  }, [selectedDate, filterTipe, sewaList, masterLokasi]);

  const { fasilitasTersedia, listSudahBayar, listBelumBayar, listDitutup } = useMemo(() => {
    const tersedia = [];
    const sudahBayar = [];
    const belumBayar = [];
    const ditutup = [];

    for (const f of fasilitasHarian) {
      if (f.status === 'Tersedia') {
        tersedia.push(f);
      } else {
        const status = f.bookingInfo?.status_pembayaran;
        if (status === 'Ditutup') {
          ditutup.push(f);
        } else if (status === 'Sudah Transfer' || status === 'Sudah Lunas' || status === 'Menunggu Verifikasi') {
          sudahBayar.push(f);
        } else {
          belumBayar.push(f);
        }
      }
    }
    return {
      fasilitasTersedia: tersedia,
      listSudahBayar: sudahBayar,
      listBelumBayar: belumBayar,
      listDitutup: ditutup
    };
  }, [fasilitasHarian]);

  const { listKegiatanSudahBayar, listKegiatanBelumBayar } = useMemo(() => {
    const kegiatanHariIni = sewaList.filter(
      s => s.tanggal_sewa === selectedDate && s.kategori_sewa === 'kegiatan' && s.status_pembayaran !== 'Batal' && s.status_pembayaran !== 'Ditutup'
    );
    const sudah = [];
    const belum = [];
    for (const k of kegiatanHariIni) {
      const status = k.status_pembayaran;
      if (status === 'Sudah Transfer' || status === 'Sudah Lunas' || status === 'Lunas' || status === 'Menunggu Verifikasi') {
        sudah.push(k);
      } else {
        belum.push(k);
      }
    }
    return { listKegiatanSudahBayar: sudah, listKegiatanBelumBayar: belum };
  }, [selectedDate, sewaList]);

  const availableLokasiForReschedule = useMemo(() => {
    if (!rescheduleData.tanggal || !selectedRecord) return [];
    const sewaHariItu = sewaList.filter(s => s.tanggal_sewa === rescheduleData.tanggal && s.id_sewa !== selectedRecord.id_sewa && s.status_pembayaran !== 'Ditutup');
    return masterLokasi.filter(l => !sewaHariItu.find(s => {
        const detail = s.detail_lokasi;
        const isDetailValid = Array.isArray(detail) && detail.length > 0 &&
          detail.every(det => det.nama && s.lokasi_sewa && s.lokasi_sewa.includes(det.nama));
        if (isDetailValid) return detail.some(det => det.nama === l.nama);
        return s.lokasi_sewa === l.nama || (s.lokasi_sewa && s.lokasi_sewa.split(',').map(x => x.trim()).includes(l.nama));
    }));
  }, [rescheduleData.tanggal, sewaList, selectedRecord, masterLokasi]);

  const availableDatesList = useMemo(() => {
    const todayStr = getTodayString();
    const dataKedepan = sewaList.filter(sewa => {
      const norm = normalizeDateString(sewa.tanggal_sewa);
      return norm >= todayStr && sewa.status_pembayaran !== 'Ditutup';
    });
    const groups = dataKedepan.reduce((acc, curr) => {
      const norm = normalizeDateString(curr.tanggal_sewa);
      if (!norm) return acc;
      if (!acc[norm]) acc[norm] = [];
      acc[norm].push(curr);
      return acc;
    }, {});
    const totalCount = dataKedepan.length;
    return {
      total: totalCount,
      dates: Object.keys(groups).sort((a, b) => new Date(a) - new Date(b)).map(date => {
        const items = groups[date];
        const isPaid = (s) => ['Sudah Transfer', 'Lunas', 'Sudah Lunas'].includes(s.status_pembayaran);
        const lunasCount = items.filter(isPaid).length;
        const belumCount = items.length - lunasCount;
        
        let hari = '';
        let tanggalPendek = '';
        let isWeekend = false;
        try {
          const [y, m, d] = date.split('-');
          const dObj = new Date(Number(y), Number(m) - 1, Number(d));
          if (!isNaN(dObj.getTime())) {
            const dayOfWeek = dObj.getDay();
            isWeekend = (dayOfWeek === 0 || dayOfWeek === 6);
            hari = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(dObj);
            const tgl = String(dObj.getDate()).padStart(2, '0');
            const bln = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(dObj);
            tanggalPendek = `${tgl} ${bln} ${y}`;
          }
        } catch (e) {}

        return {
          date,
          count: items.length,
          lunasCount,
          belumCount,
          hari,
          tanggalPendek,
          isWeekend
        };
      })
    };
  }, [sewaList]);

  const filteredSidebarDates = useMemo(() => {
    if (!sidebarDateSearch.trim()) return availableDatesList.dates;
    const q = sidebarDateSearch.toLowerCase().trim();
    return availableDatesList.dates.filter(d => {
      return (
        d.date.toLowerCase().includes(q) ||
        (d.hari && d.hari.toLowerCase().includes(q)) ||
        (d.tanggalPendek && d.tanggalPendek.toLowerCase().includes(q)) ||
        formatTanggalIndo(d.date).toLowerCase().includes(q)
      );
    });
  }, [availableDatesList, sidebarDateSearch]);

  const { groupedPembayaran, pembayaranMap } = useMemo(() => {
    const validStatuses = ['Sudah Transfer', 'Lunas', 'Sudah Lunas', 'Menunggu Verifikasi'];
    const groups = {};

    const addToGroup = (dateStr, itemObj) => {
      if (!dateStr) return;
      if (filterDatePembayaran !== '' && dateStr !== filterDatePembayaran) return;
      if (!groups[dateStr]) groups[dateStr] = [];
      groups[dateStr].push(itemObj);
    };

    sewaList.forEach(sewa => {
      const isPaidOrPending = validStatuses.includes(sewa.status_pembayaran);
      const hasBuktiListrik = Boolean(sewa.bukti_transfer_listrik || sewa.buktiTransferListrikDocUrl);

      if (!isPaidOrPending && !hasBuktiListrik) return;

      const rawTotal = Number(sewa.total_biaya) || 0;
      let baseBiayaLokasi = 0;
      if (Array.isArray(sewa.detail_lokasi) && sewa.detail_lokasi.length > 0) {
        baseBiayaLokasi = sewa.detail_lokasi.reduce((acc, loc) => acc + (Number(loc.biaya) || 0), 0);
      } else {
        baseBiayaLokasi = getBiayaLokasi(sewa.lokasi_sewa, sewa.luas_lahan);
      }

      // Jika ada bukti transfer listrik terpisah, pisahkan nominal sewa lokasi dari biaya listrik (+Rp 100.000)
      const biayaLokasi = (sewa.listrik_tambahan && hasBuktiListrik)
        ? (rawTotal >= baseBiayaLokasi + 100000 ? rawTotal - 100000 : (baseBiayaLokasi || Math.max(0, rawTotal - 100000)))
        : rawTotal;

      // 1. Mutasi Sewa Lokasi Utama
      if (isPaidOrPending) {
        const dateLokasi = normalizeDateString(sewa.tanggal_transfer);
        if (dateLokasi) {
          addToGroup(dateLokasi, {
            ...sewa,
            _isListrikRow: false,
            _hasSeparateListrik: hasBuktiListrik,
            _nominalMutasi: biayaLokasi,
            _originalRecord: sewa
          });
        }
      }

      // 2. Mutasi Pembayaran Listrik Tambahan (jika ada bukti transfer listrik terpisah / dadakan)
      if (hasBuktiListrik) {
        const dateListrik = normalizeDateString(sewa.tanggal_transfer_listrik || sewa.tanggal_transfer || sewa.tanggal_sewa);
        if (dateListrik) {
          addToGroup(dateListrik, {
            ...sewa,
            _isListrikRow: true,
            _hasSeparateListrik: true,
            _nominalMutasi: 100000,
            _originalRecord: sewa
          });
        }
      }
    });

    const list = Object.keys(groups)
      .sort((a, b) => new Date(b) - new Date(a))
      .map(date => ({ date, data: groups[date] }));
    return { groupedPembayaran: list, pembayaranMap: groups };
  }, [sewaList, filterDatePembayaran, getBiayaLokasi]);

  const calendarYear = calendarMonth.getFullYear();
  const calendarMonthIndex = calendarMonth.getMonth();
  const namaBulanKalender = new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(calendarMonth);
  const daysInMonth = new Date(calendarYear, calendarMonthIndex + 1, 0).getDate();
  const firstDay = new Date(calendarYear, calendarMonthIndex, 1).getDay();
  const blanks = Array(firstDay).fill(null);
  const calendarDays = Array.from({length: daysInMonth}, (_, i) => i + 1);

  const getTransferDataForDate = useCallback((day) => {
      const dateStr = `${calendarYear}-${String(calendarMonthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return pembayaranMap[dateStr] || [];
  }, [calendarYear, calendarMonthIndex, pembayaranMap]);

  const totalFasilitas = masterLokasi.length;
  const jumlahDisewa = useMemo(() => {
    return sewaList.filter(sewa => sewa.tanggal_sewa === selectedDate && sewa.status_pembayaran !== 'Ditutup' && sewa.kategori_sewa !== 'kegiatan').length;
  }, [sewaList, selectedDate]);
  const persentaseSewa = useMemo(() => {
    return totalFasilitas > 0 ? Math.round((jumlahDisewa / totalFasilitas) * 100) : 0;
  }, [jumlahDisewa, totalFasilitas]);

  const sewaTableData = useMemo(() => {
    const todayStr = getTodayString();
    const targetDateNorm = filterDateSewa ? normalizeDateString(filterDateSewa) : null;
    let baseList = sewaList.filter(s => s.status_pembayaran !== 'Ditutup');
    if (targetDateNorm) {
      baseList = baseList.filter(s => normalizeDateString(s.tanggal_sewa) === targetDateNorm);
    } else {
      baseList = baseList.filter(s => normalizeDateString(s.tanggal_sewa) >= todayStr);
    }

    const totalCount = baseList.length;
    const belumBayarAll = baseList.filter(s => s.status_pembayaran === 'Belum Transfer');
    const sudahBayarAll = baseList.filter(s => ['Sudah Transfer', 'Menunggu Verifikasi', 'Sudah Lunas', 'Lunas'].includes(s.status_pembayaran));

    // Filter status tab
    let statusFiltered = baseList;
    if (filterStatusSewa === 'Belum Bayar') {
      statusFiltered = belumBayarAll;
    } else if (filterStatusSewa === 'Sudah Bayar') {
      statusFiltered = sudahBayarAll;
    }

    // Apply search filter if query exists
    let dataFiltered = statusFiltered;
    if (sewaSearchQuery.trim()) {
      const q = sewaSearchQuery.toLowerCase().trim();
      dataFiltered = dataFiltered.filter(s => {
        const mNama = (s.nama_penyewa || '').toLowerCase().includes(q);
        const mLok = (s.lokasi_sewa || '').toLowerCase().includes(q);
        const mId = (s.id_sewa || '').toLowerCase().includes(q);
        const mHp = (s.no_hp_penyewa || '').toLowerCase().includes(q);
        const mKet = (s.keterangan || '').toLowerCase().includes(q);
        const mCat = (s.catatan || '').toLowerCase().includes(q);
        const mPic = (s.pic_kantor || s.pic_rombongan || '').toLowerCase().includes(q);
        return mNama || mLok || mId || mHp || mKet || mCat || mPic;
      });
    }

    // Apply in-memory sort if sewaSortField is chosen
    let sortedData = dataFiltered;
    if (sewaSortField) {
      sortedData = [...dataFiltered].sort((a, b) => {
        let valA = 0, valB = 0;
        if (sewaSortField === 'tanggal_booking') {
          valA = parseBookingDateForSort(a.tanggal_booking);
          valB = parseBookingDateForSort(b.tanggal_booking);
        } else if (sewaSortField === 'tanggal_sewa') {
          valA = parseSewaDateForSort(a.tanggal_sewa);
          valB = parseSewaDateForSort(b.tanggal_sewa);
        } else if (sewaSortField === 'hari') {
          valA = parseSewaDateForSort(a.tanggal_sewa);
          valB = parseSewaDateForSort(b.tanggal_sewa);
        } else if (sewaSortField === 'total_biaya') {
          valA = Number(a.total_biaya || 0);
          valB = Number(b.total_biaya || 0);
        } else if (sewaSortField === 'luas_lahan') {
          valA = Number(a.luas_lahan || 0);
          valB = Number(b.luas_lahan || 0);
        } else if (sewaSortField === 'pic') {
          valA = (a.pic_kantor && a.pic_kantor !== '-' ? a.pic_kantor : (a.pic_rombongan || '')).toLowerCase();
          valB = (b.pic_kantor && b.pic_kantor !== '-' ? b.pic_kantor : (b.pic_rombongan || '')).toLowerCase();
        } else if (sewaSortField === 'keterangan') {
          valA = ((a.catatan && a.catatan !== '-' ? a.catatan : a.keterangan) || '').toLowerCase();
          valB = ((b.catatan && b.catatan !== '-' ? b.catatan : b.keterangan) || '').toLowerCase();
        } else {
          valA = String(a[sewaSortField] || '').toLowerCase();
          valB = String(b[sewaSortField] || '').toLowerCase();
        }

        if (valA < valB) return sewaSortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sewaSortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return {
      targetDateNorm,
      totalCount,
      belumBayarCount: belumBayarAll.length,
      sudahBayarCount: sudahBayarAll.length,
      dataFiltered: sortedData
    };
  }, [sewaList, filterDateSewa, filterStatusSewa, sewaSearchQuery, sewaSortField, sewaSortDirection]);

  const getIconData = (tipe) => {
    switch(tipe) {
      case 'pendopo': return { icon: Tent, color: 'text-amber-600', bg: 'bg-amber-100', border: 'border-amber-200' };
      case 'lapangan': return { icon: TreePine, color: 'text-emerald-600', bg: 'bg-emerald-100', border: 'border-emerald-200' };
      default: return { icon: MapPin, color: 'text-emerald-600', bg: 'bg-emerald-100', border: 'border-emerald-200' };
    }
  };
  
  const getStatusBadgeClass = (status) => {
      const s = status || 'Belum Transfer';
      if (s === 'Sudah' || s === 'Sudah Lunas' || s === 'Sudah Transfer') return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
      if (s === 'Menunggu Verifikasi') return 'bg-blue-100 text-blue-700 border border-blue-200';
      if (s === 'Menunggu Transfer') return 'bg-amber-100 text-amber-700 border border-amber-200'; 
      if (s === 'Ditutup') return 'bg-slate-200 text-slate-700 border border-slate-300';
      return 'bg-rose-100 text-rose-700 border border-rose-200';
  };

  const handleOpenDetail = (record) => {
      if (!record) return;
      const baseRecord = record._originalRecord || record;
      const cleanDetail = getSanitizedDetailLokasi(baseRecord);
      const isMismatch = Array.isArray(baseRecord.detail_lokasi) && baseRecord.detail_lokasi.length > 0 && cleanDetail !== baseRecord.detail_lokasi;

      if (isMismatch && baseRecord.docId) {
        updateDoc(doc(db, 'sewaList', baseRecord.docId), { detail_lokasi: cleanDetail }).catch(() => {});
      }

      const activeRecord = cleanDetail ? { ...baseRecord, detail_lokasi: cleanDetail } : baseRecord;
      setSelectedRecord(activeRecord);
      setDetailMode('view');
      setIsCustomPicEdit(false);
      setIsEditingTanggalTransfer(false);
      setIsEditingTanggalTransferListrik(false);
      setEditFormData({...activeRecord});
      setRescheduleData({ tanggal: activeRecord.tanggal_sewa, lokasi: activeRecord.lokasi_sewa });
  };

  const handleSubmitBooking = async (e) => {
    e.preventDefault();
    if (cartLokasi.length === 0) return;

    // Kunci instan (0ms) agar klik ganda/berulang pada tombol submit tidak membuat 2-3 ID sewa
    if (isSubmittingBookingRef.current) return;

    // Validasi pencegahan duplikat: pastikan fasilitas yang dipilih belum terdaftar aktif pada tanggal tersebut
    const targetDateNorm = normalizeDateString(selectedDate);
    const activeOnDate = sewaList.filter(s => {
      if (s.status_pembayaran === 'Batal') return false;
      return normalizeDateString(s.tanggal_sewa) === targetDateNorm;
    });

    const conflictingLokasi = [];
    for (const loc of cartLokasi) {
      const targetName = String(loc.nama || '').trim().toUpperCase();
      const alreadyBooked = activeOnDate.some(s => {
        const parts = String(s.lokasi_sewa || '').split(',').map(p => p.trim().toUpperCase());
        if (parts.includes(targetName)) return true;
        if (Array.isArray(s.detail_lokasi) && s.detail_lokasi.some(d => String(d?.nama || '').trim().toUpperCase() === targetName)) return true;
        return false;
      });
      if (alreadyBooked) conflictingLokasi.push(loc.nama);
    }

    if (conflictingLokasi.length > 0) {
      showToast(`Fasilitas ${conflictingLokasi.join(', ')} sudah terdaftar pada tanggal tersebut!`, 'error');
      return;
    }

    isSubmittingBookingRef.current = true;
    setIsSubmittingBooking(true);

    const currentDateTime = new Date().toLocaleString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const generatedId = `TMR-${Math.floor(10000 + Math.random() * 90000)}`;
    
    const jumlahLapangan = cartLokasi.filter(l => l.tipe === 'lapangan').length;
    const isLapangan = jumlahLapangan > 0;
    const luas_lahan_total = isLapangan ? Math.max(Number(formData.luasLahan), 50) : null;
    const luas_per_lapangan = isLapangan ? (luas_lahan_total / jumlahLapangan) : null;

    let totalBiayaLokasi = 0;
    const detail_lokasi = cartLokasi.map(lokasi => {
        let biaya = 0;
        let luas = null;
        if (lokasi.tipe === 'lapangan') {
            luas = luas_per_lapangan;
            const hargaM2 = (Number(lokasi.harga) > 0 && Number(lokasi.harga) <= 50000) ? Number(lokasi.harga) : 2000;
            biaya = luas * hargaM2;
        } else if (lokasi.nama === 'GAZEBO' && formData.isGazeboPackage) {
            biaya = 650000;
        } else {
            biaya = getBiayaLokasi(lokasi.nama);
        }
        totalBiayaLokasi += biaya;
        return { nama: lokasi.nama, luas: luas, biaya: biaya };
    });

    const biayaListrik = formData.listrikTambahan ? 100000 : 0;
    const totalBiaya = totalBiayaLokasi + biayaListrik;
    const isLunas = formData.statusPembayaran === 'Sudah Transfer';
    const lokasiSewaString = cartLokasi.map(l => l.nama).join(', ');

    const newBooking = {
      id_sewa: generatedId,
      tanggal_sewa: selectedDate, 
      lokasi_sewa: lokasiSewaString,
      detail_lokasi: detail_lokasi,
      is_gazebo_package: formData.isGazeboPackage || false,
      nama_penyewa: formData.namaRombongan || '-',
      pic_rombongan: formData.picRombongan || '-',
      no_hp_penyewa: formData.noWa || '-',
      pic_kantor: formData.picKantor || '-',
      keterangan: formData.keterangan || '-',
      catatan: formData.catatan || '-',
      status_pembayaran: formData.statusPembayaran || 'Belum Transfer',
      listrik_tambahan: formData.listrikTambahan || false,
      akses_upload_listrik: false, 
      luas_lahan: luas_lahan_total,
      total_biaya: totalBiaya,
      tanggal_booking: currentDateTime,
      batas_pembayaran: (() => { const d = new Date(); d.setDate(d.getDate() + 3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(),
      tanggal_transfer: isLunas ? getTodayString() : null,
      bukti_transfer: null, 
      bukti_transfer_listrik: null, 
      ocr_data: null, 
      history_reschedule: []
    };

    try {
      const docRef = await addDoc(collection(db, 'sewaList'), newBooking);
      newBooking.docId = docRef.id;
      
      // SINKRONISASI KE TABEL PUBLIK (Hanya tanggal & lokasi untuk keamanan)
      await setDoc(doc(db, 'publicSewaList', docRef.id), {
        tanggal_sewa: newBooking.tanggal_sewa,
        lokasi_sewa: newBooking.lokasi_sewa
      });

      setCartLokasi([]);
      setIsCheckoutOpen(false);
      setIsCustomPicCheckout(false);
      setFormData({ namaRombongan: '', picRombongan: '', noWa: '', picKantor: '', keterangan: '', catatan: '', statusPembayaran: 'Belum Transfer', listrikTambahan: false, luasLahan: 50, isGazeboPackage: false });
      handleOpenDetail(newBooking);
      showToast('Reservasi baru berhasil ditambahkan!');
    } catch (error) {
      showToast('Gagal menyimpan reservasi!', 'error');
    } finally {
      isSubmittingBookingRef.current = false;
      setIsSubmittingBooking(false);
    }
  };

  const handleKirimWA = () => {
    if (!selectedRecord) return;
    const isKegiatan = selectedRecord.kategori_sewa === 'kegiatan';
    const biayaLokasi = isKegiatan ? (Number(selectedRecord.total_biaya) || 0) : getBiayaLokasi(selectedRecord.lokasi_sewa, selectedRecord.luas_lahan);
    const biayaListrik = (!isKegiatan && selectedRecord.listrik_tambahan) ? 100000 : 0;
    const totalBayar = selectedRecord.total_biaya !== undefined ? selectedRecord.total_biaya : (biayaLokasi + biayaListrik);
    const isLapangan = !isKegiatan && masterLokasi.find(l => l.nama === selectedRecord.lokasi_sewa)?.tipe === 'lapangan';
    const luasText = isLapangan ? `\nLuas Lahan: ${selectedRecord.luas_lahan} m²` : '';

    const rincianBiayaText = (!isKegiatan && selectedRecord.listrik_tambahan)
        ? `\nTarif Sewa Lokasi: ${formatRupiah(biayaLokasi)}\nTambahan Listrik: ${formatRupiah(biayaListrik)}\nJumlah yang harus dibayar: *${formatRupiah(totalBayar)}*`
        : `\nJumlah yang harus dibayar: *${formatRupiah(totalBayar)}*`;

    const msg = isKegiatan
      ? `Terima kasih telah melakukan pendaftaran kegiatan di Taman Margasatwa Ragunan.

ID Transaksi: *${selectedRecord.id_sewa}*
Nama Penyewa / Instansi: ${selectedRecord.nama_penyewa} ${selectedRecord.pic_rombongan !== '-' && selectedRecord.pic_rombongan !== selectedRecord.nama_penyewa ? `(${selectedRecord.pic_rombongan})` : ''}
Jenis Kegiatan: *${selectedRecord.kegiatan || selectedRecord.lokasi_sewa}*
Tanggal Kegiatan: ${formatTanggalPendek(selectedRecord.tanggal_sewa)}${rincianBiayaText}
${selectedRecord.batas_pembayaran ? `\nHarap lakukan pembayaran maksimal pada *${formatTanggalIndo(selectedRecord.batas_pembayaran)} pukul 23:59 WIB*. Lewat dari batas waktu tersebut, link upload akan tertutup otomatis.` : ''}
Silahkan lihat detail nomor rekening dan kirim bukti pembayaran melalui link berikut ini:
https://${window.location.host}/upload/${selectedRecord.docId}

Terima kasih.`
      : `Terima kasih telah melakukan pemesanan fasilitas di Taman Margasatwa Ragunan.

ID Sewa: *${selectedRecord.id_sewa}*
Nama Penyewa: ${selectedRecord.nama_penyewa} ${selectedRecord.pic_rombongan !== '-' && selectedRecord.pic_rombongan !== selectedRecord.nama_penyewa ? `(${selectedRecord.pic_rombongan})` : ''}
Lokasi Sewa: ${selectedRecord.lokasi_sewa}${luasText}
Tanggal Sewa: ${formatTanggalPendek(selectedRecord.tanggal_sewa)}${rincianBiayaText}
${selectedRecord.batas_pembayaran ? `\nHarap lakukan pembayaran maksimal pada *${formatTanggalIndo(selectedRecord.batas_pembayaran)} pukul 23:59 WIB*. Lewat dari batas waktu tersebut, link upload akan tertutup otomatis.` : ''}
Silahkan lihat detail nomor rekening dan kirim bukti pembayaran melalui link berikut ini:
https://${window.location.host}/upload/${selectedRecord.docId}

Terima kasih.`;

    const rawPhone = String(selectedRecord.no_hp_penyewa || '');
    let phone = rawPhone.replace(/\D/g, ''); 
    if (phone.startsWith('0')) phone = '62' + phone.substring(1);
    
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleKirimWAReminder = (recordToRemind = null) => {
    const record = recordToRemind || selectedRecord;
    if (!record) return;

    const isKegiatan = record.kategori_sewa === 'kegiatan';
    const biayaLokasi = isKegiatan ? (Number(record.total_biaya) || 0) : getBiayaLokasi(record.lokasi_sewa, record.luas_lahan);
    const biayaListrik = (!isKegiatan && record.listrik_tambahan) ? 100000 : 0;
    const totalBayar = record.total_biaya !== undefined ? record.total_biaya : (biayaLokasi + biayaListrik);
    const isLapangan = !isKegiatan && masterLokasi.find(l => l.nama === record.lokasi_sewa)?.tipe === 'lapangan';
    const luasText = isLapangan ? `\nLuas Lahan: ${record.luas_lahan} m²` : '';
    const batasText = record.batas_pembayaran ? formatTanggalIndo(record.batas_pembayaran) : 'besok';

    const msg = `Halo Bapak/Ibu *${record.nama_penyewa}*,

Mengingatkan kembali mengenai ${isKegiatan ? 'pendaftaran kegiatan' : 'reservasi fasilitas'} di *Taman Margasatwa Ragunan*:

📌 *ID Transaksi:* ${record.id_sewa}
📍 *${isKegiatan ? 'Jenis Kegiatan' : 'Lokasi'}:* ${record.kegiatan || record.lokasi_sewa}${luasText}
📅 *Tanggal ${isKegiatan ? 'Kegiatan' : 'Kunjungan'}:* ${formatTanggalPendek(record.tanggal_sewa)}
💰 *Total Biaya:* ${formatRupiah(totalBayar)}

⏰ *PENTING - BATAS WAKTU TERSISA 1 HARI:*
Batas akhir pembayaran & unggah bukti transfer adalah besok, *${batasText} pukul 23:59 WIB*.

Apabila pembayaran dan bukti transfer belum diunggah melewati batas waktu tersebut, maka *sistem akan otomatis membatalkan pesanan*.

💳 *Lihat No. Rekening & Unggah Bukti Transfer di sini:*
https://${window.location.host}/upload/${record.docId}

*(Jika Bapak/Ibu sudah melakukan transfer, mohon segera unggah buktinya melalui link di atas agar pesanan segera diverifikasi petugas. Abaikan pesan ini jika sudah mengunggah).*

Terima kasih,
*Unit Pengelola Taman Margasatwa Ragunan*`;

    const rawPhone = String(record.no_hp_penyewa || '');
    let phone = rawPhone.replace(/\D/g, ''); 
    if (phone.startsWith('0')) phone = '62' + phone.substring(1);
    
    if (!phone) {
      showToast('Nomor WhatsApp penyewa tidak valid atau kosong!', 'error');
      return;
    }

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Membuka WhatsApp untuk mengirim Reminder H-1...');
  };

  const handlePerpanjangWaktu = async (record) => {
      const d = new Date();
      d.setDate(d.getDate() + 3);
      const newBatas = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      try {
          await updateDoc(doc(db, 'sewaList', record.docId), { batas_pembayaran: newBatas });
          setSewaList(prev => prev.map(item => item.docId === record.docId ? { ...item, batas_pembayaran: newBatas } : item));
          setSelectedRecord(prev => ({ ...prev, batas_pembayaran: newBatas }));
          showToast('Batas waktu berhasil diperpanjang 3 hari.');
      } catch (error) {
          showToast('Gagal memperpanjang batas waktu', 'error');
      }
  };

  const handleKirimWABatal = async (record) => {
      const msg = `Mohon maaf Bapak/Ibu ${record.nama_penyewa}, karena tidak ada konfirmasi pembayaran hingga batas waktu yang telah ditentukan, maka pesanan reservasi lokasi ${record.lokasi_sewa} untuk tanggal ${formatTanggalPendek(record.tanggal_sewa)} dengan ID ${record.id_sewa} terpaksa *kami batalkan* otomatis oleh sistem.\n\nTerima kasih.`;
      const rawPhone = String(record.no_hp_penyewa || '');
      let phone = rawPhone.replace(/\D/g, ''); 
      if (phone.startsWith('0')) phone = '62' + phone.substring(1);
      
      try {
          await updateDoc(doc(db, 'sewaList', record.docId), { status_pembayaran: 'Batal' });
          await deleteDoc(doc(db, 'publicSewaList', record.docId));
          setSewaList(prev => prev.map(item => item.docId === record.docId ? { ...item, status_pembayaran: 'Batal' } : item));
          setSelectedRecord(prev => ({ ...prev, status_pembayaran: 'Batal' }));
          showToast('Pesanan telah dibatalkan.');
          
          const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
          const link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
      } catch (error) {
          showToast('Gagal membatalkan pesanan', 'error');
      }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    let detailLokasiUpdate = selectedRecord.detail_lokasi || null;
    let biayaLokasi = 0;

    if (selectedRecord.kategori_sewa === 'kegiatan') {
        const manualBiaya = Number(String(editFormData.total_biaya ?? selectedRecord.total_biaya ?? 0).replace(/\D/g, '')) || 0;
        const namaKeg = editFormData.lokasi_sewa || editFormData.kegiatan || selectedRecord.lokasi_sewa;
        detailLokasiUpdate = [{ nama: namaKeg, luas: null, biaya: manualBiaya }];
        biayaLokasi = manualBiaya;
        editFormData.kegiatan = namaKeg;
        editFormData.lokasi_sewa = namaKeg;
    } else if (selectedRecord.detail_lokasi && Array.isArray(selectedRecord.detail_lokasi)) {
        const jumlahLapangan = selectedRecord.detail_lokasi.filter(l => l.luas !== null).length;
        const luas_lahan_total = Math.max(Number(editFormData.luas_lahan || 50), 50);
        const luas_per_lapangan = jumlahLapangan > 0 ? (luas_lahan_total / jumlahLapangan) : null;
        
        detailLokasiUpdate = selectedRecord.detail_lokasi.map(loc => {
            if (loc.luas !== null) {
                const updatedLuas = luas_per_lapangan;
                const updatedBiaya = updatedLuas * 2000;
                biayaLokasi += updatedBiaya;
                return { ...loc, luas: updatedLuas, biaya: updatedBiaya };
            } else {
                biayaLokasi += loc.biaya;
                return loc;
            }
        });
    } else {
        biayaLokasi = getBiayaLokasi(selectedRecord.lokasi_sewa, editFormData.luas_lahan);
    }

    const biayaListrik = editFormData.listrik_tambahan ? 100000 : 0;
    const updatedRecord = { 
        ...selectedRecord, 
        ...editFormData,
        detail_lokasi: detailLokasiUpdate,
        akses_upload_listrik: (editFormData.listrik_tambahan && !selectedRecord.listrik_tambahan && (selectedRecord.status_pembayaran === 'Sudah Transfer' || selectedRecord.status_pembayaran === 'Lunas' || selectedRecord.status_pembayaran === 'Sudah Lunas')) ? true : (editFormData.akses_upload_listrik || false),
        total_biaya: biayaLokasi + biayaListrik 
    };

    try {
        const { docId, ...dataToUpdate } = updatedRecord;
        await updateDoc(doc(db, 'sewaList', selectedRecord.docId), dataToUpdate);
        setSelectedRecord(updatedRecord);
        setDetailMode('view');
        showToast('Data pengunjung berhasil diperbarui!');
    } catch (error) {
        showToast('Gagal memperbarui data!', 'error');
    }
  };

  const handleSaveReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleData.lokasi) {
        showToast('Pilih lokasi yang tersedia terlebih dahulu!', 'error');
        return;
    }
    const now = new Date().toLocaleString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const historyItem = { dari_tanggal: selectedRecord.tanggal_sewa, dari_lokasi: selectedRecord.lokasi_sewa, ke_tanggal: rescheduleData.tanggal, ke_lokasi: rescheduleData.lokasi, waktu: now };
    const newHistory = [...(selectedRecord.history_reschedule || []), historyItem];
    
    const locInfo = masterLokasi.find(l => l.nama === rescheduleData.lokasi);
    const isLapanganReschedule = locInfo?.tipe === 'lapangan' || (rescheduleData.lokasi && rescheduleData.lokasi.includes('LAP'));
    const luas_lahan_reschedule = isLapanganReschedule ? Math.max(Number(selectedRecord.luas_lahan || 50), 50) : null;
    
    const biayaLokasiBaru = getBiayaLokasi(rescheduleData.lokasi, luas_lahan_reschedule);
    const biayaListrik = selectedRecord.listrik_tambahan ? 100000 : 0;

    const newDetailLokasi = [{
        nama: rescheduleData.lokasi,
        luas: luas_lahan_reschedule,
        biaya: biayaLokasiBaru
    }];

    const updatedRecord = { 
        ...selectedRecord, 
        tanggal_sewa: rescheduleData.tanggal, 
        lokasi_sewa: rescheduleData.lokasi, 
        detail_lokasi: newDetailLokasi,
        luas_lahan: luas_lahan_reschedule,
        total_biaya: biayaLokasiBaru + biayaListrik,
        history_reschedule: newHistory 
    };
    
    try {
        const { docId, ...dataToUpdate } = updatedRecord;
        await updateDoc(doc(db, 'sewaList', selectedRecord.docId), dataToUpdate);
        await setDoc(doc(db, 'publicSewaList', selectedRecord.docId), {
            tanggal_sewa: updatedRecord.tanggal_sewa,
            lokasi_sewa: updatedRecord.lokasi_sewa
        }, { merge: true });
        setSelectedRecord(updatedRecord);
        setDetailMode('view');
        showToast('Jadwal berhasil dipindahkan!', 'success');
    } catch (error) {
        showToast('Gagal memindahkan jadwal!', 'error');
    }
  };

  // --- FORMAT NAMA LOKASI DENGAN LUAS LAHAN JIKA LAPANGAN / MEMILIKI LUAS ---
  const formatLokasiWithLuas = useCallback((record) => {
    if (!record) return '-';
    const isLokasiLap = (locName) => {
      if (!locName) return false;
      const upper = String(locName).toUpperCase();
      if (upper.includes('LAP')) return true;
      const match = masterLokasi.find(l => l.nama && l.nama.toUpperCase() === upper);
      return match?.tipe === 'lapangan';
    };

    let displayLokasi = record.lokasi_sewa || '-';

    const isDetailValid = Array.isArray(record.detail_lokasi) && 
      record.detail_lokasi.length > 0 &&
      record.detail_lokasi.every(loc => loc.nama && record.lokasi_sewa && record.lokasi_sewa.includes(loc.nama)) &&
      (record.lokasi_sewa || '').split(',').every(name => record.detail_lokasi.some(loc => loc.nama && loc.nama.trim().toUpperCase() === name.trim().toUpperCase()));

    if (isDetailValid) {
      return record.detail_lokasi.map(loc => {
        const isLap = isLokasiLap(loc.nama) || (loc.luas && Number(loc.luas) > 0);
        if (isLap) {
          const luas = loc.luas || record.luas_lahan || 50;
          return `${loc.nama} (${luas} m²)`;
        }
        return loc.nama;
      }).join(', ');
    } else {
      if (displayLokasi.includes(',')) {
        return displayLokasi.split(',').map(item => {
          const trimmed = item.trim();
          const isLap = isLokasiLap(trimmed);
          if (isLap && !trimmed.includes('m²') && !trimmed.includes('m2')) {
            let luas = record.luas_lahan;
            if (!luas) {
              const m = (record.keterangan || '').match(/Luas(?:\s+Lahan)?[:\s]*(\d+)/i);
              if (m) luas = m[1];
              else luas = 50;
            }
            return `${trimmed} (${luas} m²)`;
          }
          return trimmed;
        }).join(', ');
      } else {
        const isLap = isLokasiLap(displayLokasi) || (record.luas_lahan && Number(record.luas_lahan) > 0);
        if (isLap && !displayLokasi.includes('m²') && !displayLokasi.includes('m2')) {
          let luas = record.luas_lahan;
          if (!luas) {
            if (Array.isArray(record.detail_lokasi) && record.detail_lokasi[0]?.luas) {
              luas = record.detail_lokasi[0].luas;
            }
          }
          if (!luas) {
            const m = (record.keterangan || '').match(/Luas(?:\s+Lahan)?[:\s]*(\d+)/i);
            if (m) luas = m[1];
          }
          if (!luas && (record.total_biaya && record.total_biaya >= 100000)) {
            const biayaLokasiMurni = record.listrik_tambahan ? (record.total_biaya - 100000) : record.total_biaya;
            if (biayaLokasiMurni > 0 && biayaLokasiMurni % 2000 === 0) {
              luas = Math.round(biayaLokasiMurni / 2000);
            }
          }
          if (!luas) {
            luas = 50;
          }
          displayLokasi = `${displayLokasi} (${luas} m²)`;
        }
        return displayLokasi;
      }
    }
  }, [masterLokasi]);

  // --- HANDLER FITUR CETAK PENANDA LOKASI (F4 LANDSCAPE) ---
  const handlePrintPenanda = () => {
    if (!selectedRecord) return;
    
    const tglStr = formatTanggalPendek(selectedRecord.tanggal_sewa);
    const displayLokasi = formatLokasiWithLuas(selectedRecord);

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Cetak Penanda Lokasi</title>
          <style>
            @page { 
              size: 330mm 215mm; 
              margin: 0; 
            }
            body { 
              font-family: 'Arial', sans-serif; 
              background-color: #ffffff; 
              margin: 0; 
              padding: 0; 
              width: 330mm;
              height: 215mm;
              overflow: hidden; 
              -webkit-print-color-adjust: exact; 
              print-color-adjust: exact; 
            }
            .print-container {
              width: 100%;
              height: 100%;
              padding: 10mm 15mm;
              box-sizing: border-box;
              display: flex;
              flex-direction: column;
              border: 15px solid #059669; 
              background-color: #f0fdf4; 
            }
            .header {
              text-align: center;
              border-bottom: 4px solid #059669;
              padding-bottom: 5mm;
              margin-bottom: 5mm;
              flex-shrink: 0;
            }
            .header h1 { 
              font-size: 38px; 
              color: #064e3b; 
              margin: 0; 
              font-weight: 900; 
              letter-spacing: 2px; 
            }
            .header h2 { 
              font-size: 24px; 
              color: #059669; 
              margin: 5px 0 0 0; 
              letter-spacing: 5px; 
            }
            .content {
              flex: 1;
              display: flex;
              flex-direction: column;
              justify-content: center;
              align-items: center;
              text-align: center;
              overflow: hidden;
            }
            .date-badge {
              background-color: #059669;
              color: white;
              padding: 10px 40px;
              border-radius: 50px;
              font-size: 28px;
              font-weight: bold;
              margin-bottom: 15px;
              box-shadow: 0 4px 6px rgba(0,0,0,0.1);
              flex-shrink: 0;
            }
            .lokasi-label { 
              font-size: 20px; 
              color: #047857; 
              font-weight: bold; 
              margin-bottom: 5px; 
              text-transform: uppercase; 
              letter-spacing: 2px; 
              flex-shrink: 0;
            }
            .lokasi-value { 
              font-size: 40px; 
              color: #b45309; 
              font-weight: 900; 
              margin: 0 0 20px 0; 
              background: #fffbeb; 
              padding: 10px 30px; 
              border-radius: 20px; 
              border: 4px dashed #f59e0b; 
              max-width: 90%;
              word-wrap: break-word;
              line-height: 1.2;
              text-align: center;
              flex-shrink: 0;
            }
            .rombongan-label { 
              font-size: 24px; 
              color: #064e3b; 
              font-weight: bold; 
              margin-bottom: 5px; 
              flex-shrink: 0;
            }
            .rombongan-value { 
              font-size: 75px; 
              color: #064e3b; 
              font-weight: 900; 
              line-height: 1.1; 
              margin: 0 0 15px 0; 
              text-transform: uppercase; 
              text-shadow: 2px 2px 0px rgba(0,0,0,0.05); 
              word-wrap: break-word; 
              max-width: 100%; 
              display: -webkit-box;
              -webkit-line-clamp: 2; 
              -webkit-box-orient: vertical;
              overflow: hidden;
            }
            .pic-container { 
              margin-top: 10px; 
              font-size: 24px; 
              font-weight: bold; 
              color: #065f46; 
              border-top: 3px solid #059669; 
              padding-top: 15px; 
              width: 80%; 
              flex-shrink: 0;
            }
            .footer {
              text-align: center;
              margin-top: auto;
              padding-top: 10px;
              font-size: 14px;
              color: #064e3b;
              font-weight: bold;
              flex-shrink: 0;
            }
          </style>
        </head>
        <body>
          <div class="print-container">
            <div class="header">
              <h1>TAMAN MARGASATWA RAGUNAN</h1>
              <h2>RESERVASI FASILITAS</h2>
            </div>
            <div class="content">
              <div class="date-badge">${tglStr}</div>
              
              <div class="lokasi-label">LOKASI PENYEWAAN</div>
              <div class="lokasi-value">${displayLokasi}</div>
              
              <div class="rombongan-label">DISIAPKAN UNTUK ROMBONGAN:</div>
              <div class="rombongan-value">${selectedRecord.nama_penyewa}</div>
              
              <div class="pic-container">
                PIC Rombongan: <span style="color: #b45309;">${selectedRecord.pic_rombongan || '-'}</span>
              </div>
            </div>
            <div class="footer">
              Sistem Informasi Manajemen Fasilitas Taman Margasatwa Ragunan
            </div>
          </div>
        </body>
      </html>
    `;

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(htmlContent);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => {
        document.body.removeChild(iframe);
      }, 1000);
    }, 500);
  };

  // --- HELPER: PERTAJAM TEKS BUKTI TRANSFER & SESUAIKAN UKURAN PROPORSIONAL 1 HALAMAN ---
  const prepareReceiptImageForDoc = (srcDataUrl) => {
    return new Promise((resolve) => {
      const fallback = {
        dataUrl: srcDataUrl,
        displayWidth: 340,
        displayHeight: 520,
      };
      if (!srcDataUrl) return resolve(fallback);

      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const origW = img.naturalWidth || img.width || 600;
          const origH = img.naturalHeight || img.height || 900;

          // 1. Render ke canvas resolusi tinggi (supersampling jika gambar kecil agar huruf tajam)
          const TARGET_MIN_W = 960;
          const MAX_WORK_W = 1200;
          const MAX_WORK_H = 1800;
          let scale = origW < TARGET_MIN_W ? TARGET_MIN_W / origW : 1;
          if (origW * scale > MAX_WORK_W || origH * scale > MAX_WORK_H) {
            scale = Math.min(MAX_WORK_W / origW, MAX_WORK_H / origH);
          }
          const workW = Math.max(1, Math.round(origW * scale));
          const workH = Math.max(1, Math.round(origH * scale));

          const workCanvas = document.createElement('canvas');
          workCanvas.width = workW;
          workCanvas.height = workH;
          const workCtx = workCanvas.getContext('2d');
          workCtx.imageSmoothingEnabled = true;
          workCtx.imageSmoothingQuality = 'high';
          workCtx.fillStyle = '#FFFFFF';
          workCtx.fillRect(0, 0, workW, workH);
          workCtx.drawImage(img, 0, 0, workW, workH);

          // 2. Auto-trim area kosong polos berlebih di tepi atas/bawah/kiri/kanan screenshot
          const imgDataObj = workCtx.getImageData(0, 0, workW, workH);
          const data = imgDataObj.data;

          const isRowUniform = (y) => {
            const xStart = Math.floor(workW * 0.08);
            const xEnd = Math.ceil(workW * 0.92);
            const baseIdx = (y * workW + xStart) * 4;
            const r0 = data[baseIdx], g0 = data[baseIdx + 1], b0 = data[baseIdx + 2];
            for (let x = xStart; x < xEnd; x += 3) {
              const idx = (y * workW + x) * 4;
              if (
                Math.abs(data[idx] - r0) > 8 ||
                Math.abs(data[idx + 1] - g0) > 8 ||
                Math.abs(data[idx + 2] - b0) > 8
              ) {
                return false;
              }
            }
            return true;
          };

          const isColUniform = (x, yTop, yBot) => {
            const yStart = Math.max(yTop, Math.floor(workH * 0.08));
            const yEnd = Math.min(yBot, Math.ceil(workH * 0.92));
            const baseIdx = (yStart * workW + x) * 4;
            const r0 = data[baseIdx], g0 = data[baseIdx + 1], b0 = data[baseIdx + 2];
            for (let y = yStart; y < yEnd; y += 3) {
              const idx = (y * workW + x) * 4;
              if (
                Math.abs(data[idx] - r0) > 8 ||
                Math.abs(data[idx + 1] - g0) > 8 ||
                Math.abs(data[idx + 2] - b0) > 8
              ) {
                return false;
              }
            }
            return true;
          };

          const maxTopTrim = Math.floor(workH * 0.22);
          let topTrim = 0;
          while (topTrim < maxTopTrim && isRowUniform(topTrim)) topTrim++;
          topTrim = Math.max(0, topTrim - 8);

          const maxBottomTrim = Math.floor(workH * 0.22);
          let bottomTrim = 0;
          while (bottomTrim < maxBottomTrim && isRowUniform(workH - 1 - bottomTrim)) bottomTrim++;
          bottomTrim = Math.max(0, bottomTrim - 8);

          const cropY = topTrim;
          const cropH = Math.max(120, workH - topTrim - bottomTrim);

          const maxSideTrim = Math.floor(workW * 0.22);
          let leftTrim = 0;
          while (leftTrim < maxSideTrim && isColUniform(leftTrim, cropY, cropY + cropH)) leftTrim++;
          leftTrim = Math.max(0, leftTrim - 8);

          let rightTrim = 0;
          while (rightTrim < maxSideTrim && isColUniform(workW - 1 - rightTrim, cropY, cropY + cropH)) rightTrim++;
          rightTrim = Math.max(0, rightTrim - 8);

          const cropX = leftTrim;
          const cropW = Math.max(120, workW - leftTrim - rightTrim);

          // 3. Adaptive Text Clarity Filter (Memperjelas & mempertajam tulisan struk/m-banking)
          const totalPixels = workW * workH;
          const lum = new Float32Array(totalPixels);
          let lumSum = 0;
          for (let i = 0, p = 0; i < data.length; i += 4, p++) {
            const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            lum[p] = l;
            lumSum += l;
          }
          const avgLum = lumSum / Math.max(1, totalPixels);
          const isLightBg = avgLum > 135;

          const yMin = Math.max(3, cropY);
          const yMax = Math.min(workH - 3, cropY + cropH);
          const xMin = Math.max(3, cropX);
          const xMax = Math.min(workW - 3, cropX + cropW);

          for (let y = yMin; y < yMax; y++) {
            const rowOffset = y * workW;
            for (let x = xMin; x < xMax; x++) {
              const p = rowOffset + x;
              const l = lum[p];

              // Radius 1 untuk unsharp mask tepi karakter
              const meanNear = (
                lum[p - 1] + lum[p + 1] +
                lum[p - workW] + lum[p + workW]
              ) * 0.25;

              // Radius 2-3 untuk mendeteksi goresan huruf terhadap background lokal
              const meanWide = (
                lum[p - 2] + lum[p + 2] +
                lum[p - 2 * workW] + lum[p + 2 * workW] +
                lum[p - 3] + lum[p + 3] +
                lum[p - 3 * workW] + lum[p + 3 * workW]
              ) * 0.125;

              let newL = l;

              if (isLightBg) {
                const localStrokeDiff = meanWide - l;
                if (localStrokeDiff > 3.5) {
                  // Pertegas goresan teks tipis/abu-abu (No. Referensi, tanggal, rekening, nominal)
                  newL -= localStrokeDiff * 0.72;
                }
                newL += (l - meanNear) * 0.55;

                if (newL > 243 && meanWide > 238) {
                  newL = 255;
                } else if (newL < 225) {
                  const norm = Math.max(0, newL) / 225;
                  newL = Math.pow(norm, 1.22) * 225;
                }
              } else {
                // Dark mode screenshot: pertegas teks terang di atas background gelap
                const localStrokeDiff = l - meanWide;
                if (localStrokeDiff > 3.5) {
                  newL += localStrokeDiff * 0.65;
                }
                newL += (l - meanNear) * 0.5;
              }

              newL = Math.max(0, Math.min(255, newL));

              const idx = p * 4;
              const r = data[idx], g = data[idx + 1], b = data[idx + 2];
              const sat = Math.max(r, g, b) - Math.min(r, g, b);

              if (isLightBg && sat < 28 && newL < 210) {
                // Teks hitam/abu-abu: bersihkan artefak warna JPEG agar huruf tajam sempurna
                const v = Math.round(newL);
                data[idx] = v;
                data[idx + 1] = v;
                data[idx + 2] = v;
              } else if (l > 1) {
                const ratio = newL / l;
                data[idx] = Math.max(0, Math.min(255, Math.round(r * ratio)));
                data[idx + 1] = Math.max(0, Math.min(255, Math.round(g * ratio)));
                data[idx + 2] = Math.max(0, Math.min(255, Math.round(b * ratio)));
              }
            }
          }

          workCtx.putImageData(imgDataObj, 0, 0);

          // 4. Render area hasil crop ke canvas output
          const outCanvas = document.createElement('canvas');
          outCanvas.width = cropW;
          outCanvas.height = cropH;
          const outCtx = outCanvas.getContext('2d');
          outCtx.fillStyle = '#FFFFFF';
          outCtx.fillRect(0, 0, cropW, cropH);
          outCtx.drawImage(workCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

          // 5. Hitung dimensi tampilan maksimal memenuhi 1 halaman penuh tanpa berpindah ke halaman 2
          const MAX_DISPLAY_W = 600;
          const MAX_DISPLAY_H = 590;
          const fitRatio = Math.min(MAX_DISPLAY_W / cropW, MAX_DISPLAY_H / cropH);
          let displayWidth = Math.max(220, Math.round(cropW * fitRatio));
          const displayHeight = Math.max(220, Math.round(cropH * fitRatio));

          // Jika screenshot ponsel bertipe panjang/ramping, lebarkan sedikit secara proporsional agar lebih besar memenuhi ruang halaman
          if (displayWidth / displayHeight < 0.62) {
            displayWidth = Math.min(MAX_DISPLAY_W, Math.round(displayWidth * 1.18), Math.round(displayHeight * 0.62));
          }

          const enhancedDataUrl = outCanvas.toDataURL('image/jpeg', 0.92);
          resolve({
            dataUrl: enhancedDataUrl,
            displayWidth,
            displayHeight,
          });
        } catch (err) {
          console.warn('Enhancement fallback:', err);
          const origW = img.naturalWidth || img.width || 500;
          const origH = img.naturalHeight || img.height || 800;
          const fitRatio = Math.min(600 / origW, 590 / origH);
          resolve({
            dataUrl: srcDataUrl,
            displayWidth: Math.round(origW * fitRatio),
            displayHeight: Math.round(origH * fitRatio),
          });
        }
      };
      img.onerror = () => resolve(fallback);
      img.src = srcDataUrl;
    });
  };

  // --- HELPER: MEMBUAT FILE DOCX NATIVE AGAR MARGIN ATAS (HEADER) GOOGLE DOCS 1.5 CM & IMAGE MAKSIMAL 1 HALAMAN ---
  const buildBuktiTransferDocxBlob = ({ titleText, detailRows, enhancedImg }) => {
    const escapeXmlStr = (unsafe) => {
      if (unsafe === undefined || unsafe === null) return '';
      return String(unsafe).replace(/[<>&'"]/g, (c) => {
        switch (c) {
          case '<': return '&lt;';
          case '>': return '&gt;';
          case '&': return '&amp;';
          case "'": return '&apos;';
          case '"': return '&quot;';
          default: return c;
        }
      });
    };

    const rawDataUrl = enhancedImg?.dataUrl || '';
    const isPng = rawDataUrl.startsWith('data:image/png');
    const imgExt = isPng ? 'png' : 'jpeg';
    const imgMime = isPng ? 'image/png' : 'image/jpeg';
    const base64Clean = rawDataUrl.includes(',') ? rawDataUrl.split(',')[1] : rawDataUrl;

    // Konversi pixel (96 DPI) ke EMU (1 px = 9525 EMU)
    const cx = Math.round((enhancedImg?.displayWidth || 380) * 9525);
    const cy = Math.round((enhancedImg?.displayHeight || 585) * 9525);

    // Hitung posisi tab-stop otomatis agar titik dua (:) dan isi data sejajar lurus vertikal
    const maxLabelLen = detailRows.reduce((max, r) => {
      const clean = String(r.label || '').replace(/\s*:?\s*$/, '').length;
      return Math.max(max, clean);
    }, 0);
    // 2160 twips = 3.81 cm (untuk Reservasi Lokasi), 2880 twips = 5.08 cm (untuk label panjang Kegiatan/Listrik)
    const tabPosTwips = maxLabelLen > 17 ? 2880 : 2160;

    const detailsXml = detailRows.map((row, idx) => {
      const spaceBefore = idx === 0 ? 60 : 0;
      const spaceAfter = idx === detailRows.length - 1 ? 40 : 12;
      const cleanLabel = String(row.label || '').replace(/\s*:?\s*$/, '');
      return `
        <w:p>
          <w:pPr>
            <w:tabs>
              <w:tab w:val="left" w:pos="${tabPosTwips}"/>
            </w:tabs>
            <w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="220" w:lineRule="auto"/>
            <w:jc w:val="left"/>
          </w:pPr>
          <w:r>
            <w:rPr>
              <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
              <w:b/>
              <w:color w:val="000000"/>
              <w:sz w:val="22"/>
              <w:szCs w:val="22"/>
            </w:rPr>
            <w:t xml:space="preserve">${escapeXmlStr(cleanLabel)}</w:t>
          </w:r>
          <w:r>
            <w:rPr>
              <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
              <w:color w:val="000000"/>
              <w:sz w:val="22"/>
              <w:szCs w:val="22"/>
            </w:rPr>
            <w:tab/>
            <w:t xml:space="preserve">: ${escapeXmlStr(row.value)}</w:t>
          </w:r>
        </w:p>`;
    }).join('');

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    <w:p>
      <w:pPr>
        <w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
          <w:color w:val="064E3B"/>
          <w:sz w:val="20"/>
          <w:szCs w:val="20"/>
        </w:rPr>
        <w:t>TAMAN MARGASATWA RAGUNAN</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:pBdr>
          <w:bottom w:val="single" w:sz="6" w:space="4" w:color="059669"/>
        </w:pBdr>
        <w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
          <w:b/>
          <w:color w:val="059669"/>
          <w:spacing w:val="20"/>
          <w:sz w:val="25"/>
          <w:szCs w:val="25"/>
        </w:rPr>
        <w:t>${escapeXmlStr(titleText)}</w:t>
      </w:r>
    </w:p>
    ${detailsXml}
    <w:p>
      <w:pPr>
        <w:spacing w:before="20" w:after="0" w:line="240" w:lineRule="auto"/>
        <w:jc w:val="center"/>
      </w:pPr>
      <w:r>
        <w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0">
            <wp:extent cx="${cx}" cy="${cy}"/>
            <wp:effectExtent l="0" t="0" r="0" b="0"/>
            <wp:docPr id="1" name="Bukti Transfer"/>
            <wp:cNvGraphicFramePr>
              <a:graphicFrameLocks noChangeAspect="1"/>
            </wp:cNvGraphicFramePr>
            <a:graphic>
              <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:pic>
                  <pic:nvPicPr>
                    <pic:cNvPr id="0" name="receipt.${imgExt}"/>
                    <pic:cNvPicPr>
                      <a:picLocks noChangeAspect="1" noChangeArrowheads="1"/>
                    </pic:cNvPicPr>
                  </pic:nvPicPr>
                  <pic:blipFill>
                    <a:blip r:embed="rId2"/>
                    <a:stretch>
                      <a:fillRect/>
                    </a:stretch>
                  </pic:blipFill>
                  <pic:spPr bwMode="auto">
                    <a:xfrm>
                      <a:off x="0" y="0"/>
                      <a:ext cx="${cx}" cy="${cy}"/>
                    </a:xfrm>
                    <a:prstGeom prst="rect">
                      <a:avLst/>
                    </a:prstGeom>
                  </pic:spPr>
                </pic:pic>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing>
      </w:r>
    </w:p>
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="850" w:right="900" w:bottom="120" w:left="900" w:header="0" w:footer="0" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="${imgExt}" ContentType="${imgMime}"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/receipt.${imgExt}"/>
</Relationships>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
</w:styles>`;

    const zip = new PizZip();
    zip.file('[Content_Types].xml', contentTypesXml);
    zip.file('_rels/.rels', rootRelsXml);
    zip.file('word/_rels/document.xml.rels', docRelsXml);
    zip.file('word/styles.xml', stylesXml);
    zip.file('word/document.xml', documentXml);
    zip.file(`word/media/receipt.${imgExt}`, base64Clean, { base64: true });

    return zip.generate({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      compression: 'DEFLATE',
    });
  };

  // --- HANDLER FITUR CETAK BUKTI TRANSFER (1 HALAMAN PENUH, HEADER RAPAT & TEKS JELAS) ---
  const handlePrintBukti = async () => {
    if (!selectedRecord || !selectedRecord.bukti_transfer) return;
    
    setIsGenerating(true);
    try {
      let base64data = selectedRecord.bukti_transfer;
      if (base64data && !base64data.startsWith('data:')) {
          const response = await fetch(base64data);
          const blob = await response.blob();
          const reader = new FileReader();
          base64data = await new Promise((resolve) => {
             reader.onloadend = () => resolve(reader.result);
             reader.readAsDataURL(blob);
          });
      }

      const enhancedImg = await prepareReceiptImageForDoc(base64data);

      const tglSewaStr = formatTanggalPendek(selectedRecord.tanggal_sewa);
      const tglTransferStr = formatTanggalPendek(selectedRecord.tanggal_transfer) || '-';
      const displayLokasi = formatLokasiWithLuas(selectedRecord);
      const isKegiatanDoc = selectedRecord.kategori_sewa === 'kegiatan';

      const biayaListrik = selectedRecord.listrik_tambahan ? 100000 : 0;
      let totalBayar = selectedRecord.total_biaya !== undefined ? selectedRecord.total_biaya : (getBiayaLokasi(selectedRecord.lokasi_sewa, selectedRecord.luas_lahan) + biayaListrik);
      
      let nominalText = formatRupiah(totalBayar);
      if (selectedRecord.listrik_tambahan) {
          const biayaTempat = totalBayar - biayaListrik;
          nominalText = `${formatRupiah(totalBayar)} (${formatRupiah(biayaTempat)} Tempat + ${formatRupiah(biayaListrik)} Listrik)`;
      }

      const titleText = isKegiatanDoc ? 'BUKTI PEMBAYARAN KEGIATAN' : 'BUKTI PEMBAYARAN RESERVASI LOKASI';
      const detailRows = isKegiatanDoc
        ? [
            { label: 'ID Transaksi:', value: selectedRecord.id_sewa || '-' },
            { label: 'Nama Penanggung Jawab :', value: selectedRecord.nama_penyewa || '-' },
            { label: 'Nama kegiatan:', value: selectedRecord.kegiatan || selectedRecord.lokasi_sewa || '-' },
            { label: 'Tanggal Kegiatan :', value: tglSewaStr || '-' },
            { label: 'Tanggal Transfer:', value: tglTransferStr || '-' },
            { label: 'Nominal Transfer:', value: nominalText || '-' },
          ]
        : [
            { label: 'ID Transaksi:', value: selectedRecord.id_sewa || '-' },
            { label: 'Nama Penyewa:', value: selectedRecord.nama_penyewa || '-' },
            { label: 'Lokasi Sewa:', value: displayLokasi || '-' },
            { label: 'Tanggal Sewa:', value: tglSewaStr || '-' },
            { label: 'Tanggal Transfer:', value: tglTransferStr || '-' },
            { label: 'Nominal Transfer:', value: nominalText || '-' },
          ];

      const docxBlob = buildBuktiTransferDocxBlob({ titleText, detailRows, enhancedImg });
      const finalFileName = isKegiatanDoc ? `Bukti_Transfer_Kegiatan_${selectedRecord.id_sewa}` : `Bukti_Transfer_Reservasi_${selectedRecord.id_sewa}`;
      
      const docUrl = await uploadToGoogleDrive(docxBlob, finalFileName, selectedRecord.docId, 'buktiTransferDocUrl');
      
      setSelectedRecord(prev => ({...prev, buktiTransferDocUrl: docUrl}));
      setSewaList(prev => prev.map(item => item.docId === selectedRecord.docId ? { ...item, buktiTransferDocUrl: docUrl } : item));
      
      window.open(docUrl, '_blank');
    } catch (err) {
      console.error(err);
      alert('Gagal membuat dokumen Bukti Transfer. Pastikan koneksi internet stabil.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrintBuktiListrik = async () => {
    if (!selectedRecord || !selectedRecord.bukti_transfer_listrik) return;
    
    setIsGenerating(true);
    try {
      let base64data = selectedRecord.bukti_transfer_listrik;
      if (base64data && !base64data.startsWith('data:')) {
          const response = await fetch(base64data);
          const blob = await response.blob();
          const reader = new FileReader();
          base64data = await new Promise((resolve) => {
             reader.onloadend = () => resolve(reader.result);
             reader.readAsDataURL(blob);
          });
      }

      const enhancedImg = await prepareReceiptImageForDoc(base64data);

      const tglSewaStr = formatTanggalPendek(selectedRecord.tanggal_sewa);
      const tglTransferStr = selectedRecord.tanggal_transfer_listrik ? formatTanggalPendek(selectedRecord.tanggal_transfer_listrik) : '-';
      const displayLokasi = formatLokasiWithLuas(selectedRecord);

      const titleText = 'BUKTI PEMBAYARAN LISTRIK TAMBAHAN';
      const detailRows = [
        { label: 'ID Transaksi:', value: selectedRecord.id_sewa || '-' },
        { label: 'Nama Penyewa:', value: selectedRecord.nama_penyewa || '-' },
        { label: 'Lokasi Sewa:', value: displayLokasi || '-' },
        { label: 'Tanggal Sewa:', value: tglSewaStr || '-' },
        { label: 'Tanggal Transfer Listrik:', value: tglTransferStr || '-' },
        { label: 'Nominal Transfer:', value: 'Rp 100.000' },
      ];

      const docxBlob = buildBuktiTransferDocxBlob({ titleText, detailRows, enhancedImg });
      const finalFileName = `Bukti_Transfer_Listrik_${selectedRecord.id_sewa}`;
      
      const docUrl = await uploadToGoogleDrive(docxBlob, finalFileName, selectedRecord.docId, 'buktiTransferListrikDocUrl');
      
      setSelectedRecord(prev => ({...prev, buktiTransferListrikDocUrl: docUrl}));
      setSewaList(prev => prev.map(item => item.docId === selectedRecord.docId ? { ...item, buktiTransferListrikDocUrl: docUrl } : item));
      
      window.open(docUrl, '_blank');
    } catch (err) {
      console.error(err);
      alert('Gagal membuat dokumen Bukti Transfer Listrik.');
    } finally {
      setIsGenerating(false);
    }
  };

  const compressImageForUpload = (file) => {
    return new Promise((resolve) => {
      let isDone = false;
      const done = (result) => {
        if (isDone) return;
        isDone = true;
        resolve(result);
      };

      // Hard safety timeout: max 3.5 seconds
      const timer = setTimeout(() => {
        console.warn("Compression timed out, falling back to direct FileReader");
        try {
          const reader = new FileReader();
          reader.onload = (e) => done(e.target.result);
          reader.onerror = () => done('');
          reader.readAsDataURL(file);
        } catch (e) {
          done('');
        }
      }, 3500);

      try {
        if (!file.type || !file.type.startsWith('image/')) {
          clearTimeout(timer);
          const reader = new FileReader();
          reader.onload = (e) => done(e.target.result);
          reader.onerror = () => done('');
          reader.readAsDataURL(file);
          return;
        }

        const objectUrl = URL.createObjectURL(file);
        const img = new window.Image();

        const processImage = () => {
          clearTimeout(timer);
          try {
            const canvas = document.createElement('canvas');
            const MAX_WIDTH = 1200;
            const MAX_HEIGHT = 1800;
            let width = img.naturalWidth || img.width;
            let height = img.naturalHeight || img.height;

            if (width > MAX_WIDTH || height > MAX_HEIGHT) {
              const ratio = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height);
              width = Math.round(width * ratio);
              height = Math.round(height * ratio);
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);

            URL.revokeObjectURL(objectUrl);
            let dataUrl = canvas.toDataURL('image/jpeg', 0.84);
            if (dataUrl.length > 750000) {
              dataUrl = canvas.toDataURL('image/jpeg', 0.74);
            }
            done(dataUrl);
          } catch (canvasErr) {
            URL.revokeObjectURL(objectUrl);
            console.warn("Canvas export failed, using reader:", canvasErr);
            const reader = new FileReader();
            reader.onload = (e) => done(e.target.result);
            reader.onerror = () => done('');
            reader.readAsDataURL(file);
          }
        };

        img.onload = processImage;
        img.onerror = () => {
          clearTimeout(timer);
          URL.revokeObjectURL(objectUrl);
          const reader = new FileReader();
          reader.onload = (e) => done(e.target.result);
          reader.onerror = () => done('');
          reader.readAsDataURL(file);
        };

        img.src = objectUrl;

        // If already complete synchronously
        if (img.complete && (img.naturalWidth || img.width)) {
          processImage();
        }
      } catch (err) {
        clearTimeout(timer);
        console.warn("ObjectURL failed:", err);
        const reader = new FileReader();
        reader.onload = (e) => done(e.target.result);
        reader.onerror = () => done('');
        reader.readAsDataURL(file);
      }
    });
  };

  const handleUploadListrikChange = async (e) => {
      const file = e.target.files && e.target.files[0];
      if(!file) return;
      if (!selectedRecord) {
          showToast('Data reservasi tidak ditemukan!', 'error');
          return;
      }
      const targetDocId = selectedRecord.docId || selectedRecord.id;
      if (!targetDocId) {
          showToast('ID Dokumen tidak valid!', 'error');
          return;
      }

      setIsUploadingListrik(true);
      try {
          const compressedDataUrl = await compressImageForUpload(file);
          if (!compressedDataUrl) {
              throw new Error("Gagal membaca file gambar. Silakan coba file lain.");
          }

          const tglListrik = selectedRecord.tanggal_transfer_listrik || getTodayString();
          const updates = { 
              bukti_transfer_listrik: compressedDataUrl,
              tanggal_transfer_listrik: tglListrik,
              akses_upload_listrik: false
          };
          
          const updatePromise = updateDoc(doc(db, 'sewaList', targetDocId), updates);
          const timeoutPromise = new Promise((_, reject) => 
              setTimeout(() => reject(new Error("Database Firebase tidak merespon setelah 12 detik. Periksa koneksi internet.")), 12000)
          );

          await Promise.race([updatePromise, timeoutPromise]);
          
          // SINKRONISASI KE TABEL PUBLIK (Non-blocking)
          try {
            await Promise.race([
              setDoc(doc(db, 'publicSewaList', targetDocId), {
                tanggal_sewa: selectedRecord.tanggal_sewa || '',
                lokasi_sewa: selectedRecord.lokasi_sewa || ''
              }, { merge: true }),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Sync timeout")), 4000))
            ]);
          } catch (syncErr) {
            console.warn("Public sewa sync notice:", syncErr);
          }

          setSelectedRecord(prev => ({ ...prev, ...updates }));
          setSewaList(prev => prev.map(item => (item.docId === targetDocId || item.id === targetDocId) ? { ...item, ...updates } : item));
          showToast('Struk listrik berhasil ditambahkan!');
      } catch (error) {
          console.error("Upload error:", error);
          alert(`Gagal menambah struk:\n${error.message || 'Terjadi kesalahan sistem'}`);
          showToast('Gagal menambah struk: ' + (error.message || 'Terjadi kesalahan'), 'error');
      } finally {
          setIsUploadingListrik(false);
          if (e.target) e.target.value = '';
      }
  };

  const handleAddPic = async (e) => {
      e.preventDefault();
      if(newPic.trim() !== '') {
          const isExist = picList.find(p => p.nama.toLowerCase() === newPic.trim().toLowerCase());
          if (!isExist) {
              try {
                  await addDoc(collection(db, 'masterPic'), { nama: newPic.trim() });
                  setNewPic('');
                  showToast('PIC baru berhasil ditambahkan.', 'success');
              } catch (error) {
                  showToast('Gagal menambahkan PIC!', 'error');
              }
          } else {
              showToast('Nama PIC sudah ada!', 'error');
          }
      }
  };

  const handleDeletePic = async (picObj) => {
      try {
          await deleteDoc(doc(db, 'masterPic', picObj.id));
          showToast('PIC berhasil dihapus.', 'success');
      } catch (error) {
          showToast('Gagal menghapus PIC!', 'error');
      }
  };

  const handleBlockLokasi = async (e) => {
      e.preventDefault();
      const currentDateTime = new Date().toLocaleString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      const lokasiTarget = blockData.lokasi === 'Semua Lokasi'
          ? masterLokasi.map(l => l.nama)
          : blockData.lokasi === 'Semua Pendopo'
          ? masterLokasi.filter(l => l.tipe === 'pendopo').map(l => l.nama)
          : blockData.lokasi === 'Semua Lapangan'
          ? masterLokasi.filter(l => l.tipe === 'lapangan').map(l => l.nama)
          : [blockData.lokasi];

      // Buat array semua tanggal dalam range
      const startDate = new Date(blockData.tanggal);
      const endDate = new Date(blockData.tanggalSampai || blockData.tanggal);
      if (endDate < startDate) {
          showToast('Tanggal akhir tidak boleh sebelum tanggal mulai!', 'error');
          return;
      }
      const dateList = [];
      const cursor = new Date(startDate);
      while (cursor <= endDate) {
          dateList.push(cursor.toISOString().split('T')[0]);
          cursor.setDate(cursor.getDate() + 1);
      }

      let totalBlocked = 0;
      let totalSkipped = 0;
      try {
          for (const tgl of dateList) {
              const existingBookings = sewaList.filter(s => s.tanggal_sewa === tgl);
              const newBlocks = lokasiTarget.map((lokName, i) => ({
                  id_sewa: `BLK-${Math.floor(1000 + Math.random() * 9000)}-${i}-${tgl}`,
                  tanggal_sewa: tgl, lokasi_sewa: lokName, nama_penyewa: 'DITUTUP (MAINTENANCE)', pic_rombongan: '-', no_hp_penyewa: '-', pic_kantor: '-',
                  keterangan: 'Diblokir dari sistem pengaturan admin', status_pembayaran: 'Ditutup', tanggal_booking: currentDateTime,
                  bukti_transfer: null, bukti_transfer_listrik: null, ocr_data: null, history_reschedule: [], listrik_tambahan: false, akses_upload_listrik: false, total_biaya: 0
              }));
              const filteredBlocks = newBlocks.filter(b => !existingBookings.find(ex => ex.lokasi_sewa === b.lokasi_sewa));
              totalSkipped += newBlocks.length - filteredBlocks.length;
              await Promise.all(filteredBlocks.map(async (block) => {
                  const docRef = await addDoc(collection(db, 'sewaList'), block);
                  await setDoc(doc(db, 'publicSewaList', docRef.id), {
                      tanggal_sewa: block.tanggal_sewa,
                      lokasi_sewa: block.lokasi_sewa
                  });
                  totalBlocked++;
              }));
          }
          const rangeLabel = dateList.length > 1
              ? `${formatTanggalPendek(blockData.tanggal)} s/d ${formatTanggalPendek(blockData.tanggalSampai)}`
              : formatTanggalPendek(blockData.tanggal);
          const skippedMsg = totalSkipped > 0 ? ` (${totalSkipped} dilewati karena sudah ada booking)` : '';
          showToast(`Berhasil menutup ${totalBlocked} slot lokasi pada ${rangeLabel}.${skippedMsg}`);
          setBlockData({ tanggal: '', tanggalSampai: '', lokasi: 'Semua Lokasi' });
      } catch (error) {
          showToast('Gagal memblokir lokasi!', 'error');
      }
  };

  // Daftar record 'Ditutup' yang difilter berdasarkan tanggal dan/atau lokasi
  const unblockCandidates = useMemo(() => {
      return sewaList.filter(s => {
          if (s.status_pembayaran !== 'Ditutup') return false;
          if (unblockFilter.tanggal && s.tanggal_sewa !== unblockFilter.tanggal) return false;
          if (unblockFilter.lokasi !== 'Semua Lokasi' && s.lokasi_sewa !== unblockFilter.lokasi) return false;
          return true;
      }).sort((a, b) => a.tanggal_sewa.localeCompare(b.tanggal_sewa) || a.lokasi_sewa.localeCompare(b.lokasi_sewa));
  }, [sewaList, unblockFilter]);

  const handleUnblockLokasi = async () => {
      if (unblockSelectedIds.length === 0) {
          showToast('Pilih minimal satu lokasi untuk dibuka kembali!', 'error');
          return;
      }
      try {
          await Promise.all(unblockSelectedIds.map(async (id) => {
              await deleteDoc(doc(db, 'sewaList', id));
              await deleteDoc(doc(db, 'publicSewaList', id)).catch(() => {});
          }));
          showToast(`${unblockSelectedIds.length} lokasi berhasil dibuka kembali.`, 'success');
          setUnblockSelectedIds([]);
      } catch (error) {
          showToast('Gagal membuka kembali lokasi!', 'error');
      }
  };

  const extractPaymentInfo = async (base64Data, mimeType) => {
    setIsScanning(true); setScanError('');
    const apiKey = ""; 
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
    const b64Str = base64Data.split(',')[1];
    const prompt = `Ekstrak data dari struk pembayaran ini. Kembalikan HANYA format JSON murni dengan kunci: { "tanggal": "YYYY-MM-DD", "jam": "HH:MM", "nominal": angka_tanpa_titik }. Contoh: {"tanggal":"2023-10-25","jam":"14:30","nominal":150000}. Jika tidak ditemukan, tebak sewajarnya.`;

    try {
        const response = await fetch(url, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ 
                contents: [{ role: "user", parts: [ { text: prompt }, { inlineData: { mimeType, data: b64Str } } ] }],
                generationConfig: { responseMimeType: "application/json" }
            }) 
        });
        const result = await response.json();
        const text = result.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        setIsScanning(false);
        return JSON.parse(text);
    } catch (err) {
        setIsScanning(false);
        setScanError('Gagal memindai struk. AI tidak dapat mendeteksi, silakan atur tanggal manual.');
        return null;
    }
  };

  const handlePrintKwitansi = (record) => {
    let printDateObj = new Date();
    if (adminUser) {
        const d = new Date();
        const todayStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        const input = window.prompt("Tanggal Kwitansi (Otomatis Hari Ini).\nJika butuh tanggal mundur, masukkan dengan format YYYY-MM-DD:", todayStr);
        if (input === null) return;
        if (input.trim()) {
            const parsed = new Date(input);
            if (!isNaN(parsed.getTime())) {
                printDateObj = parsed;
            } else {
                alert("Format salah. Menggunakan tanggal hari ini.");
            }
        }
    }

    openKwitansiPrintWindow({
      type: 'sewa',
      namaPenyewa: `${record.nama_penyewa || ''}${record.instansi_penyewa ? ' / ' + record.instansi_penyewa : ''}`,
      nominal: record.total_biaya || 0,
      kegiatan: record.kegiatan || 'Sewa Fasilitas',
      lokasi: record.lokasi_sewa || '-',
      tanggalPelaksanaan: record.tanggal_sewa,
      transferChannel: 'Bank DKI',
      noRef: record.id_sewa || '',
      printDate: printDateObj
    });
  };

  const handlePortalSearch = (e) => {
      e.preventDefault();
      const found = sewaList.find(s => s.id_sewa.toLowerCase() === portalSearchId.toLowerCase());
      if(found) {
          setPortalBooking(found);
          setUploadFile(null); 
          setUploadListrikFile(null); 
          setOcrResult(null);
          setScanError('');
          setTanggalUploadPortal(getTodayString()); 
      } else {
          showToast('Kode Reservasi tidak ditemukan!', 'error');
          setPortalBooking(null);
      }
  };

  const handleFileChange = (e) => {
      const file = e.target.files[0];
      if(!file) return;
      const reader = new FileReader();
      reader.onloadend = async () => {
          setUploadFile(reader.result);
          
          const extracted = await extractPaymentInfo(reader.result, file.type);
          if (extracted && extracted.tanggal) {
              setOcrResult(extracted);
              const today = getTodayString();
              
              if (/^\d{4}-\d{2}-\d{2}$/.test(extracted.tanggal)) {
                  if (extracted.tanggal > today) {
                      setTanggalUploadPortal(today);
                      showToast("Tanggal di struk melewati hari ini. Otomatis disesuaikan ke hari ini.", 'error');
                  } else {
                      setTanggalUploadPortal(extracted.tanggal);
                      showToast("Tanggal dari struk berhasil dideteksi otomatis!");
                  }
              } else {
                  setTanggalUploadPortal(today);
              }
          } else {
              setOcrResult({ tanggal: getTodayString(), jam: '00:00', nominal: 0 });
          }
      };
      reader.readAsDataURL(file);
  };

  const handleKirimBukti = async () => {
      if (isSubmittingPortal) return;
      if (portalBooking.bukti_transfer || portalBooking.status_pembayaran === 'Sudah Transfer' || portalBooking.status_pembayaran === 'Lunas' || portalBooking.status_pembayaran === 'Menunggu Verifikasi') {
          showToast('Bukti transfer lokasi sudah pernah diunggah atau sudah lunas!', 'error');
          return;
      }
      setIsSubmittingPortal(true);
      const updatedBooking = { ...portalBooking, status_pembayaran: 'Menunggu Verifikasi', bukti_transfer: uploadFile, ocr_data: ocrResult, tanggal_transfer: tanggalUploadPortal };
      try {
          const docRef = doc(db, 'sewaList', portalBooking.docId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
              const currentData = docSnap.data();
              if (currentData.bukti_transfer || currentData.status_pembayaran === 'Sudah Transfer' || currentData.status_pembayaran === 'Lunas' || currentData.status_pembayaran === 'Menunggu Verifikasi') {
                  showToast('Maaf, bukti transfer sudah diunggah di perangkat/sesi lain!', 'error');
                  setPortalBooking({ ...portalBooking, bukti_transfer: currentData.bukti_transfer, status_pembayaran: currentData.status_pembayaran });
                  return;
              }
          }

          const { docId, ...dataToUpdate } = updatedBooking;
          await updateDoc(docRef, dataToUpdate);
          
          await setDoc(doc(db, 'publicSewaList', portalBooking.docId), {
            tanggal_sewa: dataToUpdate.tanggal_sewa,
            lokasi_sewa: portalBooking.lokasi_sewa
          }, { merge: true });

          setPortalBooking(updatedBooking); 
          setUploadFile(null);
          setOcrResult(null);
          showToast('Bukti pembayaran LOKASI berhasil dikirim!');
      } catch (error) {
          showToast('Gagal mengirim bukti lokasi!', 'error');
      } finally {
          setIsSubmittingPortal(false);
      }
  };

  const handleFileListrikChangePortal = (e) => {
      const file = e.target.files[0];
      if(!file) return;
      const reader = new FileReader();
      reader.onloadend = () => {
          setUploadListrikFile(reader.result);
      };
      reader.readAsDataURL(file);
  };

  const handleKirimBuktiListrik = async () => {
      if (isSubmittingPortal) return;
      if (portalBooking.bukti_transfer_listrik) {
          showToast('Bukti transfer listrik sudah pernah diunggah!', 'error');
          return;
      }
      setIsSubmittingPortal(true);
      const updatedBooking = { ...portalBooking, bukti_transfer_listrik: uploadListrikFile, tanggal_transfer_listrik: tanggalUploadPortal, akses_upload_listrik: false };
      try {
          const docRef = doc(db, 'sewaList', portalBooking.docId);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
              const currentData = docSnap.data();
              if (currentData.bukti_transfer_listrik) {
                  showToast('Maaf, bukti transfer listrik sudah diunggah di perangkat/sesi lain!', 'error');
                  setPortalBooking({ ...portalBooking, bukti_transfer_listrik: currentData.bukti_transfer_listrik });
                  return;
              }
          }

          const { docId, ...dataToUpdate } = updatedBooking;
          await updateDoc(docRef, dataToUpdate);
          
          await setDoc(doc(db, 'publicSewaList', portalBooking.docId), {
            tanggal_sewa: dataToUpdate.tanggal_sewa,
            lokasi_sewa: portalBooking.lokasi_sewa
          }, { merge: true });

          setPortalBooking(updatedBooking); 
          setUploadListrikFile(null);
          showToast('Bukti pembayaran LISTRIK berhasil dikirim!');
      } catch (error) {
          showToast('Gagal mengirim bukti listrik!', 'error');
      } finally {
          setIsSubmittingPortal(false);
      }
  };

  const handleUpdateRecordInline = async (record, updates, successMsg) => {
      const targetDocId = record?.docId || record?.id;
      if (!targetDocId) {
          showToast('ID data tidak ditemukan!', 'error');
          return;
      }
      try {
          await updateDoc(doc(db, 'sewaList', targetDocId), updates);
          
          if (updates.tanggal_sewa || updates.lokasi_sewa) {
            try {
              await setDoc(doc(db, 'publicSewaList', targetDocId), {
                tanggal_sewa: updates.tanggal_sewa || record.tanggal_sewa || '',
                lokasi_sewa: updates.lokasi_sewa || record.lokasi_sewa || ''
              }, { merge: true });
            } catch (syncErr) {
              console.warn("Public sewa sync notice:", syncErr);
            }
          }

          setSelectedRecord(prev => ({ ...prev, ...updates }));
          setEditFormData(prev => ({ ...prev, ...updates }));
          setSewaList(prev => prev.map(item => (item.docId === targetDocId || item.id === targetDocId) ? { ...item, ...updates } : item));
          if (successMsg) showToast(successMsg, 'success');
      } catch (error) {
          console.error("Inline update error:", error);
          showToast('Gagal update data: ' + (error.message || 'Terjadi kesalahan'), 'error');
      }
  };

  const handleDeleteRecordInline = async (record, successMsg) => {
      const targetDocId = record?.docId || record?.id;
      if (!targetDocId) {
          showToast('ID data tidak ditemukan!', 'error');
          return;
      }
      try {
          await deleteDoc(doc(db, 'sewaList', targetDocId));
          try {
            await deleteDoc(doc(db, 'publicSewaList', targetDocId));
          } catch (delErr) {
            console.warn("Public sewa delete notice:", delErr);
          }
          
          setSelectedRecord(null);
          setSewaList(prev => prev.filter(item => item.docId !== targetDocId && item.id !== targetDocId));
          if (successMsg) showToast(successMsg, 'success');
      } catch (error) {
          console.error("Delete error:", error);
          showToast('Gagal menghapus data: ' + (error.message || 'Terjadi kesalahan'), 'error');
      }
  };

  const renderDetailModal = () => {
    if (!selectedRecord) return null;

    const isKegiatanRecord = selectedRecord.kategori_sewa === 'kegiatan';
    const locInfo = masterLokasi.find(l => l.nama === selectedRecord.lokasi_sewa);
    const isLapangan = locInfo?.tipe === 'lapangan' || (selectedRecord.lokasi_sewa && selectedRecord.lokasi_sewa.includes('LAP'));
    const viewBiayaLokasi = isKegiatanRecord ? Number(selectedRecord.total_biaya || 0) : getBiayaLokasi(selectedRecord.lokasi_sewa, selectedRecord.luas_lahan);
    const viewBiayaListrik = selectedRecord.listrik_tambahan ? 100000 : 0;
    const viewTotalBiaya = selectedRecord.total_biaya !== undefined ? selectedRecord.total_biaya : (viewBiayaLokasi + viewBiayaListrik);

    if (selectedRecord.status_pembayaran === 'Ditutup') {
        return (
          <div className="fixed inset-0 bg-[#022c22]/60 backdrop-blur-sm z-[50] flex justify-end transition-all" onClick={() => setSelectedRecord(null)}>
            <div className="w-full max-w-md bg-slate-50 h-full shadow-[-10px_0_50px_rgba(2,44,34,0.15)] flex flex-col animate-slide-in-right p-6" onClick={e => e.stopPropagation()}>
                <div className="flex justify-end mb-6">
                    <button type="button" onClick={() => setSelectedRecord(null)} className="p-2.5 bg-slate-200/60 hover:bg-slate-200 text-slate-600 rounded-full transition-all duration-200">
                        <X size={20}/>
                    </button>
                </div>
                <div className="bg-white rounded-3xl p-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 flex-1 flex flex-col justify-center">
                    <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-6">
                        <Lock size={32} />
                    </div>
                    <h3 className="text-2xl font-black text-slate-800 mb-2 tracking-tight">Lokasi Ditutup</h3>
                    <p className="text-sm font-bold text-emerald-800 mb-1">{selectedRecord.lokasi_sewa}</p>
                    <p className="text-xs font-semibold text-slate-400 mb-8">{formatTanggalIndo(selectedRecord.tanggal_sewa)}</p>
                    <div className="bg-slate-50 p-4 rounded-2xl text-xs font-semibold text-slate-600 border border-slate-100/85 mb-8">Keterangan: {selectedRecord.keterangan || '-'}</div>
                    <button type="button" onClick={() => handleDeleteRecordInline(selectedRecord, 'Lokasi berhasil dibuka kembali!')} className="w-full bg-emerald-600 text-white font-bold py-4 rounded-2xl shadow-[0_8px_20px_-4px_rgba(16,185,129,0.3)] hover:bg-emerald-700 hover:-translate-y-0.5 transition-all duration-200">
                        Buka Kembali Fasilitas Ini
                    </button>
                </div>
            </div>
          </div>
        );
    }

    return (
      <div className="fixed inset-0 bg-[#022c22]/60 backdrop-blur-sm z-[50] flex justify-end transition-all" onClick={() => setSelectedRecord(null)}>
        <div className="w-full max-w-md bg-slate-50 h-full shadow-[-10px_0_50px_rgba(2,44,34,0.15)] flex flex-col animate-slide-in-right border-l border-emerald-100/10" onClick={e => e.stopPropagation()}>
          <div className="px-6 py-5 border-b border-emerald-800/10 flex items-center justify-between bg-gradient-to-r from-[#022c22] via-[#043e30] to-[#01140f] text-white shadow-md">
            <div>
              <h3 className="font-black text-lg tracking-tight bg-gradient-to-r from-white to-emerald-100 bg-clip-text text-transparent">
                  {detailMode === 'view' ? 'Detail Sewa' : detailMode === 'edit' ? 'Edit Data Pengunjung' : 'Reschedule Jadwal'}
              </h3>
              <p className="text-[10px] text-emerald-400/80 font-bold uppercase tracking-wider mt-0.5">Manajemen Fasilitas TMR</p>
            </div>
            <button type="button" onClick={() => setSelectedRecord(null)} className="p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-all duration-200"><X size={18} /></button>
          </div>
          
          <div className="p-6 flex-1 overflow-y-auto pb-28 relative z-10 space-y-5 visible-scrollbar pr-3">
             <div className="bg-white p-5 rounded-3xl shadow-[0_4px_20px_rgba(4,120,87,0.03)] border border-slate-100 relative overflow-hidden">
               <div className="absolute top-0 right-0 w-20 h-20 bg-amber-100/40 rounded-bl-full -z-10 opacity-70"></div>
               <p className="text-[10px] uppercase font-extrabold tracking-widest text-amber-600 mb-1">ID Transaksi</p>
               <p className="font-black text-emerald-950 text-2xl tracking-tight">{selectedRecord.id_sewa}</p>
             </div>

             {detailMode === 'view' && (
                  <>
                      {selectedRecord.status_pembayaran === 'Belum Transfer' && (
                          isBatasPembayaranExpired(selectedRecord.batas_pembayaran) ? (
                              <div className="bg-rose-50 border border-rose-200 rounded-3xl p-4 mb-4 text-center">
                                  <p className="text-[10px] font-black text-rose-800 uppercase tracking-widest mb-3">Pesanan Kedaluwarsa</p>
                                  <div className="flex gap-2">
                                      <button type="button" onClick={() => handlePerpanjangWaktu(selectedRecord)} className="flex-1 bg-white hover:bg-rose-100 text-rose-700 font-bold py-2.5 rounded-xl border border-rose-200 transition-all duration-200 shadow-sm text-[10px]">
                                          Perpanjang 3 Hari
                                      </button>
                                      <button type="button" onClick={() => handleKirimWABatal(selectedRecord)} className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 rounded-xl transition-all duration-200 shadow-sm text-[10px]">
                                          Batalkan & Kirim WA
                                      </button>
                                  </div>
                              </div>
                          ) : (
                              <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 rounded-3xl p-4 mb-4 shadow-sm">
                                  <div className="flex items-center justify-between mb-2.5">
                                      <div className="flex items-center gap-2.5">
                                          <div className="w-8 h-8 rounded-2xl bg-amber-500/15 flex items-center justify-center text-amber-700 shrink-0">
                                              <Bell size={15} className="animate-bounce" />
                                          </div>
                                          <div>
                                              <p className="text-[10px] font-black text-amber-950 uppercase tracking-wider">Menunggu Pembayaran / Bukti</p>
                                              <p className="text-[11px] font-bold text-amber-800">
                                                  {selectedRecord.batas_pembayaran ? `Batas: ${formatTanggalIndo(selectedRecord.batas_pembayaran)}` : 'Belum diunggah'}
                                              </p>
                                          </div>
                                      </div>
                                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 border border-amber-300">
                                          PENGINGAT H-1
                                      </span>
                                  </div>
                                  <button 
                                      type="button" 
                                      onClick={() => handleKirimWAReminder(selectedRecord)}
                                      className="w-full bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 text-white font-black py-2.5 px-4 rounded-2xl shadow-sm transition-all flex items-center justify-center gap-2 text-xs active:scale-95 cursor-pointer"
                                      title="Kirim pesan WhatsApp pengingat H-1 batas pembayaran"
                                  >
                                      <Send size={13} />
                                      <span>Kirim Reminder WA (H-1)</span>
                                  </button>
                              </div>
                          )
                      )}
                      <div className="grid grid-cols-5 gap-2">
                         <button type="button" onClick={handleKirimWA} className="flex flex-col items-center justify-center bg-emerald-500/10 hover:bg-emerald-500 hover:text-white text-emerald-800 p-3 rounded-2xl text-[10px] font-bold border border-emerald-500/20 transition-all duration-200 shadow-sm text-center leading-tight hover:-translate-y-0.5">
                             <Send size={16} className="mb-1.5" /> Kirim WA
                         </button>
                         <button type="button" onClick={() => setDetailMode('edit')} className="flex flex-col items-center justify-center bg-amber-500/10 hover:bg-amber-500 hover:text-white text-amber-800 p-3 rounded-2xl text-[10px] font-bold border border-amber-500/20 transition-all duration-200 shadow-sm text-center leading-tight hover:-translate-y-0.5">
                             <Edit size={16} className="mb-1.5" /> Edit Data
                         </button>
                         <button type="button" onClick={() => setDetailMode('reschedule')} className="flex flex-col items-center justify-center bg-blue-500/10 hover:bg-blue-500 hover:text-white text-blue-800 p-3 rounded-2xl text-[10px] font-bold border border-blue-500/20 transition-all duration-200 shadow-sm text-center leading-tight hover:-translate-y-0.5">
                             <CalendarDays size={16} className="mb-1.5" /> Pindah
                         </button>
                         <button type="button" onClick={handlePrintPenanda} className="flex flex-col items-center justify-center bg-teal-500/10 hover:bg-teal-500 hover:text-white text-teal-800 p-3 rounded-2xl text-[10px] font-bold border border-teal-500/20 transition-all duration-200 shadow-sm text-center leading-tight hover:-translate-y-0.5">
                             <Printer size={16} className="mb-1.5" /> Tag Tanda
                         </button>
                         <button type="button" onClick={() => setDetailMode('delete')} className="flex flex-col items-center justify-center bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-800 p-3 rounded-2xl text-[10px] font-bold border border-rose-500/20 transition-all duration-200 shadow-sm text-center leading-tight hover:-translate-y-0.5">
                             <Trash2 size={16} className="mb-1.5" /> Hapus
                         </button>
                      </div>

                      <div className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(4,120,87,0.03)] border border-slate-100 space-y-4">
                        <div className="bg-slate-50 border border-slate-100 rounded-2xl p-3">
                            <p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-2">{isKegiatanRecord ? 'Jenis Kegiatan' : 'Fasilitas & Lokasi Disewa'}</p>
                            <div className="space-y-2">
                                {selectedRecord.detail_lokasi && selectedRecord.detail_lokasi.length > 0 ? (
                                    selectedRecord.detail_lokasi.map((loc, i) => (
                                        <div key={i} className="flex justify-between items-center text-xs font-bold">
                                            <span className="text-emerald-950">{loc.nama} {loc.luas ? `(${loc.luas} m²)` : ''}</span>
                                            <span className="text-slate-500">{formatRupiah(loc.biaya)}</span>
                                        </div>
                                    ))
                                ) : (
                                    <div className="flex justify-between items-center text-xs font-bold">
                                        <span className={`font-bold ${isLapangan ? 'text-emerald-600' : 'text-slate-900'}`}>{selectedRecord.kegiatan || selectedRecord.lokasi_sewa} {selectedRecord.luas_lahan ? `(${selectedRecord.luas_lahan} m²)` : ''}</span>
                                        <span className="text-slate-500">{formatRupiah(viewBiayaLokasi)}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">{isKegiatanRecord ? 'Tanggal Kegiatan' : 'Tanggal Sewa'}</p><p className="font-bold text-emerald-950 text-sm">{formatTanggalPendek(selectedRecord.tanggal_sewa)}</p></div>
                            <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">Waktu Pesanan Dibuat</p><p className="font-bold text-emerald-950 text-sm" title={selectedRecord.tanggal_booking || ''}>{formatBookingDateDetail(selectedRecord.tanggal_booking)}</p></div>
                        </div>
                        {selectedRecord.is_gazebo_package && (
                            <>
                                <hr className="border-slate-100" />
                                <div><p className="text-[10px] text-amber-500 font-extrabold uppercase tracking-wider mb-1">Paket Khusus</p><p className="font-bold text-emerald-950 text-xs">Termasuk Lahan Depan Gazebo</p></div>
                            </>
                        )}
                        <hr className="border-slate-100" />
                        <div className="grid grid-cols-2 gap-4">
                            <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">Nama Rombongan</p><p className="font-bold text-emerald-950 text-sm">{selectedRecord.nama_penyewa || '-'}</p></div>
                            <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">PIC Rombongan</p><p className="font-bold text-emerald-950 text-sm">{selectedRecord.pic_rombongan || '-'}</p></div>
                        </div>
                        <hr className="border-slate-100" />
                        <div className="grid grid-cols-2 gap-4">
                            <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">No. HP / WA</p><p className="font-bold text-emerald-950 text-sm">{selectedRecord.no_hp_penyewa || '-'}</p></div>
                            <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">PIC Kantor</p><p className="font-bold text-emerald-950 text-sm">{selectedRecord.pic_kantor || '-'}</p></div>
                        </div>
                        <hr className="border-slate-100" />
                        <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">Keterangan Tambahan</p><p className="font-medium text-slate-600 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">{selectedRecord.keterangan || '-'}</p></div>
                        <hr className="border-slate-100" />
                        <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">Catatan Tambahan Sewa (Tenda, Kursi, dll)</p><p className="font-medium text-slate-600 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">{selectedRecord.catatan || '-'}</p></div>
                        <hr className="border-slate-100" />
                        
                        <div className="grid grid-cols-2 gap-4 pt-1">
                            <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">Total Biaya Lokasi</p><p className="font-bold text-emerald-950 text-xs">{formatRupiah(selectedRecord.detail_lokasi && selectedRecord.detail_lokasi.length > 0 ? selectedRecord.detail_lokasi.reduce((a,b)=>a+b.biaya,0) : viewBiayaLokasi)}</p></div>
                            <div><p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-1">Status Listrik</p><p className="font-bold text-emerald-950 text-xs flex items-center">{selectedRecord.listrik_tambahan ? <><Zap size={12} className="text-amber-500 mr-1"/> Aktif (+Rp 100rb)</> : <><X size={14} strokeWidth={3} className="text-rose-500 mr-1"/> Tidak Ada</>}</p></div>
                        </div>
                        <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/30 border border-emerald-100 rounded-2xl p-4 mt-2 flex justify-between items-center">
                            <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">Total Biaya</span>
                            <span className="font-black text-emerald-700 text-lg">{formatRupiah(viewTotalBiaya)}</span>
                        </div>
                      </div>

                      <div className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(4,120,87,0.03)] border border-slate-100 flex items-center justify-between hover:border-amber-200 transition-colors duration-250">
                         <div>
                             <p className="text-xs font-bold text-emerald-950 flex items-center"><Zap size={14} className="text-amber-500 mr-1.5"/> Set Listrik Tambahan</p>
                             <p className="text-[10px] text-slate-400 font-medium mt-0.5 tracking-wide">Buka izin portal upload listrik</p>
                         </div>
                         <label className="relative inline-flex items-center cursor-pointer">
                             <input 
                                 type="checkbox" 
                                 className="sr-only peer" 
                                 checked={selectedRecord.listrik_tambahan || false}
                                 onChange={(e) => {
                                     const isChecked = e.target.checked;
                                     const currentTotal = Number(selectedRecord.total_biaya) || 0;
                                     let baseBiayaLokasi = 0;
                                     if (Array.isArray(selectedRecord.detail_lokasi) && selectedRecord.detail_lokasi.length > 0) {
                                         baseBiayaLokasi = selectedRecord.detail_lokasi.reduce((acc, loc) => acc + (Number(loc.biaya) || 0), 0);
                                     } else if (currentTotal > 0) {
                                         baseBiayaLokasi = selectedRecord.listrik_tambahan ? Math.max(0, currentTotal - 100000) : currentTotal;
                                     } else {
                                         baseBiayaLokasi = getBiayaLokasi(selectedRecord.lokasi_sewa, selectedRecord.luas_lahan);
                                     }
                                     const updatedTotalBiaya = baseBiayaLokasi + (isChecked ? 100000 : 0);
                                     handleUpdateRecordInline(
                                         selectedRecord, 
                                         { 
                                             listrik_tambahan: isChecked, 
                                             akses_upload_listrik: isChecked ? (!selectedRecord.bukti_transfer_listrik ? true : (selectedRecord.akses_upload_listrik || false)) : false, 
                                             total_biaya: updatedTotalBiaya 
                                         }, 
                                         'Status listrik diperbarui.'
                                     );
                                 }} 
                             />
                             <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
                         </label>
                      </div>

                      {selectedRecord.listrik_tambahan && (selectedRecord.status_pembayaran === 'Lunas' || selectedRecord.status_pembayaran === 'Sudah Transfer' || selectedRecord.status_pembayaran === 'Sudah Lunas') && (
                          <div className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(4,120,87,0.03)] border border-amber-200 relative overflow-hidden">
                              <div className="absolute top-0 right-0 w-24 h-24 bg-amber-50/50 rounded-bl-full -z-10"></div>
                              <div className="flex items-center justify-between mb-4 border-b border-amber-100 pb-3">
                                  <div>
                                     <p className="text-[10px] text-amber-700 font-extrabold uppercase tracking-wider">Akses Portal Listrik</p>
                                     <p className="text-[9px] text-amber-600/70 mt-0.5 font-bold">{selectedRecord.akses_upload_listrik ? 'Terbuka untuk pengunjung.' : 'Ditutup.'}</p>
                                  </div>
                                  <label className={`flex items-center cursor-pointer px-3 py-1.5 rounded-xl border transition-all duration-200 ${selectedRecord.akses_upload_listrik ? 'bg-amber-100 border-amber-300 shadow-sm' : 'bg-slate-50 border-slate-200'}`}>
                                      <span className={`text-[10px] font-bold mr-2 ${selectedRecord.akses_upload_listrik ? 'text-amber-800' : 'text-slate-500'}`}>{selectedRecord.akses_upload_listrik ? 'Aktif' : 'Non-Aktif'}</span>
                                      <input type="checkbox" checked={selectedRecord.akses_upload_listrik || false} onChange={(e) => handleUpdateRecordInline(selectedRecord, { akses_upload_listrik: e.target.checked })} className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer" />
                                  </label>
                              </div>

                              {selectedRecord.bukti_transfer_listrik ? (
                                  <div>
                                      <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-amber-100 text-amber-700 flex w-max items-center mb-2"><CheckCircle2 size={12} className="mr-1"/> Struk Listrik Tersedia</span>
                                      {isEditingTanggalTransferListrik ? (
                                          <div className="bg-amber-50/80 border border-amber-300 rounded-2xl p-3 mb-2.5 space-y-2">
                                              <label className="block text-[9.5px] text-amber-900 font-extrabold uppercase tracking-wider">Edit Tanggal Transfer Listrik</label>
                                              <input
                                                  type="date"
                                                  value={tempTanggalTransferListrik}
                                                  onChange={(e) => setTempTanggalTransferListrik(e.target.value)}
                                                  onClick={(e) => { try { if (typeof e.target.showPicker === 'function') e.target.showPicker(); } catch (err) {} }}
                                                  className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-extrabold text-emerald-950 focus:ring-2 focus:ring-amber-400 focus:border-amber-500 outline-none cursor-pointer"
                                              />
                                              <div className="flex gap-2">
                                                  <button type="button" onClick={() => setIsEditingTanggalTransferListrik(false)} className="flex-1 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl text-[10px] font-bold transition-all cursor-pointer">Batal</button>
                                                  <button type="button" onClick={async () => {
                                                      if (!tempTanggalTransferListrik) {
                                                          showToast('Pilih tanggal transfer listrik yang valid!', 'error');
                                                          return;
                                                      }
                                                      await handleUpdateRecordInline(selectedRecord, { tanggal_transfer_listrik: tempTanggalTransferListrik }, 'Tanggal transfer listrik berhasil diperbarui!');
                                                      setIsEditingTanggalTransferListrik(false);
                                                  }} className="flex-1 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[10px] font-extrabold shadow-xs flex items-center justify-center gap-1 transition-all cursor-pointer"><Save size={11}/> Simpan</button>
                                              </div>
                                          </div>
                                      ) : (
                                          <div className="flex items-center justify-between gap-2 bg-amber-50/50 border border-amber-200/70 rounded-xl px-3 py-2 mb-2.5">
                                              <div>
                                                  <p className="text-[9px] text-amber-700/80 font-extrabold uppercase tracking-wider">Tanggal Transfer Listrik</p>
                                                  <p className="text-[11px] text-amber-950 font-extrabold mt-0.5">{selectedRecord.tanggal_transfer_listrik ? formatTanggalIndo(selectedRecord.tanggal_transfer_listrik) : 'Belum diatur'}</p>
                                              </div>
                                              <button type="button" onClick={() => {
                                                  setTempTanggalTransferListrik(normalizeDateString(selectedRecord.tanggal_transfer_listrik || selectedRecord.tanggal_transfer) || getTodayString());
                                                  setIsEditingTanggalTransferListrik(true);
                                              }} className="px-2.5 py-1.5 bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[10px] font-extrabold flex items-center gap-1 transition-all shrink-0 cursor-pointer shadow-2xs" title="Ubah Tanggal Transfer Listrik">
                                                  <Pencil size={10} className="text-amber-600"/> Ubah Tanggal
                                              </button>
                                          </div>
                                      )}
                                      <img src={selectedRecord.bukti_transfer_listrik} alt="Struk Listrik" className="w-full rounded-2xl border border-slate-200 mt-1 mb-3 object-contain max-h-[500px] bg-slate-50 cursor-pointer hover:opacity-90 transition-opacity" onClick={() => setFullScreenImage(selectedRecord.bukti_transfer_listrik)} />
                                      <div className="flex gap-2 mt-2 overflow-x-auto pb-1">
                                          {selectedRecord.buktiTransferListrikDocUrl ? (
                                              <>
                                                  <button type="button" onClick={() => window.open(selectedRecord.buktiTransferListrikDocUrl, '_blank')} className="flex-1 min-w-[90px] bg-blue-50 text-blue-700 font-bold py-2.5 rounded-xl hover:bg-blue-100 transition-all duration-200 shadow-sm flex flex-col justify-center items-center text-[10px] border border-blue-200 text-center leading-tight h-14">
                                                      <FileText size={16} className="mb-1 text-blue-500"/> Buka Doc Listrik
                                                  </button>
                                                  <button type="button" disabled={isGenerating} onClick={handlePrintBuktiListrik} className="flex-1 min-w-[90px] bg-slate-50 text-slate-500 font-bold py-2.5 rounded-xl hover:bg-slate-100 transition-all duration-200 shadow-sm flex flex-col justify-center items-center text-[10px] border border-slate-200 text-center leading-tight h-14 disabled:opacity-50">
                                                      <Printer size={16} className="mb-1"/> {isGenerating ? '...' : 'Buat Ulang'}
                                                  </button>
                                              </>
                                          ) : (
                                              <button type="button" disabled={isGenerating} onClick={handlePrintBuktiListrik} className="flex-1 min-w-[90px] bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl hover:bg-slate-200 transition-all duration-200 shadow-sm flex flex-col justify-center items-center text-[10px] border border-slate-200 text-center leading-tight h-14 disabled:opacity-50">
                                                  <Printer size={16} className="mb-1 text-slate-500"/> {isGenerating ? '...' : 'Cetak Struk Listrik'}
                                              </button>
                                          )}
                                          <label className={`flex-1 min-w-[90px] ${isUploadingListrik ? 'bg-amber-100 text-amber-500 cursor-not-allowed' : 'bg-amber-50 hover:bg-amber-100 text-amber-700 cursor-pointer'} font-bold py-2.5 rounded-xl transition-all duration-200 text-[10px] flex flex-col justify-center items-center h-14 text-center leading-tight`}>
                                              <input type="file" accept="image/*" disabled={isUploadingListrik} className="hidden" onChange={handleUploadListrikChange} />
                                              {isUploadingListrik ? (
                                                  <>
                                                      <Loader2 size={16} className="mb-1 text-amber-600 animate-spin" />
                                                      Memproses...
                                                  </>
                                              ) : (
                                                  <>
                                                      <UploadCloud size={16} className="mb-1 text-amber-600"/> Ganti Struk
                                                  </>
                                              )}
                                          </label>
                                          <button type="button" disabled={isUploadingListrik} onClick={() => handleUpdateRecordInline(selectedRecord, { bukti_transfer_listrik: null, buktiTransferListrikDocUrl: null }, 'Struk listrik dihapus.')} className="flex-1 min-w-[90px] bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold py-2.5 rounded-xl transition-all duration-200 text-[10px] flex flex-col justify-center items-center h-14 disabled:opacity-50">
                                              <X size={16} className="mb-1 text-rose-500"/> Hapus Struk Listrik
                                          </button>
                                      </div>
                                  </div>
                              ) : (
                                  <div className="text-center mt-2">
                                      <label className={`w-full border-2 border-dashed border-amber-200 bg-white text-amber-700 font-bold py-4 rounded-2xl ${isUploadingListrik ? 'opacity-60 cursor-not-allowed' : 'hover:bg-amber-50/50 cursor-pointer'} transition-all duration-200 text-xs flex flex-col items-center justify-center block`}>
                                          <input type="file" accept="image/*" disabled={isUploadingListrik} className="hidden" onChange={handleUploadListrikChange} />
                                          {isUploadingListrik ? (
                                              <>
                                                  <Loader2 size={20} className="mb-1.5 text-amber-500 animate-spin" />
                                                  Memproses Unggah Bukti...
                                              </>
                                          ) : (
                                              <>
                                                  <UploadCloud size={20} className="mb-1.5 text-amber-500" />
                                                  Admin: Upload Bukti Listrik
                                              </>
                                          )}
                                      </label>
                                  </div>
                              )}
                          </div>
                      )}

                      <div className="bg-white rounded-3xl p-5 shadow-[0_4px_20px_rgba(4,120,87,0.03)] border border-slate-100">
                         <p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider mb-3">Status & Verifikasi Pembayaran Lokasi</p>
                         <div className="mb-4">
                            <span className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold ${getStatusBadgeClass(selectedRecord.status_pembayaran)}`}>{selectedRecord.status_pembayaran}</span>
                         </div>
                         {(selectedRecord.bukti_transfer || selectedRecord.tanggal_transfer || ['Sudah Transfer', 'Lunas', 'Sudah Lunas', 'Menunggu Verifikasi'].includes(selectedRecord.status_pembayaran)) && (
                             isEditingTanggalTransfer ? (
                                 <div className="bg-amber-50/70 border border-amber-300 rounded-2xl p-3 mb-3 space-y-2.5">
                                     <label className="block text-[10px] text-amber-900 font-extrabold uppercase tracking-wider">Edit Tanggal Transfer</label>
                                     <input
                                         type="date"
                                         value={tempTanggalTransfer}
                                         onChange={(e) => setTempTanggalTransfer(e.target.value)}
                                         onClick={(e) => { try { if (typeof e.target.showPicker === 'function') e.target.showPicker(); } catch (err) {} }}
                                         className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-extrabold text-emerald-950 focus:ring-2 focus:ring-amber-400 focus:border-amber-500 outline-none cursor-pointer"
                                     />
                                     <div className="flex gap-2">
                                         <button type="button" onClick={() => setIsEditingTanggalTransfer(false)} className="flex-1 py-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl text-[11px] font-bold transition-all cursor-pointer">Batal</button>
                                         <button type="button" onClick={async () => {
                                             if (!tempTanggalTransfer) {
                                                 showToast('Pilih tanggal transfer yang valid!', 'error');
                                                 return;
                                             }
                                             await handleUpdateRecordInline(selectedRecord, { tanggal_transfer: tempTanggalTransfer }, 'Tanggal transfer berhasil diperbarui!');
                                             setIsEditingTanggalTransfer(false);
                                         }} className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-extrabold shadow-xs flex items-center justify-center gap-1 transition-all cursor-pointer"><Save size={12}/> Simpan Tanggal</button>
                                     </div>
                                 </div>
                             ) : (
                                 <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 mb-3 flex items-center justify-between gap-2">
                                     <div>
                                         <p className="text-[9.5px] text-slate-400 font-extrabold uppercase tracking-wider">Tanggal Transfer</p>
                                         <p className="text-xs font-extrabold text-emerald-950 mt-0.5 flex items-center gap-1.5">
                                             <Calendar size={13} className="text-emerald-600 shrink-0" />
                                             <span>{selectedRecord.tanggal_transfer ? formatTanggalIndo(selectedRecord.tanggal_transfer) : 'Belum diatur'}</span>
                                         </p>
                                     </div>
                                     <button type="button" onClick={() => {
                                         setTempTanggalTransfer(normalizeDateString(selectedRecord.tanggal_transfer) || getTodayString());
                                         setIsEditingTanggalTransfer(true);
                                     }} className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[10px] font-extrabold flex items-center gap-1 transition-all shrink-0 cursor-pointer shadow-2xs" title="Ubah Tanggal Transfer">
                                         <Pencil size={11} className="text-amber-600" /> Ubah Tanggal
                                     </button>
                                 </div>
                             )
                         )}
                         {selectedRecord.status_pembayaran === 'Menunggu Verifikasi' && selectedRecord.bukti_transfer && (
                             <button type="button" onClick={() => handleUpdateRecordInline(selectedRecord, { status_pembayaran: 'Sudah Transfer', akses_upload_listrik: false }, 'Pembayaran berhasil diverifikasi!')} className="w-full bg-emerald-600 text-white font-bold py-3 rounded-xl hover:bg-emerald-700 shadow-md hover:shadow-lg transition-all duration-200 mb-3 flex justify-center items-center"><CheckCircle2 size={16} className="mr-2"/> Verifikasi Valid</button>
                         )}
                         {selectedRecord.bukti_transfer && (
                             <div className="mt-2 space-y-3">
                                 <img src={selectedRecord.bukti_transfer} alt="Struk Utama" className="w-full rounded-2xl border border-slate-200 object-contain max-h-[500px] bg-slate-50 cursor-pointer hover:opacity-90 transition-opacity" onClick={() => setFullScreenImage(selectedRecord.bukti_transfer)} />
                                 <div className="flex gap-2 mt-2 overflow-x-auto pb-1">
                                     {selectedRecord.buktiTransferDocUrl ? (
                                         <>
                                             <button type="button" onClick={() => window.open(selectedRecord.buktiTransferDocUrl, '_blank')} className="flex-1 min-w-[90px] bg-blue-50 text-blue-700 font-bold py-2.5 rounded-xl hover:bg-blue-100 transition-all duration-200 shadow-sm flex flex-col justify-center items-center text-[10px] border border-blue-200 text-center leading-tight h-14">
                                                 <FileText size={16} className="mb-1 text-blue-500"/> Buka Doc Bukti
                                             </button>
                                             <button type="button" disabled={isGenerating} onClick={handlePrintBukti} className="flex-1 min-w-[90px] bg-slate-50 text-slate-500 font-bold py-2.5 rounded-xl hover:bg-slate-100 transition-all duration-200 shadow-sm flex flex-col justify-center items-center text-[10px] border border-slate-200 text-center leading-tight h-14 disabled:opacity-50">
                                                 <Printer size={16} className="mb-1"/> {isGenerating ? '...' : 'Buat Ulang'}
                                             </button>
                                         </>
                                     ) : (
                                         <button type="button" disabled={isGenerating} onClick={handlePrintBukti} className="flex-1 min-w-[90px] bg-slate-100 text-slate-700 font-bold py-2.5 rounded-xl hover:bg-slate-200 transition-all duration-200 shadow-sm flex flex-col justify-center items-center text-[10px] border border-slate-200 text-center leading-tight h-14 disabled:opacity-50">
                                             <Printer size={16} className="mb-1 text-slate-500"/> {isGenerating ? '...' : 'Cetak Bukti Transfer'}
                                         </button>
                                     )}
                                     <button type="button" onClick={() => handleUpdateRecordInline(selectedRecord, { bukti_transfer: null, status_pembayaran: 'Belum Transfer', buktiTransferDocUrl: null }, 'Struk ditolak. Pengunjung dapat mengunggah ulang.')} className="flex-1 min-w-[90px] bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold py-2.5 rounded-xl transition-all duration-200 text-[10px] flex flex-col justify-center items-center h-14">
                                         <X size={16} className="mb-1 text-rose-500"/> Tolak & Hapus
                                     </button>
                                     {selectedRecord.status_pembayaran === 'Lunas' && (
                                         <button type="button" onClick={() => handlePrintKwitansi(selectedRecord)} className="flex-1 min-w-[90px] bg-indigo-50 text-indigo-700 font-bold py-2.5 rounded-xl hover:bg-indigo-100 transition-all duration-200 shadow-sm flex flex-col justify-center items-center text-[10px] border border-indigo-200 text-center leading-tight h-14">
                                             <Printer size={16} className="mb-1 text-indigo-500"/> Cetak Kwitansi
                                         </button>
                                     )}
                                 </div>
                             </div>
                         )}
                      </div>

                      {selectedRecord.history_reschedule && selectedRecord.history_reschedule.length > 0 && (
                         <div className="bg-slate-100/50 border border-slate-200/60 rounded-3xl p-5">
                             <h4 className="text-xs font-black text-slate-700 flex items-center mb-4 uppercase tracking-wider"><History size={14} className="mr-1.5 text-slate-500"/> Riwayat Reschedule</h4>
                             <div className="space-y-4">
                                 {selectedRecord.history_reschedule.map((hist, i) => (
                                     <div key={i} className="relative pl-4 border-l-2 border-slate-300 text-[10px]">
                                         <div className="absolute -left-[5px] top-1 w-2.5 h-2.5 rounded-full bg-slate-400 border-2 border-slate-100"></div>
                                         <p className="font-bold text-slate-800 mb-0.5">{hist.waktu}</p>
                                         <p className="text-slate-600">Pindah dari: <b>{formatTanggalIndo(hist.dari_tanggal)} ({hist.dari_lokasi})</b></p>
                                         <p className="text-slate-600">Ke: <b>{formatTanggalIndo(hist.ke_tanggal)} ({hist.ke_lokasi})</b></p>
                                     </div>
                                 ))}
                             </div>
                         </div>
                      )}
                  </>
              )}

              {detailMode === 'edit' && (
                  <form onSubmit={handleSaveEdit} className="bg-white rounded-3xl p-6 shadow-[0_4px_20px_rgba(4,120,87,0.03)] border border-amber-200/60 space-y-4">
                      <div className="bg-amber-50/60 p-3 rounded-2xl border border-amber-100 flex items-center text-amber-800 text-xs font-bold mb-2"><Edit size={14} className="mr-2"/> Mode Edit Data</div>
                      {selectedRecord.kategori_sewa === 'kegiatan' && (
                          <div className="space-y-3 bg-emerald-50/40 p-3.5 rounded-2xl border border-emerald-100">
                              <div>
                                  <label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">Jenis Kegiatan</label>
                                  <input required type="text" value={editFormData.lokasi_sewa || ''} onChange={e => setEditFormData({...editFormData, lokasi_sewa: e.target.value, kegiatan: e.target.value})} className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-bold text-emerald-950 bg-white" />
                              </div>
                              <div className="grid grid-cols-2 gap-3">
                                  <div>
                                      <label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">Besaran Biaya (Rp)</label>
                                      <input required type="number" min="0" value={editFormData.total_biaya ?? 0} onChange={e => setEditFormData({...editFormData, total_biaya: Number(e.target.value) || 0})} className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-bold text-emerald-950 bg-white" />
                                  </div>
                                  <div>
                                      <label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">Tanggal Kegiatan</label>
                                      <input required type="date" value={editFormData.tanggal_sewa || ''} onChange={e => setEditFormData({...editFormData, tanggal_sewa: e.target.value})} onClick={(e) => { try { if (e.target.showPicker) e.target.showPicker(); } catch (err) {} }} className="w-full px-3 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-bold text-emerald-950 bg-white cursor-pointer" />
                                  </div>
                              </div>
                          </div>
                      )}
                      {isLapangan && selectedRecord.kategori_sewa !== 'kegiatan' && (
                          <div>
                             <label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">Luas Lahan Aktual (m²)</label>
                             <input required type="number" min="50" value={editFormData.luas_lahan || 50} onChange={e => setEditFormData({...editFormData, luas_lahan: e.target.value})} className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-semibold text-emerald-950 bg-white" />
                             <p className="text-[10px] font-bold text-emerald-700 mt-1">Estimasi biaya sewa: {formatRupiah(getBiayaLokasi(editFormData.lokasi_sewa, editFormData.luas_lahan))}</p>
                          </div>
                      )}
                      <div><label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">Nama Rombongan</label><input required type="text" value={editFormData.nama_penyewa || ''} onChange={e => setEditFormData({...editFormData, nama_penyewa: e.target.value})} className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-semibold text-emerald-950 bg-white" /></div>
                      <div className="grid grid-cols-2 gap-3">
                         <div><label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">PIC Rombongan</label><input required type="text" value={editFormData.pic_rombongan || ''} onChange={e => setEditFormData({...editFormData, pic_rombongan: e.target.value})} className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-semibold text-emerald-950 bg-white" /></div>
                         <div><label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">No WhatsApp</label><input required type="text" value={editFormData.no_hp_penyewa || ''} onChange={e => setEditFormData({...editFormData, no_hp_penyewa: e.target.value})} className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-semibold text-emerald-950 bg-white" /></div>
                      </div>
                      {selectedRecord.kategori_sewa !== 'kegiatan' && (
                      <div>
                         <div className="flex items-center justify-between mb-1">
                            <label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider">PIC Kantor TMR</label>
                            <button 
                                type="button" 
                                onClick={() => setIsCustomPicEdit(prev => !prev)} 
                                className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 bg-emerald-100/70 hover:bg-emerald-100 px-2 py-0.5 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            >
                                {isCustomPicEdit ? '← Pilih dari List' : '➕ Input Manual (Magang)'}
                            </button>
                         </div>
                         {isCustomPicEdit ? (
                             <div className="relative">
                                 <input 
                                     required 
                                     type="text" 
                                     value={editFormData.pic_kantor || ''} 
                                     onChange={e => setEditFormData({ ...editFormData, pic_kantor: e.target.value })} 
                                     placeholder="Ketik nama PIC / Magang..." 
                                     className="w-full px-4 py-2.5 border-2 border-emerald-400 bg-emerald-50/20 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/20 focus:border-emerald-600 outline-none font-bold text-emerald-950 pr-20 placeholder:text-slate-400 placeholder:font-normal"
                                     autoFocus
                                 />
                                 <button 
                                     type="button" 
                                     onClick={() => setIsCustomPicEdit(false)}
                                     className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-extrabold rounded-xl transition-all shadow-sm"
                                 >
                                     Pilih List
                                 </button>
                             </div>
                         ) : (
                             <select 
                                 required 
                                 value={editFormData.pic_kantor === '-' ? '' : (editFormData.pic_kantor || '')} 
                                 onChange={e => {
                                     if (e.target.value === '__custom__') {
                                         setIsCustomPicEdit(true);
                                         setEditFormData({ ...editFormData, pic_kantor: '' });
                                     } else {
                                         setEditFormData({ ...editFormData, pic_kantor: e.target.value });
                                     }
                                 }} 
                                 className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-semibold text-emerald-950 bg-white cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2310b981%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[right_1rem_center] bg-[length:1.25em_1.25em] bg-no-repeat pr-10"
                             >
                                 <option value="" disabled>Pilih PIC...</option>
                                 {editFormData.pic_kantor && editFormData.pic_kantor !== '-' && !picList.some(p => p.nama === editFormData.pic_kantor) && (
                                     <option value={editFormData.pic_kantor}>{editFormData.pic_kantor} (Non-Master / Magang)</option>
                                 )}
                                 {picList.map((pic, idx) => <option key={pic.id || idx} value={pic.nama}>{pic.nama}</option>)}
                                 <option value="__custom__">➕ Ketik Nama Manual / Anak Magang...</option>
                             </select>
                         )}
                      </div>
                      )}
                      {(selectedRecord.bukti_transfer || selectedRecord.tanggal_transfer || ['Sudah Transfer', 'Lunas', 'Sudah Lunas', 'Menunggu Verifikasi'].includes(selectedRecord.status_pembayaran)) && (
                          <div>
                              <label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">Tanggal Transfer Pembayaran</label>
                              <input type="date" value={normalizeDateString(editFormData.tanggal_transfer) || ''} onChange={e => setEditFormData({...editFormData, tanggal_transfer: e.target.value || null})} onClick={(e) => { try { if (e.target.showPicker) e.target.showPicker(); } catch (err) {} }} className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-semibold text-emerald-950 bg-white cursor-pointer" />
                          </div>
                      )}
                      <div><label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">Keterangan</label><textarea value={editFormData.keterangan || ''} onChange={e => setEditFormData({...editFormData, keterangan: e.target.value})} rows="2" className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-semibold text-emerald-950 bg-white" /></div>
                      <div><label className="block text-[10px] font-extrabold text-emerald-950 uppercase tracking-wider mb-1">Catatan Tambahan Sewa (Tenda, Kursi, dll)</label><textarea value={editFormData.catatan || ''} onChange={e => setEditFormData({...editFormData, catatan: e.target.value})} rows="2" className="w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none font-semibold text-emerald-950 bg-white" placeholder="Contoh: Bawa tenda 3x3..." /></div>
                      <div className="flex space-x-2 pt-4 border-t border-slate-100">
                          <button type="button" onClick={() => handleOpenDetail(selectedRecord)} className="flex-1 px-4 py-3 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-2xl transition-all duration-200">Batal</button>
                          <button type="submit" className="flex-1 px-4 py-3 text-sm font-black text-white bg-amber-500 hover:bg-amber-600 rounded-2xl shadow-[0_4px_12px_rgba(245,158,11,0.2)] hover:shadow-[0_6px_16px_rgba(245,158,11,0.3)] transition-all duration-200">Simpan Perubahan</button>
                      </div>
                  </form>
              )}

              {detailMode === 'delete' && (
                  <form onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                          await signInWithEmailAndPassword(auth, adminUser.email, deletePassword);
                          setDeletePassword('');
                          handleDeleteRecordInline(selectedRecord, 'Data reservasi berhasil dihapus permanen.');
                      } catch (error) {
                          showToast('Password yang Anda masukkan salah!', 'error');
                      }
                  }} className="bg-white rounded-3xl p-6 shadow-[0_4px_20px_rgba(4,120,87,0.03)] border border-rose-200/60 space-y-4">
                      <div className="bg-rose-50/60 p-3 rounded-2xl border border-rose-100 flex items-center text-rose-800 text-xs font-bold mb-2"><Trash2 size={14} className="mr-2"/> Hapus Reservasi</div>
                      <p className="text-[11px] font-bold text-rose-600 mb-2 leading-relaxed bg-rose-50 p-3 rounded-xl border border-rose-100">Tindakan ini <b className="text-rose-800">tidak dapat dibatalkan</b>. Seluruh data pemesanan, termasuk file struk jika ada, akan terhapus dari sistem TMR.</p>
                      <div>
                         <label className="block text-[10px] font-extrabold text-rose-950 uppercase tracking-wider mb-1 mt-2">Konfirmasi Password Admin</label>
                         <input required type="password" value={deletePassword} onChange={e => setDeletePassword(e.target.value)} placeholder="Masukkan password Anda untuk menghapus" className="w-full px-4 py-2.5 border border-rose-200 rounded-2xl text-sm focus:ring-4 focus:ring-rose-500/10 focus:border-rose-600 outline-none font-semibold text-rose-950 bg-white placeholder:text-rose-300" />
                      </div>
                      <div className="flex space-x-2 pt-4 border-t border-slate-100">
                          <button type="button" onClick={() => { setDetailMode('view'); setDeletePassword(''); }} className="flex-1 px-4 py-3 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-2xl transition-all duration-200">Batal</button>
                          <button type="submit" className="flex-1 px-4 py-3 text-sm font-black text-white bg-rose-600 hover:bg-rose-700 rounded-2xl shadow-[0_4px_12px_rgba(225,29,72,0.2)] hover:shadow-[0_6px_16px_rgba(225,29,72,0.3)] transition-all duration-200 flex items-center justify-center"><Trash2 size={16} className="mr-2"/> Hapus Permanen</button>
                      </div>
                  </form>
              )}

              {detailMode === 'reschedule' && (
                  <form onSubmit={handleSaveReschedule} className="bg-white rounded-3xl p-6 shadow-[0_4px_20px_rgba(4,120,87,0.03)] border border-blue-200/60 space-y-4">
                      <div className="bg-blue-50/60 p-3 rounded-2xl border border-blue-100 flex items-center text-blue-800 text-xs font-bold mb-2"><CalendarDays size={14} className="mr-2"/> Mode Reschedule</div>
                      <div className="bg-slate-100 border border-slate-200/50 p-4 rounded-2xl text-[11px] font-semibold text-slate-700 mb-4">Jadwal saat ini: <br/><span className="text-emerald-900 font-extrabold">{formatTanggalIndo(selectedRecord.tanggal_sewa)}</span> di <span className="text-emerald-900 font-extrabold">{selectedRecord.lokasi_sewa}</span></div>
                      <div>
                          <label className="block text-xs font-black text-blue-900 mb-1.5 uppercase tracking-wider">Pilih Tanggal Baru</label>
                          <input type="date" required min={getTodayString()} value={rescheduleData.tanggal} onChange={e => {
                              const newDate = e.target.value;
                              const sewaHariItu = sewaList.filter(s => s.tanggal_sewa === newDate && s.id_sewa !== selectedRecord.id_sewa && s.status_pembayaran !== 'Ditutup');
                              const isCurrentLocationAvailable = !sewaHariItu.find(s => s.lokasi_sewa === selectedRecord.lokasi_sewa);
                              setRescheduleData(prev => ({...prev, tanggal: newDate, lokasi: isCurrentLocationAvailable ? selectedRecord.lokasi_sewa : ''}));
                          }} onClick={(e) => { try { if (e.target.showPicker) e.target.showPicker(); } catch (err) {} }} className="relative w-full px-4 py-2.5 border border-slate-200 rounded-2xl text-sm focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none font-semibold text-emerald-950 bg-white cursor-pointer custom-date-picker" />
                      </div>
                      <div>
                          <label className="block text-xs font-black text-blue-900 mb-2 uppercase tracking-wider">Pilih Lokasi yang Tersedia</label>
                          {!rescheduleData.tanggal ? (
                              <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl text-center text-xs text-slate-500 font-bold">Pilih Tanggal Terlebih Dahulu</div>
                          ) : availableLokasiForReschedule.length === 0 ? (
                              <div className="bg-rose-50 border border-rose-100 p-4 rounded-2xl text-center text-xs text-rose-600 font-bold">Tidak ada lokasi kosong di tanggal ini.</div>
                          ) : (
                              <div className="flex flex-col gap-2 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
                                  {availableLokasiForReschedule.map(l => (
                                      <button 
                                          key={l.id} 
                                          type="button"
                                          onClick={() => setRescheduleData(prev => ({...prev, lokasi: l.nama}))}
                                          className={`p-3 rounded-2xl text-xs font-extrabold text-left border transition-all duration-200 w-full flex items-center justify-between ${rescheduleData.lokasi === l.nama ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-sm ring-2 ring-emerald-100/50' : 'bg-white border-slate-100 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/20 hover:shadow-sm'}`}
                                      >
                                          <span className="truncate pr-2">{l.nama}</span>
                                          {rescheduleData.lokasi === l.nama && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 glow-emerald-pulse shrink-0"></span>}
                                      </button>
                                  ))}
                              </div>
                          )}
                      </div>
                      <div className="flex space-x-2 pt-4 border-t border-blue-50">
                          <button type="button" onClick={() => handleOpenDetail(selectedRecord)} className="flex-1 px-4 py-3 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-2xl transition-all duration-200">Batal</button>
                          <button type="submit" className="flex-1 px-4 py-3 text-sm font-black text-white bg-blue-600 hover:bg-blue-700 rounded-2xl shadow-[0_4px_12px_rgba(37,99,235,0.2)] transition-all duration-200">Simpan Pindah</button>
                      </div>
                  </form>
              )}
          </div>
        </div>
      </div>
    );
  };

  const getDefaultHarga = (nama, tipe) => {
    if (tipe === 'lapangan') return 2000;
    if (nama === 'AULA SERBAGUNA') return 2000000;
    if (nama === 'PENDOPO TSA 1') return 500000;
    return 250000;
  };

  const handleAddMasterLokasi = async (e) => {
    e.preventDefault();
    if (!newMasterLokasiNama.trim()) return;
    const nameUpper = newMasterLokasiNama.toUpperCase();
    if (masterLokasi.find(l => l.nama === nameUpper)) {
      setToast({ show: true, msg: 'Nama Lokasi sudah ada!', type: 'error' });
      return;
    }
    const newLok = {
      nama: nameUpper,
      tipe: newMasterLokasiTipe,
      harga: getDefaultHarga(nameUpper, newMasterLokasiTipe),
      urutan: masterLokasi.length + 1
    };
    try {
      await addDoc(collection(db, 'masterLokasi'), newLok);
      setNewMasterLokasiNama('');
      setToast({ show: true, msg: 'Lokasi fasilitas baru berhasil ditambahkan!', type: 'success' });
    } catch (error) {
      setToast({ show: true, msg: 'Gagal menambah lokasi!', type: 'error' });
    }
  };

  const handleDeleteMasterLokasi = async (id) => {
    try {
      await deleteDoc(doc(db, 'masterLokasi', id));
      setToast({ show: true, msg: 'Lokasi fasilitas berhasil dihapus.', type: 'success' });
    } catch (error) {
      setToast({ show: true, msg: 'Gagal menghapus lokasi!', type: 'error' });
    }
  };

  const handleUpdateMasterLokasi = async (e) => {
    e.preventDefault();
    if (!editingLokasiId || !editingLokasiData.nama.trim()) return;
    
    try {
      await updateDoc(doc(db, 'masterLokasi', editingLokasiId), {
        nama: editingLokasiData.nama.toUpperCase(),
        tipe: editingLokasiData.tipe,
        harga: Number(editingLokasiData.harga) || 0,
        urutan: Number(editingLokasiData.urutan) || 0
      });
      setEditingLokasiId(null);
      setToast({ show: true, msg: 'Data fasilitas berhasil diperbarui!', type: 'success' });
    } catch (error) {
      setToast({ show: true, msg: 'Gagal memperbarui lokasi!', type: 'error' });
    }
  };

  const renderMasterData = () => {
    return (
      <div className="max-w-5xl mx-auto pb-32 lg:pb-12 pt-6">
        <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(4,120,87,0.03)] border border-slate-100 p-6 md:p-8">
          <h2 className="text-xl md:text-2xl font-black text-emerald-950 tracking-tight mb-8 flex items-center">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl mr-3">
              <Settings size={22} className="stroke-[2.5]" />
            </div>
            <span>Pengaturan Master Data</span>
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            {/* PIC Data */}
            <div className="bg-slate-50/50 rounded-3xl p-6 border border-slate-100 relative overflow-hidden flex flex-col min-h-[350px]">
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-100/20 rounded-bl-full -z-10"></div>
              <h3 className="font-black text-emerald-950 mb-5 flex items-center text-sm uppercase tracking-wider">
                <Users size={16} className="mr-2 text-emerald-600"/> Daftar Nama PIC TMR
              </h3>
              <form onSubmit={handleAddPic} className="flex gap-2.5 mb-5 shrink-0">
                <input 
                  type="text" 
                  required 
                  value={newPic} 
                  onChange={e => setNewPic(e.target.value)} 
                  placeholder="Masukkan nama PIC baru..." 
                  className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-emerald-950 focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-600 outline-none shadow-sm placeholder:text-slate-400" 
                />
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-2xl font-black text-xs shadow-md shadow-emerald-900/10 transition-all active:scale-[0.98] shrink-0">Tambah</button>
              </form>
              <div className="flex-1 overflow-y-auto max-h-52 pr-1 hide-scrollbar">
                <div className="flex flex-wrap gap-2.5">
                  {picList.map((pic, idx) => (
                    <div key={pic.id || idx} className="bg-white pl-3.5 pr-2.5 py-2 rounded-xl border border-slate-200/80 text-xs font-extrabold text-emerald-950 flex items-center shadow-sm hover:border-emerald-300 transition-colors group">
                      <span>{pic.nama}</span>
                      <button 
                        type="button" 
                        onClick={() => handleDeletePic(pic)} 
                        className="ml-2.5 p-1 bg-slate-50 group-hover:bg-rose-50 text-slate-400 group-hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                      >
                        <X size={12} strokeWidth={3}/>
                      </button>
                    </div>
                  ))}
                  {picList.length === 0 && (
                    <div className="w-full flex flex-col items-center justify-center py-8 text-slate-400">
                      <Users size={28} className="opacity-30 mb-2"/>
                      <span className="text-xs font-semibold">Belum ada data PIC terdaftar</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Block Lokasi */}
            <div className="bg-slate-50/50 rounded-3xl p-6 border border-slate-100 relative overflow-hidden flex flex-col min-h-[350px]">
              <div className="absolute top-0 right-0 w-24 h-24 bg-rose-100/20 rounded-bl-full -z-10"></div>
              <h3 className="font-black text-emerald-950 mb-5 flex items-center text-sm uppercase tracking-wider">
                <Lock size={16} className="mr-2 text-rose-600"/> Tutup Lokasi (Maintenance)
              </h3>
              <form onSubmit={handleBlockLokasi} className="space-y-4 flex-1 flex flex-col justify-between">
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-1.5">Tanggal Mulai Tutup</label>
                    <input 
                      type="date" 
                      required 
                      value={blockData.tanggal} 
                      onChange={e => {
                        const newMulai = e.target.value;
                        setBlockData(prev => ({
                          ...prev,
                          tanggal: newMulai,
                          tanggalSampai: prev.tanggalSampai && prev.tanggalSampai < newMulai ? newMulai : prev.tanggalSampai
                        }));
                        e.target.blur();
                      }}
                      onClick={(e) => { try { if (e.target.showPicker) e.target.showPicker(); } catch (err) {} }}
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-emerald-950 focus:ring-4 focus:ring-rose-500/10 focus:border-rose-450 outline-none shadow-sm cursor-pointer custom-date-picker" 
                    />
                  </div>
                  {blockData.tanggal && (
                    <div>
                      <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-1.5">
                        Tanggal Akhir Tutup
                        <span className="ml-2 text-rose-400 normal-case font-semibold">(isi jika lebih dari 1 hari)</span>
                      </label>
                      <input 
                        type="date" 
                        required 
                        value={blockData.tanggalSampai} 
                        min={blockData.tanggal}
                        onChange={e => { setBlockData({...blockData, tanggalSampai: e.target.value}); e.target.blur(); }} 
                        onClick={(e) => { try { if (e.target.showPicker) e.target.showPicker(); } catch (err) {} }}
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-emerald-950 focus:ring-4 focus:ring-rose-500/10 focus:border-rose-450 outline-none shadow-sm cursor-pointer custom-date-picker" 
                      />
                      {blockData.tanggal && blockData.tanggalSampai && blockData.tanggal !== blockData.tanggalSampai && (
                        <p className="text-[9px] font-bold text-rose-500 mt-1 flex items-center">
                          <span className="mr-1">⚠</span>
                          {(() => {
                            const start = new Date(blockData.tanggal);
                            const end = new Date(blockData.tanggalSampai);
                            const days = Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
                            return `Range ${days} hari akan ditutup`;
                          })()}
                        </p>
                      )}
                    </div>
                  )}
                  <div>
                    <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-1.5">Pilih Fasilitas</label>
                    <select 
                      value={blockData.lokasi} 
                      onChange={e => setBlockData({...blockData, lokasi: e.target.value})} 
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-emerald-950 focus:ring-4 focus:ring-rose-500/10 focus:border-rose-450 outline-none shadow-sm cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2310b981%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[right_1rem_center] bg-[length:1.25em_1.25em] bg-no-repeat pr-10"
                    >
                      <option value="Semua Lokasi" className="font-extrabold text-rose-600">⚠ TUTUP SEMUA LOKASI ⚠</option>
                      <option value="Semua Pendopo" className="font-bold text-amber-700">🏛 Semua Pendopo / Ruangan</option>
                      <option value="Semua Lapangan" className="font-bold text-emerald-700">🌳 Semua Lapangan Terbuka</option>
                      <optgroup label="── Pilih Satu Fasilitas ──">
                        {masterLokasi.map(l => <option key={l.id} value={l.nama}>{l.tipe === 'lapangan' ? '🌳' : '🏛'} {l.nama}</option>)}
                      </optgroup>
                    </select>
                  </div>
                </div>
                <button type="submit" className="w-full bg-gradient-to-r from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white py-3.5 rounded-2xl font-black text-xs shadow-md shadow-rose-900/10 transition-all active:scale-[0.98] flex justify-center items-center mt-4">
                  <Lock size={14} className="mr-2"/> Eksekusi Penutupan
                </button>
              </form>
            </div>

            {/* Buka Kembali Lokasi */}
            <div className="bg-slate-50/50 rounded-3xl p-6 border border-slate-100 relative overflow-hidden flex flex-col">
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-100/20 rounded-bl-full -z-10"></div>
              <h3 className="font-black text-emerald-950 mb-5 flex items-center text-sm uppercase tracking-wider">
                <LockOpen size={16} className="mr-2 text-emerald-600"/> Buka Kembali Lokasi
              </h3>
              <div className="space-y-3 mb-4">
                <div className="flex gap-3">
                  <div className="flex-1">
                    <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-1.5">Filter Tanggal</label>
                    <input 
                      type="date" 
                      value={unblockFilter.tanggal}
                      onChange={e => { setUnblockFilter(p => ({...p, tanggal: e.target.value})); setUnblockSelectedIds([]); e.target.blur(); }}
                      onClick={(e) => { try { if (e.target.showPicker) e.target.showPicker(); } catch (err) {} }}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-emerald-950 focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none shadow-sm cursor-pointer custom-date-picker"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-[10px] uppercase tracking-widest font-black text-slate-500 mb-1.5">Filter Fasilitas</label>
                    <select
                      value={unblockFilter.lokasi}
                      onChange={e => { setUnblockFilter(p => ({...p, lokasi: e.target.value})); setUnblockSelectedIds([]); }}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-emerald-950 focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none shadow-sm cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2310b981%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[right_1rem_center] bg-[length:1.25em_1.25em] bg-no-repeat pr-10"
                    >
                      <option value="Semua Lokasi">Semua Lokasi</option>
                      {masterLokasi.map(l => <option key={l.id} value={l.nama}>{l.nama}</option>)}
                    </select>
                  </div>
                </div>
                {unblockCandidates.length > 0 && (
                  <div className="flex justify-between items-center px-1">
                    <span className="text-[10px] font-bold text-slate-500">{unblockCandidates.length} lokasi ditutup ditemukan</span>
                    <button type="button" onClick={() => setUnblockSelectedIds(
                      unblockSelectedIds.length === unblockCandidates.length ? [] : unblockCandidates.map(c => c.docId)
                    )} className="text-[10px] font-black text-emerald-600 hover:text-emerald-700">
                      {unblockSelectedIds.length === unblockCandidates.length ? 'Batalkan Semua' : 'Pilih Semua'}
                    </button>
                  </div>
                )}
              </div>
              <div className="flex-1 max-h-48 overflow-y-auto space-y-1.5 custom-scrollbar mb-4">
                {unblockCandidates.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-slate-400">
                    <LockOpen size={28} className="opacity-30 mb-2"/>
                    <span className="text-xs font-semibold">
                      {(!unblockFilter.tanggal && unblockFilter.lokasi === 'Semua Lokasi') 
                        ? 'Gunakan filter untuk mencari lokasi yang ditutup' 
                        : 'Tidak ada lokasi ditutup pada filter ini'}
                    </span>
                  </div>
                ) : (
                  unblockCandidates.map(item => {
                    const isChecked = unblockSelectedIds.includes(item.docId);
                    return (
                      <div key={item.docId} onClick={() => setUnblockSelectedIds(prev => isChecked ? prev.filter(id => id !== item.docId) : [...prev, item.docId])}
                        className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all duration-150 ${isChecked ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-slate-100 hover:border-emerald-200'}`}>
                        <div className={`w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0 transition-all ${isChecked ? 'bg-emerald-500 border-emerald-500' : 'border-slate-300'}`}>
                          {isChecked && <svg viewBox="0 0 12 12" fill="none" className="w-3 h-3"><path d="M2 6l3 3 5-5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-black text-emerald-950 truncate">{item.lokasi_sewa}</p>
                          <p className="text-[9px] font-semibold text-slate-400">{formatTanggalIndo(item.tanggal_sewa)}</p>
                        </div>
                        <span className="text-[8px] font-black text-slate-400 uppercase bg-slate-100 px-2 py-0.5 rounded-full shrink-0">Maintenance</span>
                      </div>
                    );
                  })
                )}
              </div>
              <button type="button" onClick={handleUnblockLokasi} disabled={unblockSelectedIds.length === 0}
                className="w-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 disabled:from-slate-300 disabled:to-slate-300 disabled:cursor-not-allowed text-white py-3.5 rounded-2xl font-black text-xs shadow-md shadow-emerald-900/10 transition-all active:scale-[0.98] flex justify-center items-center">
                <LockOpen size={14} className="mr-2"/> 
                {unblockSelectedIds.length > 0 ? `Buka ${unblockSelectedIds.length} Lokasi` : 'Buka Kembali Lokasi'}
              </button>
            </div>
          </div>

          {/* Manage Lokasi Fasilitas */}
          <div className="bg-slate-50/50 rounded-3xl p-6 border border-slate-100 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-100/20 rounded-bl-full -z-10"></div>
            <h3 className="font-black text-emerald-950 mb-5 flex items-center text-sm uppercase tracking-wider">
              <MapPin size={16} className="mr-2 text-blue-600"/> Daftar Lokasi Fasilitas
            </h3>
            <form onSubmit={handleAddMasterLokasi} className="flex flex-col sm:flex-row gap-3 mb-6">
              <input 
                type="text" 
                required 
                value={newMasterLokasiNama} 
                onChange={e => setNewMasterLokasiNama(e.target.value)} 
                placeholder="Tulis nama fasilitas baru (contoh: PENDOPO TSA 5)..." 
                className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-emerald-950 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none shadow-sm placeholder:text-slate-400" 
              />
              <select 
                value={newMasterLokasiTipe} 
                onChange={e => setNewMasterLokasiTipe(e.target.value)} 
                className="w-full sm:w-1/3 px-4 py-3 bg-white border border-slate-200 rounded-2xl text-xs font-semibold text-emerald-950 focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none shadow-sm cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%2310b981%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%226%209%2012%2015%2018%209%22%3E%3C%2Fpolyline%3E%3C%2Fsvg%3E')] bg-[right_1rem_center] bg-[length:1.25em_1.25em] bg-no-repeat pr-10"
              >
                <option value="pendopo">Pendopo / Ruangan</option>
                <option value="lapangan">Lapangan Terbuka</option>
              </select>
              <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-2xl font-black text-xs shadow-md shadow-blue-900/10 transition-all active:scale-[0.98] whitespace-nowrap">Tambah Fasilitas</button>
            </form>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
              {masterLokasi.map((lokasi) => {
                const isLapangan = lokasi.tipe === 'lapangan';
                const Icon = isLapangan ? TreePine : Tent;
                return (
                  <div key={lokasi.id} className="bg-white p-3 rounded-2xl border border-slate-100 text-xs font-bold text-emerald-950 flex justify-between items-center shadow-sm hover:shadow-md hover:border-blue-200 transition-all duration-200 group">
                    <div className="flex items-center space-x-2.5 overflow-hidden">
                      <div className={`p-2 rounded-xl shrink-0 ${isLapangan ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50/70 text-amber-600'}`}>
                        <Icon size={14} className="stroke-[2.5]" />
                      </div>
                      <div className="flex flex-col overflow-hidden">
                        <span className="truncate text-[11px] font-black tracking-tight" title={lokasi.nama}>{lokasi.nama}</span>
                        <span className="text-[8px] font-medium text-slate-400 uppercase tracking-widest mt-0.5">{lokasi.tipe} &bull; Rp {lokasi.harga?.toLocaleString('id-ID') || '0'}</span>
                      </div>
                    </div>
                    <div className="flex space-x-1 shrink-0">
                      <button 
                        type="button" 
                        onClick={() => {
                          setEditingLokasiId(lokasi.id);
                          setEditingLokasiData({ nama: lokasi.nama, tipe: lokasi.tipe, harga: lokasi.harga || 0, urutan: lokasi.urutan || 0 });
                        }} 
                        className="text-slate-300 hover:text-emerald-600 p-1.5 hover:bg-emerald-50 rounded-xl transition-all cursor-pointer"
                        title="Edit Lokasi"
                      >
                        <Pencil size={13}/>
                      </button>
                      <button 
                        type="button" 
                        onClick={() => handleOpenMediaModal(lokasi)} 
                        className="text-slate-300 hover:text-blue-600 p-1.5 hover:bg-blue-50 rounded-xl transition-all cursor-pointer"
                        title="Kelola Media"
                      >
                        <Image size={13}/>
                      </button>
                      <button 
                        type="button" 
                        onClick={() => handleDeleteMasterLokasi(lokasi.id)} 
                        className="text-slate-300 hover:text-rose-600 p-1.5 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                      >
                        <Trash2 size={13}/>
                      </button>
                    </div>
                  </div>
                );
              })}
              {masterLokasi.length === 0 && (
                <div className="col-span-full flex flex-col items-center justify-center py-12 text-slate-400">
                  <MapPin size={32} className="opacity-30 mb-2"/>
                  <span className="text-xs font-semibold">Belum ada lokasi fasilitas terdaftar</span>
                </div>
              )}
            </div>
          </div>

          {/* Modal Edit Fasilitas */}
          {editingLokasiId && (
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-in fade-in duration-200">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200">
                <div className="bg-blue-600 px-5 py-4 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Edit size={16} className="text-blue-200" />
                    <h3 className="text-white font-bold text-sm">Edit Fasilitas</h3>
                  </div>
                  <button type="button" onClick={() => setEditingLokasiId(null)} className="text-blue-200 hover:text-white transition-colors p-1 hover:bg-blue-700 rounded-lg">
                    <X size={18}/>
                  </button>
                </div>
                <div className="p-5">
                  <form onSubmit={handleUpdateMasterLokasi} className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Nama Fasilitas</label>
                      <input type="text" required value={editingLokasiData.nama} onChange={e => setEditingLokasiData({...editingLokasiData, nama: e.target.value})} className="w-full px-4 py-3 text-sm border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 rounded-xl font-bold transition-all outline-none" placeholder="Contoh: Pendopo TSA 1" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Tipe</label>
                        <select value={editingLokasiData.tipe} onChange={e => setEditingLokasiData({...editingLokasiData, tipe: e.target.value})} className="w-full px-4 py-3 text-sm border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 rounded-xl outline-none bg-white font-medium transition-all">
                          <option value="pendopo">Pendopo / Ruangan</option>
                          <option value="lapangan">Lahan / Lapangan</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Urutan Tampil</label>
                        <input type="number" required value={editingLokasiData.urutan} onChange={e => setEditingLokasiData({...editingLokasiData, urutan: e.target.value})} className="w-full px-4 py-3 text-sm border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 rounded-xl font-medium outline-none transition-all" placeholder="1" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider">Harga Sewa Standar</label>
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-bold text-slate-400 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200">Rp</span>
                        <input type="number" required value={editingLokasiData.harga} onChange={e => setEditingLokasiData({...editingLokasiData, harga: e.target.value})} className="w-full px-4 py-3 text-sm border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 rounded-xl font-bold outline-none transition-all" placeholder="Contoh: 250000" />
                      </div>
                    </div>
                    <div className="pt-3">
                      <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl transition-all shadow-md hover:shadow-lg shadow-blue-200/50 flex items-center justify-center space-x-2 active:scale-[0.98]">
                        <Save size={16}/>
                        <span>Simpan Perubahan</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* Banner Backup ke Excel */}
          <div className="mt-8 bg-gradient-to-r from-emerald-900 to-teal-900 rounded-3xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg border border-emerald-700/40 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-400/10 rounded-full blur-2xl pointer-events-none"></div>
            <div className="relative z-10 flex items-center space-x-4">
              <div className="p-3 bg-white/10 rounded-2xl text-amber-400 shrink-0 border border-white/10">
                <FileSpreadsheet size={24} />
              </div>
              <div>
                <h4 className="text-sm font-black tracking-tight">Cadangan & Ekspor Data Excel (.xlsx)</h4>
                <p className="text-[11px] text-emerald-200/80 mt-0.5">
                  Unduh cadangan database reservasi penyewaan fasilitas ke format Microsoft Excel resmi.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className="relative z-10 bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-emerald-950 font-black text-xs px-5 py-3 rounded-2xl shadow-md transition-all whitespace-nowrap cursor-pointer self-start sm:self-auto"
            >
              Buka Menu Backup Excel &rarr;
            </button>
          </div>

        </div>
      </div>
    );
  };

  if (isAuthChecking) return <div className="h-screen w-full flex items-center justify-center bg-[#F4F7F4] text-emerald-800 font-bold">Memeriksa Akses...</div>;
  
  if (isMigrateRoute) return <MigrateData onNavigate={() => { window.location.href = '/'; }} />;

  if (isPromoRoute) return <PublicPromoForm />;
  if (isSyncRoute) return <SyncPembayaran />;

  if (!adminUser && !isPortalRoute) {
    return (
      <Login 
        onLoginSuccess={(user) => {
          const cleanEmail = String(user?.email || '').trim().toLowerCase();
          if (cleanEmail === 'kp3@ragunanzoo.com' || cleanEmail.startsWith('kp3@')) {
            setActiveApp('fasilitas');
            setActiveTab('portal');
          }
        }} 
      />
    );
  }

  if (!dataLoaded) return <div className="h-screen w-full flex items-center justify-center bg-[#F4F7F4] text-emerald-800 font-bold">Memuat Data Server...</div>;

  if (activeApp === 'dashboard' && adminUser && !isPortalRoute) {
    if (isKp3User) {
      setActiveApp('fasilitas');
      setActiveTab('portal');
      return null;
    }
    return <MainDashboard onNavigate={(appId) => setActiveApp(appId)} onLogout={() => auth.signOut()} />;
  }

  if (activeApp === 'promo' && adminUser && !isPortalRoute) {
    return <PromoDashboard onNavigate={(appId) => setActiveApp(appId)} />;
  }

  if (activeApp === 'dispensasi' && adminUser && !isPortalRoute) {
    return <SuratDispensasi onNavigate={(appId) => setActiveApp(appId)} initialSewaList={sewaList} />;
  }

  if (activeApp === 'kwitansi' && adminUser && !isPortalRoute) {
    return <CetakKwitansi onNavigate={(appId) => setActiveApp(appId)} initialSewaList={sewaList} />;
  }

  if (activeApp === 'laporan' && adminUser && !isPortalRoute) {
    return (
      <div className="min-h-screen bg-[#f8faf9] px-4 sm:px-6 lg:px-10 py-4">
        <LaporanRekapView
          sewaList={sewaList}
          showBackButton={true}
          onBack={() => setActiveApp('dashboard')}
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-[#F4F7F4] font-sans selection:bg-amber-200 selection:text-emerald-900">
      
      {/* NOTIFIKASI TOAST MELAYANG */}
      {toast && (
          <div className="fixed top-6 left-1/2 transform -translate-x-1/2 z-[99999] animate-fade-in-down w-[90%] max-w-sm">
            <div className={`flex items-center px-4 py-3.5 rounded-2xl shadow-xl border ${toast.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-800 border-emerald-700 text-white'}`}>
               {toast.type === 'error' ? <AlertCircle size={20} className="mr-3 text-rose-600 shrink-0"/> : <CheckCircle2 size={20} className="mr-3 text-emerald-400 shrink-0"/>}
               <span className="font-bold text-sm leading-tight flex-1">{toast.msg}</span>
               <button type="button" onClick={() => setToast(null)} className={`ml-3 p-1 rounded-full transition-colors ${toast.type === 'error' ? 'text-rose-400 hover:bg-rose-100 hover:text-rose-600' : 'text-emerald-400 hover:bg-emerald-700 hover:text-white'}`}>
                 <X size={16}/>
               </button>
            </div>
          </div>
      )}

      {/* Form Reservasi Baru (Checkout Modal) */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => {
          if (isSubmittingBooking) return;
          setIsCheckoutOpen(false);
          setIsCustomPicCheckout(false);
        }}
        isSubmittingBooking={isSubmittingBooking}
        selectedDate={selectedDate}
        cartLokasi={cartLokasi}
        setCartLokasi={setCartLokasi}
        formData={formData}
        setFormData={setFormData}
        isCustomPicCheckout={isCustomPicCheckout}
        setIsCustomPicCheckout={setIsCustomPicCheckout}
        picList={picList}
        handleSubmitBooking={handleSubmitBooking}
        formatTanggalIndo={formatTanggalIndo}
        formatTanggalPendek={formatTanggalPendek}
        formatRupiah={formatRupiah}
        getBiayaLokasi={getBiayaLokasi}
      />

      {/* Sidebar Desktop */}
      {!isPortalRoute && (
      <aside className={`hidden ${isDesktopSidebarOpen ? 'lg:flex w-[270px]' : 'lg:hidden w-0'} inset-y-0 left-0 z-30 bg-gradient-to-b from-[#022c22] via-[#041e17] to-[#01140f] border-r border-emerald-800/20 flex-col shadow-2xl relative overflow-hidden transition-all duration-300 flex-shrink-0`}>
        {/* Subtle decorative background elements */}
        <div className="absolute top-0 left-0 w-full h-72 bg-gradient-to-b from-emerald-500/10 to-transparent pointer-events-none"></div>
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-teal-500/5 rounded-full blur-2xl pointer-events-none"></div>
        
        <div className="px-6 py-7 relative z-10">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center p-1.5 shadow-[0_4px_20px_rgba(4,120,87,0.25)] border border-emerald-400/30 relative group cursor-pointer transition-all duration-300 hover:scale-105 hover:rotate-3">
              <div className="absolute inset-0 bg-white/15 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <img src="/logo-ragunan.png" alt="Logo TMR" className="w-full h-full object-contain drop-shadow" />
            </div>
            <button 
              type="button" 
              onClick={() => setIsDesktopSidebarOpen(false)}
              className="hidden lg:flex p-2 text-emerald-300/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              title="Sembunyikan Menu (Burger Menu)"
            >
              <PanelLeftClose size={18} />
            </button>
          </div>
          <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-emerald-100 to-teal-300 tracking-tight">TMR System</h1>
          <p className="text-[9px] font-extrabold text-emerald-400/60 mt-1 tracking-[0.25em] uppercase">Fasilitas Ragunan</p>
        </div>
        
        <nav className="flex-1 px-4 py-2 space-y-1.5 relative z-10 overflow-y-auto hide-scrollbar">
          {sidebarMenuItems.map(item => (
            <button 
              type="button" 
              key={item.id} 
              onClick={() => setActiveTab(item.id)} 
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-2xl text-xs font-bold transition-all duration-300 group relative overflow-hidden ${ 
                activeTab === item.id 
                  ? 'text-white shadow-[0_4px_20px_rgba(4,120,87,0.25)] translate-x-1 border border-emerald-500/20' 
                  : 'text-emerald-300/60 hover:text-white hover:translate-x-1' 
              }`}
            >
              {activeTab === item.id && <div className="absolute inset-0 bg-gradient-to-r from-emerald-600/90 to-teal-700/90 backdrop-blur-md rounded-2xl"></div>}
              {activeTab !== item.id && <div className="absolute inset-0 bg-white/0 group-hover:bg-emerald-950/40 transition-all duration-300 rounded-2xl"></div>}
              <div className={`relative z-10 p-2 rounded-xl transition-all duration-300 ${activeTab === item.id ? 'bg-white/15' : 'bg-emerald-950/50 group-hover:bg-white/10'}`}>
                <item.icon size={18} className={`transition-all duration-300 group-hover:scale-110 ${activeTab === item.id ? 'text-amber-400 drop-shadow-md' : 'text-emerald-400'}`} />
              </div>
              <span className="relative z-10 tracking-wide text-xs">{item.label}</span>
              {activeTab === item.id && <div className="absolute right-3 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-amber-400 rounded-full shadow-[0_0_10px_rgba(251,191,36,0.6)] z-10"></div>}
            </button>
          ))}
        </nav>
        <div className="p-4 relative z-10 border-t border-emerald-800/20 space-y-2">
          {!isKp3User && (
            <button 
              type="button" 
              onClick={() => setActiveApp('dashboard')}
              className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-700/30 hover:border-emerald-600/50 text-emerald-100 hover:text-white rounded-2xl transition-all duration-300 text-xs font-bold group shadow-sm cursor-pointer"
            >
              <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
              <span>Master Menu</span>
            </button>
          )}
          <button 
            type="button" 
            onClick={() => auth.signOut()}
            className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 hover:text-rose-100 rounded-2xl transition-all duration-300 text-xs font-bold group shadow-sm cursor-pointer"
            title="Keluar dari akun"
          >
            <LogOut size={15} />
            <span>Keluar ({isKp3User ? 'KP3' : 'Admin'})</span>
          </button>
        </div>
      </aside>
      )}

      {/* Sidebar Mobile Overlay */}
      {!isPortalRoute && isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={() => setIsMobileMenuOpen(false)}></div>
          <aside className="relative flex-1 max-w-[280px] w-full bg-gradient-to-b from-[#022c22] via-[#041e17] to-[#01140f] h-full flex flex-col shadow-2xl animate-slide-in-left overflow-hidden">
            <button onClick={() => setIsMobileMenuOpen(false)} className="absolute top-5 right-5 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full z-50 transition-colors">
                <X size={18} />
            </button>
            <div className="absolute top-0 left-0 w-full h-72 bg-gradient-to-b from-emerald-500/10 to-transparent pointer-events-none"></div>
            <div className="absolute -top-24 -right-24 w-64 h-64 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none"></div>
            
            <div className="px-6 py-9 relative z-10">
              <div className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-2xl mb-5 flex items-center justify-center p-1.5 shadow-[0_4px_20px_rgba(4,120,87,0.25)] border border-emerald-400/30 relative">
                <img src="/logo-ragunan.png" alt="Logo TMR" className="w-full h-full object-contain drop-shadow" />
              </div>
              <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-emerald-100 to-teal-300 tracking-tight">TMR System</h1>
              <p className="text-[9px] font-extrabold text-emerald-400/60 mt-1 tracking-[0.25em] uppercase">Fasilitas Ragunan</p>
            </div>
            
            <nav className="flex-1 px-4 py-2 space-y-1.5 relative z-10 overflow-y-auto hide-scrollbar">
              {sidebarMenuItems.map(item => (
                <button 
                  type="button" 
                  key={item.id} 
                  onClick={() => { setActiveTab(item.id); setIsMobileMenuOpen(false); }} 
                  className={`w-full flex items-center space-x-3 px-4 py-3 rounded-2xl text-xs font-bold transition-all duration-300 group relative overflow-hidden ${ 
                    activeTab === item.id 
                      ? 'text-white shadow-[0_4px_20px_rgba(4,120,87,0.25)] border border-emerald-500/20' 
                      : 'text-emerald-300/60 hover:text-white' 
                  }`}
                >
                  {activeTab === item.id && <div className="absolute inset-0 bg-gradient-to-r from-emerald-600/90 to-teal-700/90 backdrop-blur-md rounded-2xl"></div>}
                  <div className={`relative z-10 p-2 rounded-xl transition-all duration-300 ${activeTab === item.id ? 'bg-white/15' : 'bg-emerald-950/50 group-hover:bg-white/10'}`}>
                    <item.icon size={18} className={`transition-all duration-300 ${activeTab === item.id ? 'text-amber-400 drop-shadow-md' : 'text-emerald-400'}`} />
                  </div>
                  <span className="relative z-10 tracking-wide text-xs">{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="p-4 relative z-10 border-t border-emerald-800/20 space-y-2">
              {!isKp3User && (
                <button 
                  type="button" 
                  onClick={() => { setActiveApp('dashboard'); setIsMobileMenuOpen(false); }}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-emerald-900/40 border border-emerald-700/30 text-emerald-100 rounded-2xl text-xs font-bold shadow-sm"
                >
                  <ArrowLeft size={16} />
                  <span>Master Menu</span>
                </button>
              )}
              <button 
                type="button" 
                onClick={() => auth.signOut()}
                className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-2xl text-xs font-bold shadow-sm"
              >
                <LogOut size={15} />
                <span>Keluar ({isKp3User ? 'KP3' : 'Admin'})</span>
              </button>
            </div>
          </aside>
        </div>
      )}


      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        <div className="absolute inset-0 opacity-[0.015] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#10b981 1.5px, transparent 1.5px)', backgroundSize: '24px 24px' }}></div>
        <header className="bg-emerald-950 text-white px-4 sm:px-6 py-2.5 flex items-center justify-between z-[45] sticky top-0 border-b border-emerald-900/40 shadow-sm flex-shrink-0">
          <div className="flex items-center space-x-3">
            {!isPortalRoute && (
              <button 
                type="button"
                onClick={toggleSidebar} 
                className="p-1.5 -ml-1 text-emerald-100 hover:text-white hover:bg-emerald-900/60 rounded-xl transition-colors flex items-center gap-2 group cursor-pointer"
                title={isDesktopSidebarOpen ? "Sembunyikan Menu (Burger Menu)" : "Tampilkan Menu (Burger Menu)"}
              >
                <Menu size={20} className="group-hover:scale-105 transition-transform" />
                <span className="text-xs font-bold hidden sm:inline text-emerald-200/90 group-hover:text-white">
                  {isDesktopSidebarOpen ? "Tutup Menu" : "Menu"}
                </span>
              </button>
            )}

            <div className="h-5 w-[1px] bg-emerald-800/60 hidden sm:block"></div>

            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 bg-white/10 rounded-lg flex items-center justify-center p-0.5 shadow-sm border border-emerald-500/20">
                <img src="/logo-ragunan.png" alt="Logo TMR" className="w-full h-full object-contain" />
              </div>
              <span className="font-black text-white text-sm tracking-tight">TMR System</span>
              <span className="hidden md:inline text-[10px] text-emerald-400 font-bold ml-1 uppercase tracking-wider">
                • Fasilitas Ragunan
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {adminUser?.email && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] md:text-[11px] font-bold text-emerald-200/90 bg-emerald-900/60 border border-emerald-700/40 px-2.5 py-1.5 rounded-xl">
                <span className={`w-1.5 h-1.5 rounded-full ${isKp3User ? 'bg-amber-400' : 'bg-emerald-400'}`}></span>
                {isKp3User ? 'Akun KP3' : 'Admin'}: {adminUser.email}
              </span>
            )}
            {!isPortalRoute && !isKp3User && (
              <button 
                type="button"
                onClick={() => setActiveApp('dashboard')} 
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-700/30 rounded-xl text-emerald-100 hover:text-white text-xs font-bold transition-colors cursor-pointer" 
                title="Kembali ke Master Menu"
              >
                <ArrowLeft size={14} />
                <span className="hidden sm:inline">Master Menu</span>
              </button>
            )}
            <button 
              type="button"
              onClick={() => auth.signOut()} 
              className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 rounded-xl text-rose-200 hover:text-white text-xs font-bold transition-colors cursor-pointer" 
              title="Keluar / Logout"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <div className={`flex-1 relative z-10 bg-[#f8faf9] ${activeTab === 'sewa' ? 'p-2 sm:p-3 overflow-hidden flex flex-col' : 'overflow-y-auto px-4 sm:px-6 lg:px-10 pb-20'}`}>
            {!isKp3User && activeTab === 'reservasi' && (
              <div className="max-w-[90rem] mx-auto pb-32 lg:pb-12">
                <div className="sticky top-0 z-[40] bg-[#f8faf9]/80 backdrop-blur-md pt-4 pb-3 mb-6 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 border-b border-emerald-100/50">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center space-x-2 mb-1.5">
                           <CalendarDays size={18} className="text-emerald-600" />
                           <h2 className="text-lg md:text-xl font-bold text-emerald-950 tracking-tight">
                                Reservasi: <span className="text-emerald-800 font-extrabold">{formatTanggalPendek(selectedDate)}</span>
                           </h2>
                        </div>
                        <div className="flex items-center space-x-3 w-full md:w-72">
                          <div className="h-2 flex-1 bg-emerald-100/55 rounded-full overflow-hidden flex border border-emerald-100/20">
                            <div className="h-full bg-gradient-to-r from-emerald-500 to-rose-500 rounded-full transition-all duration-700" style={{ width: `${persentaseSewa}%` }}></div>
                          </div>
                          <span className="text-[10px] font-extrabold text-emerald-800 whitespace-nowrap bg-emerald-100/70 px-2 py-0.5 rounded-full">{persentaseSewa}% Terisi</span>
                        </div>
                      </div>
                      
                      <div className="flex flex-row items-center gap-2.5 w-full md:w-auto overflow-x-auto hide-scrollbar relative z-[60]">
                        <div className="flex bg-emerald-100/30 p-1 rounded-xl shrink-0 border border-emerald-100/50 relative z-[60] backdrop-blur-sm">
                          {['semua', 'pendopo', 'lapangan'].map(t => (
                            <button 
                              type="button" 
                              key={t} 
                              onClick={() => setFilterTipe(t)} 
                              className={`px-3 py-1.5 rounded-lg text-[10px] font-extrabold capitalize transition-all relative z-[60] pointer-events-auto cursor-pointer ${ 
                                filterTipe === t 
                                  ? 'bg-white text-emerald-950 shadow-sm' 
                                  : 'text-emerald-700/60 hover:text-emerald-950' 
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                        <div 
                          onClick={() => {
                            try {
                              if (reservasiDateInputRef.current && typeof reservasiDateInputRef.current.showPicker === 'function') {
                                reservasiDateInputRef.current.showPicker();
                              } else if (reservasiDateInputRef.current) {
                                reservasiDateInputRef.current.focus();
                              }
                            } catch (e) {
                              if (reservasiDateInputRef.current) reservasiDateInputRef.current.focus();
                            }
                          }}
                          className="relative flex items-center justify-center bg-white px-3.5 py-1.5 rounded-xl border border-emerald-200/65 shadow-sm shrink-0 hover:ring-4 ring-emerald-500/10 hover:border-emerald-400 transition-all cursor-pointer z-[60] pointer-events-auto select-none overflow-hidden"
                          title="Klik untuk memilih tanggal reservasi"
                        >
                          <Calendar className="text-emerald-600 mr-1.5 pointer-events-none select-none" size={14} />
                          <span className="text-xs font-bold text-emerald-950 mr-1 pointer-events-none select-none">Pilih Tanggal</span>
                          <input 
                            ref={reservasiDateInputRef}
                            type="date" 
                            value={selectedDate} 
                            onChange={(e) => setSelectedDate(e.target.value)} 
                            onClick={(e) => {
                              e.stopPropagation();
                              try {
                                if (typeof e.target.showPicker === 'function') {
                                  e.target.showPicker();
                                }
                              } catch (err) {}
                            }}
                            className="overlay-date-picker pointer-events-auto" 
                          />
                        </div>
                      </div>
                    </div>
                </div>

                  {/* Tersedia Section */}
                  <div className="mb-8">
                    <h3 className="text-sm font-extrabold text-emerald-950 mb-3 flex items-center">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2"></span> Fasilitas Tersedia
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-3 sm:gap-3.5 relative z-10">
                      {fasilitasTersedia.map(fasilitas => {
                        const { icon: IconComponent, color, bg } = getIconData(fasilitas.tipe);
                        const isTersedia = true;
                        const isDitutup = false;
                        const isLunas = false;
                        const isMenungguVerifikasi = false;
                        const hasBuktiListrik = false;
                        const isLapangan = fasilitas.tipe === 'lapangan';
                        
                        return (
                          <div 
                            key={fasilitas.id} 
                            onClick={(e) => { 
                                e.stopPropagation(); 
                                const isSelected = cartLokasi.some(c => c.id === fasilitas.id);
                                if (isSelected) setCartLokasi(cartLokasi.filter(c => c.id !== fasilitas.id));
                                else setCartLokasi([...cartLokasi, fasilitas]);
                            }}
                            className={`group relative rounded-2xl p-3 sm:p-3.5 flex flex-col justify-between min-h-[112px] sm:min-h-[115px] overflow-hidden cursor-pointer transition-all duration-300 border active:scale-[0.97] ${cartLokasi.some(c => c.id === fasilitas.id) ? 'bg-emerald-50 border-emerald-500 shadow-md ring-2 ring-emerald-500/20' : 'bg-white border-slate-100/80 hover:-translate-y-0.5'} ${!cartLokasi.some(c => c.id === fasilitas.id) && isLapangan ? 'hover:border-emerald-500/50 hover:shadow-[0_12px_24px_-8px_rgba(16,185,129,0.15)]' : ''} ${!cartLokasi.some(c => c.id === fasilitas.id) && !isLapangan ? 'hover:border-amber-500/50 hover:shadow-[0_12px_24px_-8px_rgba(245,158,11,0.15)]' : ''}`}
                          >
                            {/* Decorative background gradients */}
                            <div className={`absolute -bottom-8 -right-8 w-16 h-16 ${isLapangan ? 'bg-emerald-50' : 'bg-amber-50'} rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 -z-10`}></div>
                            
                            <div className="flex items-start justify-between mb-2 pointer-events-none">
                              <div className={`p-1.5 sm:p-2 rounded-xl shadow-sm transition-all duration-300 ${cartLokasi.some(c => c.id === fasilitas.id) ? 'bg-emerald-500 text-white' : (isLapangan ? 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white' : 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white')}`}>
                                <IconComponent size={15} strokeWidth={2.5} />
                              </div>
                              <div className="flex items-center justify-center w-5 h-5">
                                {cartLokasi.some(c => c.id === fasilitas.id) ? (
                                    <CheckCircle2 className="text-emerald-500" size={18} />
                                ) : (
                                    <span className={`inline-flex rounded-full ${isLapangan ? 'w-2.5 h-2.5 bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.15)]' : 'w-2.5 h-2.5 bg-amber-500 shadow-[0_0_0_3px_rgba(245,158,11,0.15)]'}`}></span>
                                )}
                              </div>
                            </div>
    
                            <div className="mt-auto mb-1 pointer-events-none">
                              <h4 className={`text-[11px] leading-tight line-clamp-2 transition-colors duration-300 ${isLapangan ? 'font-bold font-sans text-emerald-800 group-hover:text-emerald-950' : 'font-black font-serif text-amber-900 group-hover:text-amber-950'}`}>{fasilitas.nama}</h4>
                            </div>
    
                            <div className="pointer-events-none w-full">
                                <span className={`text-[8.5px] font-extrabold ${cartLokasi.some(c => c.id === fasilitas.id) ? 'text-emerald-600' : (isLapangan ? 'text-emerald-600 group-hover:text-emerald-700' : 'text-amber-600 group-hover:text-amber-700')} uppercase tracking-widest flex items-center transition-colors`}>
                                  {cartLokasi.some(c => c.id === fasilitas.id) ? 'Terpilih' : 'Pilih'} <ChevronRight size={9} className="ml-0.5 transform group-hover:translate-x-0.5 transition-transform" />
                                </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tersewa Section */}
                  {(listSudahBayar.length > 0 || listBelumBayar.length > 0 || listDitutup.length > 0) && (() => {

                    const renderCard = (fasilitas) => {
                      const { icon: IconComponent, color, bg } = getIconData(fasilitas.tipe);
                      const isDitutup = fasilitas.bookingInfo?.status_pembayaran === 'Ditutup';
                      const isLunas = fasilitas.bookingInfo?.status_pembayaran === 'Sudah Transfer' || fasilitas.bookingInfo?.status_pembayaran === 'Sudah Lunas';
                      const isMenungguVerifikasi = fasilitas.bookingInfo?.status_pembayaran === 'Menunggu Verifikasi';
                      const hasBuktiListrik = fasilitas.bookingInfo?.bukti_transfer_listrik !== null && fasilitas.bookingInfo?.bukti_transfer_listrik !== undefined;
                      const isLapangan = fasilitas.tipe === 'lapangan';
                      
                      return (
                        <div 
                          key={fasilitas.id} 
                          onClick={(e) => { 
                              e.stopPropagation(); 
                              if (fasilitas.bookingInfo) handleOpenDetail(fasilitas.bookingInfo);
                          }}
                          className={`group relative rounded-2xl p-3 sm:p-3.5 flex flex-col justify-between min-h-[112px] sm:min-h-[115px] overflow-hidden cursor-pointer transition-all duration-300 border bg-white active:scale-[0.97] ${isDitutup ? 'bg-slate-50/80 border-slate-200 opacity-60' : 'border-rose-100 hover:border-rose-400/50 hover:shadow-[0_12px_24px_-8px_rgba(239,68,68,0.15)] hover:-translate-y-0.5'}`}
                        >
                          {!isDitutup && <div className="absolute top-0 right-0 w-12 h-12 bg-rose-50/50 rounded-bl-full -z-10 pointer-events-none"></div>}
                          
                          {!isDitutup && isLunas && (
                              <div className="absolute top-0 right-0 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white text-[7px] font-black px-2 py-0.5 rounded-bl-lg shadow-sm z-20 flex items-center pointer-events-none tracking-wide">
                                  <CheckCircle2 size={8} className="mr-0.5"/> LUNAS
                              </div>
                          )}
                          
                          {!isDitutup && isMenungguVerifikasi && (
                              <div className="absolute top-0 right-0 bg-gradient-to-r from-blue-500 to-indigo-600 text-white text-[7px] font-black px-2 py-0.5 rounded-bl-lg shadow-sm z-20 flex items-center animate-pulse pointer-events-none tracking-wide">
                                  <AlertCircle size={8} className="mr-0.5 animate-bounce"/> VERIFIKASI
                              </div>
                          )}

                          {!isDitutup && hasBuktiListrik && (
                              <div className="absolute top-0 left-0 bg-gradient-to-r from-amber-400 to-amber-500 text-white text-[7px] font-black px-2 py-0.5 rounded-br-lg shadow-sm z-20 flex items-center pointer-events-none tracking-wide">
                                  <Zap size={8} className="mr-0.5"/> LISTRIK
                              </div>
                          )}

                          <div className="flex items-start justify-between mb-2 pointer-events-none">
                            <div className={`p-1.5 sm:p-2 rounded-xl shadow-sm transition-all duration-300 ${isDitutup ? 'bg-slate-200 text-slate-500' : 'bg-rose-50 text-rose-500'}`}>
                              <IconComponent size={15} strokeWidth={2.5} />
                            </div>
                            
                            <div className="flex items-center justify-center w-4 h-4">
                              {!isDitutup && <span className="inline-flex rounded-full w-2 h-2 bg-rose-500 animate-ping opacity-75"></span>}
                              {isDitutup && <span className="inline-flex rounded-full w-2 h-2 bg-slate-300"></span>}
                            </div>
                          </div>

                          <div className="mt-auto mb-1 pointer-events-none">
                            <h4 className={`text-[11px] leading-tight line-clamp-2 transition-colors duration-300 ${isDitutup ? 'font-bold text-slate-500' : (isLapangan ? 'font-bold font-sans text-rose-900' : 'font-black font-serif text-amber-950')}`}>{fasilitas.nama}</h4>
                          </div>

                          <div className="pointer-events-none w-full">
                            {isDitutup ? (
                                <span className="text-[8px] font-extrabold text-slate-400 uppercase tracking-widest flex items-center"><Lock size={8} className="mr-0.5"/> Maintenance</span>
                            ) : (
                                <div className="bg-rose-50/40 border border-rose-100/50 rounded-xl p-1.5 mt-0.5 w-full overflow-hidden">
                                    <span className="text-[8.5px] font-extrabold text-rose-900 block truncate">{fasilitas.bookingInfo?.nama_penyewa}</span>
                                    <span className="text-[8px] font-medium text-rose-600/80 block truncate">PIC: {fasilitas.bookingInfo?.pic_rombongan}</span>
                                    {Boolean(fasilitas.bookingInfo?.catatan && fasilitas.bookingInfo.catatan.trim() && fasilitas.bookingInfo.catatan.trim() !== '-') && (
                                      <span className="text-[7.5px] font-black text-amber-950 bg-amber-100/90 border border-amber-300 px-1 py-0.5 rounded block truncate mt-0.5" title={`Catatan: ${fasilitas.bookingInfo.catatan}`}>
                                        ⛺ {fasilitas.bookingInfo.catatan}
                                      </span>
                                    )}
                                </div>
                            )}
                          </div>
                        </div>
                      );
                    };

                    return (
                      <div className="space-y-6">
                        {listSudahBayar.length > 0 && (
                          <div>
                            <h3 className="text-sm font-extrabold text-emerald-950 mb-3 flex items-center">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2"></span> Fasilitas Tersewa (Sudah Bayar / Verifikasi)
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-3 sm:gap-3.5 relative z-10 opacity-90">
                              {listSudahBayar.map(renderCard)}
                            </div>
                          </div>
                        )}

                        {listBelumBayar.length > 0 && (
                          <div>
                            <h3 className="text-sm font-extrabold text-emerald-950 mb-3 flex items-center">
                              <span className="w-2 h-2 rounded-full bg-rose-500 mr-2"></span> Fasilitas Tersewa (Belum Bayar)
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-3 sm:gap-3.5 relative z-10 opacity-90">
                              {listBelumBayar.map(renderCard)}
                            </div>
                          </div>
                        )}

                        {listDitutup.length > 0 && (
                          <div>
                            <h3 className="text-sm font-extrabold text-emerald-950 mb-3 flex items-center">
                              <span className="w-2 h-2 rounded-full bg-slate-500 mr-2"></span> Fasilitas Ditutup (Maintenance)
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-3 sm:gap-3.5 relative z-10 opacity-60">
                              {listDitutup.map(renderCard)}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Kegiatan di Luar Penyewaan Tempat Section (Gambar 4) */}
                  {(listKegiatanSudahBayar.length > 0 || listKegiatanBelumBayar.length > 0) && (() => {
                    const renderKegiatanCard = (kegiatanItem) => {
                      const isLunas = kegiatanItem.status_pembayaran === 'Sudah Transfer' || kegiatanItem.status_pembayaran === 'Sudah Lunas' || kegiatanItem.status_pembayaran === 'Lunas';
                      const isMenungguVerifikasi = kegiatanItem.status_pembayaran === 'Menunggu Verifikasi';
                      const namaKeg = kegiatanItem.kegiatan || kegiatanItem.lokasi_sewa || 'KEGIATAN';

                      return (
                        <div
                          key={kegiatanItem.docId || kegiatanItem.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetail(kegiatanItem);
                          }}
                          className="group relative rounded-2xl p-3 sm:p-3.5 flex flex-col justify-between min-h-[115px] overflow-hidden cursor-pointer transition-all duration-300 border bg-white active:scale-[0.97] border-rose-100 hover:border-rose-400/50 hover:shadow-[0_12px_24px_-8px_rgba(239,68,68,0.15)] hover:-translate-y-0.5"
                        >
                          <div className="absolute top-0 right-0 w-12 h-12 bg-rose-50/50 rounded-bl-full -z-10 pointer-events-none"></div>

                          {isLunas && (
                            <div className="absolute top-0 right-0 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white text-[7px] font-black px-2 py-0.5 rounded-bl-lg shadow-sm z-20 flex items-center pointer-events-none tracking-wide">
                              <CheckCircle2 size={8} className="mr-0.5" /> LUNAS
                            </div>
                          )}

                          {isMenungguVerifikasi && (
                            <div className="absolute top-0 right-0 bg-gradient-to-r from-blue-500 to-indigo-600 text-white text-[7px] font-black px-2 py-0.5 rounded-bl-lg shadow-sm z-20 flex items-center animate-pulse pointer-events-none tracking-wide">
                              <AlertCircle size={8} className="mr-0.5 animate-bounce" /> VERIFIKASI
                            </div>
                          )}

                          <div className="flex items-start justify-between mb-2 pointer-events-none">
                            <div className="p-1.5 sm:p-2 rounded-xl shadow-sm bg-rose-50 text-rose-500">
                              <Film size={15} strokeWidth={2.5} />
                            </div>
                            <div className="flex items-center justify-center w-4 h-4">
                              <span className="inline-flex rounded-full w-2 h-2 bg-rose-500 animate-ping opacity-75"></span>
                            </div>
                          </div>

                          <div className="mt-auto mb-1 pointer-events-none">
                            <h4 className="text-[11px] leading-tight line-clamp-2 font-black font-serif text-amber-950 uppercase">
                              {namaKeg}
                            </h4>
                          </div>

                          <div className="pointer-events-none w-full">
                            <div className="bg-rose-50/40 border border-rose-100/50 rounded-xl p-1.5 mt-0.5 w-full overflow-hidden">
                              <span className="text-[8.5px] font-extrabold text-rose-900 block truncate">
                                {kegiatanItem.nama_penyewa}
                              </span>
                              <span className="text-[8px] font-medium text-rose-600/80 block truncate">
                                PIC: {kegiatanItem.pic_rombongan}
                              </span>
                              {Boolean(kegiatanItem.catatan && kegiatanItem.catatan.trim() && kegiatanItem.catatan.trim() !== '-') && (
                                <span className="text-[7.5px] font-black text-amber-950 bg-amber-100/90 border border-amber-300 px-1 py-0.5 rounded block truncate mt-0.5" title={`Catatan: ${kegiatanItem.catatan}`}>
                                  ⛺ {kegiatanItem.catatan}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    };

                    return (
                      <div className="space-y-6 mt-6 pt-6 border-t border-emerald-100/80">
                        {listKegiatanSudahBayar.length > 0 && (
                          <div>
                            <h3 className="text-sm font-extrabold text-emerald-950 mb-3 flex items-center">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2"></span> Kegiatan Lainnya / Non-Tempat (Sudah Bayar / Verifikasi)
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-3 sm:gap-3.5 relative z-10 opacity-90">
                              {listKegiatanSudahBayar.map(renderKegiatanCard)}
                            </div>
                          </div>
                        )}

                        {listKegiatanBelumBayar.length > 0 && (
                          <div>
                            <h3 className="text-sm font-extrabold text-emerald-950 mb-3 flex items-center">
                              <span className="w-2 h-2 rounded-full bg-rose-500 mr-2"></span> Kegiatan Lainnya / Non-Tempat (Belum Bayar)
                            </h3>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7 gap-3 sm:gap-3.5 relative z-10 opacity-90">
                              {listKegiatanBelumBayar.map(renderKegiatanCard)}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
              </div>
            )}
            
            {/* FLOATING CART BUTTON */}
            {cartLokasi.length > 0 && !isCheckoutOpen && activeTab === 'reservasi' && (
                <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] sm:bottom-24 lg:bottom-10 right-4 sm:right-6 lg:right-10 z-[56] animate-fade-in-up">
                    <button 
                        onClick={() => setIsCheckoutOpen(true)}
                        className="bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white px-4 sm:px-6 py-3 sm:py-4 rounded-full shadow-[0_12px_28px_-4px_rgba(4,120,87,0.5)] flex items-center space-x-3 sm:space-x-4 transition-all duration-300 hover:scale-105 active:scale-95 border-2 border-white/30 hover:border-white/50 group"
                    >
                        <div className="relative">
                            <ShoppingCart size={22} className="sm:w-6 sm:h-6 group-hover:animate-bounce" />
                            <span className="absolute -top-2.5 -right-2.5 bg-amber-500 text-white text-[11px] font-black w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center rounded-full border-2 border-white shadow-sm ring-2 ring-emerald-600">
                                {cartLokasi.length}
                            </span>
                        </div>
                        <div className="flex flex-col items-start border-l border-white/20 pl-3 sm:pl-4">
                            <span className="text-[10px] font-bold text-emerald-100 uppercase tracking-widest mb-0.5 opacity-90">Checkout Sekarang</span>
                            <span className="text-xs sm:text-sm font-black leading-none">{cartLokasi.length} Fasilitas Terpilih</span>
                        </div>
                    </button>
                </div>
            )}

            {!isKp3User && activeTab === 'sewa' && (
              <div className="w-full h-full flex flex-col flex-1 overflow-hidden min-h-[500px]">
                <div className="flex flex-col md:flex-row gap-3 h-full flex-1 overflow-hidden">
                   {/* Left Date Column - Compact AppSheet Style */}
                   <div className="w-full md:w-56 lg:w-60 flex-shrink-0 bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col h-full overflow-hidden max-h-[220px] md:max-h-full">
                      {/* Top search & All header */}
                      <div className="p-2.5 border-b border-slate-100 bg-slate-50/70 space-y-2 flex-shrink-0">
                         {/* Search Tanggal */}
                         <div className="relative">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                               type="text"
                               placeholder="Cari tanggal..."
                               value={sidebarDateSearch}
                               onChange={e => setSidebarDateSearch(e.target.value)}
                               className="w-full bg-white border border-slate-200 rounded-lg pl-7 pr-6 py-1 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-emerald-600 transition-colors"
                            />
                            {sidebarDateSearch && (
                               <button 
                                  onClick={() => setSidebarDateSearch('')} 
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                               >
                                  <X size={11} />
                               </button>
                            )}
                         </div>

                         {/* All option */}
                         <button
                            type="button"
                            onClick={() => setFilterDateSewa('')}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                               !filterDateSewa 
                                 ? 'bg-emerald-100 text-emerald-950 font-black ring-1 ring-emerald-300 shadow-xs' 
                                 : 'text-slate-700 hover:bg-slate-100'
                            }`}
                         >
                            <span className="flex items-center gap-1.5">
                               <Calendar size={13} className={!filterDateSewa ? 'text-emerald-700' : 'text-slate-400'} />
                               <span>All</span>
                            </span>
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                               !filterDateSewa ? 'bg-emerald-200 text-emerald-900' : 'bg-slate-200/70 text-slate-600'
                            }`}>
                               {availableDatesList.total}
                            </span>
                         </button>
                      </div>

                      {/* List Tanggal Compact */}
                      <div className="overflow-y-auto flex-1 p-1.5 space-y-1 custom-scrollbar">
                         {filteredSidebarDates.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400 font-medium">
                               Tidak ada tanggal sesuai.
                            </div>
                         ) : (
                            filteredSidebarDates.map(d => {
                               const isSelected = filterDateSewa === d.date;
                               return (
                                  <button
                                     type="button"
                                     key={d.date}
                                     onClick={() => setFilterDateSewa(d.date)}
                                     className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-between group cursor-pointer ${
                                        isSelected 
                                          ? 'bg-emerald-100 ring-1 ring-emerald-300 shadow-xs' 
                                          : 'text-slate-700 hover:bg-slate-100'
                                     }`}
                                  >
                                     <div className="flex items-center gap-1.5 min-w-0 pr-1">
                                        <span className={`text-xs font-black whitespace-nowrap ${getMonthColorClass(d.date)}`}>
                                           {formatAppSheetDate(d.date)}
                                        </span>
                                        <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md whitespace-nowrap ${
                                           d.isWeekend 
                                             ? 'bg-amber-100 text-amber-800' 
                                             : isSelected 
                                               ? 'bg-emerald-200/90 text-emerald-950 font-black' 
                                               : 'bg-slate-100 text-slate-600'
                                        }`}>
                                           {d.hari}
                                        </span>
                                     </div>

                                     <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full flex-shrink-0 ${
                                        isSelected 
                                          ? 'bg-emerald-200 text-emerald-950 ring-1 ring-emerald-300' 
                                          : d.belumCount > 0 
                                            ? 'bg-rose-100 text-rose-700' 
                                            : 'bg-slate-200/70 text-slate-600'
                                     }`}>
                                        {d.count}
                                     </span>
                                  </button>
                               );
                            })
                         )}
                      </div>
                   </div>

                   {/* Right Area: Unified Data Table (AppSheet / Gambar 2 style) */}
                   <div className="flex-1 bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col h-full overflow-hidden min-h-[400px]">
                      {(() => {
                         const { targetDateNorm, totalCount, belumBayarCount, sudahBayarCount, dataFiltered } = sewaTableData;

                         return (
                            <>
                               {/* Top Bar Header (Gambar 2 Style) */}
                               <div className="px-4 py-2.5 border-b border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 flex-shrink-0">
                                  {/* Left: Title & Subtitle */}
                                  <div className="flex items-center gap-3">
                                     <div>
                                        <h2 className="text-xs sm:text-sm font-black text-slate-800 tracking-wider uppercase flex items-center gap-1.5">
                                           <span>DATA PENYEWA</span>
                                           <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full lowercase">
                                              {dataFiltered.length} data
                                           </span>
                                            {sewaSortField && (
                                                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full shadow-xs">
                                                   <span>Urut: <strong className="font-extrabold">{
                                                      sewaSortField === 'tanggal_booking' ? 'Tgl Pemesanan' :
                                                      sewaSortField === 'tanggal_sewa' ? 'Tgl Sewa' :
                                                      sewaSortField === 'lokasi_sewa' ? 'Fasilitas' :
                                                      sewaSortField === 'nama_penyewa' ? 'Nama' :
                                                      sewaSortField === 'total_biaya' ? 'Biaya' :
                                                      sewaSortField === 'luas_lahan' ? 'Luas' :
                                                      sewaSortField === 'status_pembayaran' ? 'Status' :
                                                      sewaSortField === 'keterangan' ? 'Catatan / Ket' :
                                                      sewaSortField === 'pic' ? 'PIC' : sewaSortField
                                                   }</strong> ({
                                                      sewaSortField === 'tanggal_booking' ? (sewaSortDirection === 'desc' ? 'Terbaru' : 'Terlama') :
                                                      sewaSortField === 'tanggal_sewa' ? (sewaSortDirection === 'asc' ? 'Terdekat' : 'Terjauh') :
                                                      sewaSortField === 'total_biaya' || sewaSortField === 'luas_lahan' ? (sewaSortDirection === 'asc' ? 'Terkecil' : 'Terbesar') :
                                                      (sewaSortDirection === 'asc' ? 'A-Z' : 'Z-A')
                                                   })</span>
                                                   <button type="button" onClick={() => setSewaSortField(null)} className="hover:text-rose-600 font-black ml-0.5 cursor-pointer text-xs leading-none" title="Reset urutan ke semula">×</button>
                                                </span>
                                              )}
                                        </h2>
                                        <p className="text-[11px] text-slate-500 font-semibold truncate max-w-xs sm:max-w-md">
                                           {filterDateSewa ? formatTanggalIndo(filterDateSewa) : 'Semua Jadwal Mendatang'}
                                        </p>
                                     </div>

                                     {/* Filter Tabs */}
                                     <div className="hidden lg:flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                                        <button
                                           type="button"
                                           onClick={() => setFilterStatusSewa('Semua')}
                                           className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                              filterStatusSewa === 'Semua' 
                                                ? 'bg-white text-emerald-950 font-black shadow-xs' 
                                                : 'text-slate-600 hover:text-slate-900'
                                           }`}
                                        >
                                           Semua ({totalCount})
                                        </button>
                                        <button
                                           type="button"
                                           onClick={() => setFilterStatusSewa('Belum Bayar')}
                                           className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                              filterStatusSewa === 'Belum Bayar' 
                                                ? 'bg-rose-500 text-white font-black shadow-xs' 
                                                : 'text-slate-600 hover:text-rose-700'
                                           }`}
                                        >
                                           <span className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block"></span>
                                           Belum Bayar ({belumBayarCount})
                                        </button>
                                        <button
                                           type="button"
                                           onClick={() => setFilterStatusSewa('Sudah Bayar')}
                                           className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                                              filterStatusSewa === 'Sudah Bayar' 
                                                ? 'bg-emerald-600 text-white font-black shadow-xs' 
                                                : 'text-slate-600 hover:text-emerald-800'
                                           }`}
                                        >
                                           <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                                           Lunas ({sudahBayarCount})
                                        </button>
                                     </div>
                                  </div>

                                  {/* Right: Search & Green + INPUT DATA Button */}
                                  <div className="flex items-center gap-2">
                                     <div className="relative w-full sm:w-56 md:w-64">
                                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                           type="text"
                                           placeholder="Search DATA PENYEWA..."
                                           value={sewaSearchQuery}
                                           onChange={e => setSewaSearchQuery(e.target.value)}
                                           className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-7 py-1.5 text-xs text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:border-emerald-600 transition-all"
                                        />
                                        {sewaSearchQuery && (
                                           <button 
                                              onClick={() => setSewaSearchQuery('')} 
                                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                           >
                                              <X size={12} />
                                           </button>
                                        )}
                                     </div>

                                     {/* Green + INPUT DATA Button (Gambar 2) */}
                                     <button
                                        type="button"
                                        onClick={() => {
                                           if (filterDateSewa) setSelectedDate(filterDateSewa);
                                           setActiveTab('reservasi');
                                        }}
                                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1 whitespace-nowrap active:scale-95 cursor-pointer"
                                        title="Tambah Reservasi / Input Data"
                                     >
                                        <Plus size={14} />
                                        <span className="tracking-wide uppercase">+ INPUT DATA</span>
                                     </button>
                                  </div>
                               </div>

                               {/* Mobile Filter Tabs if screen is small */}
                               <div className="flex lg:hidden px-4 py-1.5 bg-slate-50 border-b border-slate-200 items-center gap-1 overflow-x-auto">
                                  <button
                                     type="button"
                                     onClick={() => setFilterStatusSewa('Semua')}
                                     className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${filterStatusSewa === 'Semua' ? 'bg-white text-emerald-950 font-black shadow-xs' : 'text-slate-600'}`}
                                  >
                                     Semua ({totalCount})
                                  </button>
                                  <button
                                     type="button"
                                     onClick={() => setFilterStatusSewa('Belum Bayar')}
                                     className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${filterStatusSewa === 'Belum Bayar' ? 'bg-rose-500 text-white font-black' : 'text-slate-600'}`}
                                  >
                                     Belum Bayar ({belumBayarCount})
                                  </button>
                                  <button
                                     type="button"
                                     onClick={() => setFilterStatusSewa('Sudah Bayar')}
                                     className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${filterStatusSewa === 'Sudah Bayar' ? 'bg-emerald-600 text-white font-black' : 'text-slate-600'}`}
                                  >
                                     Lunas ({sudahBayarCount})
                                  </button>
                               </div>

                               {/* High Density Table Body (Gambar 2 Layout) */}
                               <div className="flex-1 overflow-x-auto overflow-y-auto custom-scrollbar">
                                  {dataFiltered.length === 0 ? (
                                     <div className="flex flex-col items-center justify-center py-20 text-center px-4">
                                        <div className="p-3 bg-emerald-50 rounded-full mb-2 text-emerald-600">
                                           <Users size={32} className="stroke-[1.5]" />
                                        </div>
                                        <p className="font-extrabold text-xs text-slate-800">
                                           {sewaSearchQuery ? `Tidak ada hasil untuk "${sewaSearchQuery}"` : filterDateSewa ? `Tidak ada data sewa pada ${formatTanggalIndo(filterDateSewa)}` : 'Tidak ada data sewa.'}
                                        </p>
                                        <p className="text-[11px] text-slate-400 mt-0.5">Pilih tanggal lain atau bersihkan kata kunci pencarian.</p>
                                     </div>
                                  ) : (
                                     <table key={targetDateNorm || 'all'} className="min-w-full border-collapse text-left text-xs whitespace-nowrap">
                                        <thead className="sticky top-0 bg-slate-100/95 backdrop-blur-sm border-b border-slate-200 z-10 text-[11px] font-black text-slate-600 uppercase tracking-wider select-none">
                                            <tr>
                                               <th className="py-2.5 px-3 text-center w-14">Aksi</th>
                                               {[
                                                  { key: 'lokasi_sewa', label: 'Fasilitas', align: 'left' },
                                                  { key: 'luas_lahan', label: 'Luas Laha..', align: 'center' },
                                                  { key: 'status_pembayaran', label: 'Status Pembayar..', align: 'left' },
                                                  { key: 'hari', label: 'Hari', align: 'left' },
                                                  { key: 'nama_penyewa', label: 'Nama Penyewa', align: 'left' },
                                                  { key: 'keterangan', label: 'Keterangan / Catatan', align: 'left' },
                                                  { key: 'tanggal_sewa', label: 'Tanggal Penyewaan', align: 'left' },
                                                  { key: 'no_hp_penyewa', label: 'No.HP Penyewa', align: 'left' },
                                                  { key: 'tanggal_booking', label: 'Tanggal Pemesanan..', align: 'left' },
                                                  { key: 'pic', label: 'PIC', align: 'left' },
                                                  { key: 'total_biaya', label: 'Biaya', align: 'right' }
                                               ].map(col => {
                                                  const isSorted = sewaSortField === col.key;
                                                  return (
                                                     <th 
                                                        key={col.key}
                                                        onClick={() => handleToggleSewaSort(col.key)}
                                                        className={`py-2.5 px-3 cursor-pointer transition-colors group hover:bg-slate-200/80 ${col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left'} ${isSorted ? 'bg-emerald-100/80 text-emerald-950 font-black' : ''}`}
                                                        title={`Klik untuk mengurutkan (sort) berdasarkan ${col.label}`}
                                                     >
                                                        <div className={`inline-flex items-center gap-1.5 ${col.align === 'center' ? 'justify-center' : col.align === 'right' ? 'justify-end' : 'justify-start'}`}>
                                                           <span>{col.label}</span>
                                                           {isSorted ? (
                                                              sewaSortDirection === 'asc' ? (
                                                                 <ArrowUp size={11} className="text-emerald-700 stroke-[2.5] shrink-0" />
                                                              ) : (
                                                                 <ArrowDown size={11} className="text-emerald-700 stroke-[2.5] shrink-0" />
                                                              )
                                                           ) : (
                                                              <ArrowUpDown size={10} className="text-slate-400 opacity-30 group-hover:opacity-100 transition-opacity shrink-0" />
                                                           )}
                                                        </div>
                                                     </th>
                                                  );
                                               })}
                                            </tr>
                                         </thead>
                                        <tbody key={targetDateNorm || 'all'} className="divide-y divide-slate-100 text-slate-700">
                                           {dataFiltered.map((item, idx) => {
                                              const locInfo = masterLokasiMap.get(item.lokasi_sewa) || masterLokasi.find(l => l.nama === item.lokasi_sewa);
                                              const isLapangan = locInfo?.tipe === 'lapangan' || (item.lokasi_sewa && String(item.lokasi_sewa).toUpperCase().includes('LAP')) || (item.lokasi_sewa && String(item.lokasi_sewa).toLowerCase().includes('lapangan'));
                                              const isPaid = ['Sudah Transfer', 'Lunas', 'Sudah Lunas'].includes(item.status_pembayaran);
                                              const isPending = item.status_pembayaran === 'Menunggu Verifikasi';

                                              return (
                                                 <tr 
                                                    key={item.docId || item.id || `${item.id_sewa || 'item'}_${idx}`} 
                                                    onClick={() => handleOpenDetail(item)}
                                                    className="even:bg-slate-50/40 hover:bg-emerald-50/50 cursor-pointer transition-colors group"
                                                 >
                                                    {/* Column 1: Aksi Icons */}
                                                    <td className="py-2 px-3 text-center" onClick={e => e.stopPropagation()}>
                                                       <div className="flex items-center justify-center gap-1.5 text-slate-400">
                                                          <button 
                                                             type="button"
                                                             onClick={() => handleOpenDetail(item)}
                                                             className="p-1 hover:text-emerald-700 hover:bg-emerald-100/50 rounded transition-all cursor-pointer"
                                                             title="Detail"
                                                          >
                                                             <Eye size={13} />
                                                          </button>
                                                          {item.status_pembayaran === 'Belum Transfer' && (
                                                             <button 
                                                                type="button"
                                                                onClick={(e) => { e.stopPropagation(); handleKirimWAReminder(item); }}
                                                                className="p-1 text-amber-600 hover:text-amber-800 hover:bg-amber-100/80 rounded transition-all cursor-pointer"
                                                                title="Kirim Reminder WA (H-1)"
                                                             >
                                                                <Bell size={13} />
                                                             </button>
                                                          )}
                                                          <button 
                                                             type="button"
                                                             onClick={() => {
                                                                handleOpenDetail(item);
                                                             }}
                                                             className="p-1 hover:text-slate-800 hover:bg-slate-200/60 rounded transition-all cursor-pointer"
                                                             title="Kwitansi"
                                                          >
                                                             <Printer size={13} />
                                                          </button>
                                                          {item.bukti_transfer && (
                                                             <span title="Ada Bukti Transfer" className="text-blue-500">
                                                                <Image size={13} />
                                                             </span>
                                                          )}
                                                       </div>
                                                    </td>

                                                    {/* Column 2: Fasilitas (Lapangan = Hijau, Pendopo = Hitam) */}
                                                    <td className="py-2 px-3">
                                                       {item.lokasi_sewa && item.lokasi_sewa.includes(',') ? (
                                                          <div className="flex flex-col gap-1">
                                                             {item.lokasi_sewa.split(',').map((part, pIdx) => {
                                                                const trimmed = part.trim();
                                                                const subInfo = masterLokasiMap.get(trimmed) || masterLokasi.find(l => l.nama === trimmed);
                                                                const subIsLap = subInfo?.tipe === 'lapangan' || String(trimmed).toUpperCase().includes('LAP') || String(trimmed).toLowerCase().includes('lapangan');
                                                                return (
                                                                   <div key={pIdx} className="flex items-center gap-1.5">
                                                                      {subIsLap ? (
                                                                         <TreePine size={13} className="text-emerald-600 flex-shrink-0" />
                                                                      ) : (
                                                                         <Tent size={13} className="text-blue-600 flex-shrink-0" />
                                                                      )}
                                                                      <span className={`font-bold transition-colors ${subIsLap ? 'text-emerald-600 group-hover:text-emerald-700' : 'text-slate-900 group-hover:text-black'}`}>
                                                                         {trimmed}
                                                                      </span>
                                                                   </div>
                                                                );
                                                             })}
                                                          </div>
                                                       ) : (
                                                          <div className="flex items-center gap-1.5">
                                                             {isLapangan ? (
                                                                <TreePine size={13} className="text-emerald-600 flex-shrink-0" />
                                                             ) : (
                                                                <Tent size={13} className="text-blue-600 flex-shrink-0" />
                                                             )}
                                                             <span className={`font-bold transition-colors ${isLapangan ? 'text-emerald-600 group-hover:text-emerald-700' : 'text-slate-900 group-hover:text-black'}`}>
                                                                {item.lokasi_sewa}
                                                             </span>
                                                          </div>
                                                       )}
                                                    </td>

                                                    {/* Column 3: Luas Lahan */}
                                                    <td className="py-2 px-3 text-center font-medium text-slate-700">
                                                       {item.luas_lahan ? `${item.luas_lahan}` : '-'}
                                                    </td>

                                                    {/* Column 4: Status Pembayaran */}
                                                    <td className="py-2 px-3">
                                                       {isPaid ? (
                                                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                                                             <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                                                             LUNAS
                                                          </span>
                                                       ) : isPending ? (
                                                          <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                                                             <span className="w-2 h-2 rounded-full bg-amber-500 inline-block animate-pulse"></span>
                                                             Verifikasi
                                                          </span>
                                                       ) : (
                                                          <span className="inline-flex items-center gap-1 font-bold text-rose-600">
                                                             <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                                                             Belum Bayar
                                                          </span>
                                                       )}
                                                    </td>

                                                    {/* Column 5: Hari */}
                                                    <td className="py-2 px-3 font-semibold text-slate-700 uppercase">
                                                       {formatAppSheetDay(item.tanggal_sewa)}
                                                    </td>

                                                    {/* Column 6: Nama Penyewa */}
                                                    <td className="py-2 px-3 font-bold text-slate-900">
                                                       {item.nama_penyewa}
                                                    </td>

                                                    {/* Column 7: Keterangan & Catatan Tambahan (Tenda, Kursi, dll) */}
                                                    <td className="py-2 px-3 max-w-[220px]">
                                                       {(() => {
                                                          const cleanCatatan = (item.catatan || '').trim();
                                                          const cleanKeterangan = (item.keterangan || '').trim();
                                                          const hasCatatan = cleanCatatan !== '' && cleanCatatan !== '-';
                                                          const hasKeterangan = cleanKeterangan !== '' && cleanKeterangan !== '-';

                                                          if (!hasCatatan && !hasKeterangan) {
                                                             return <span className="text-slate-400 font-medium">-</span>;
                                                          }

                                                          const tooltipText = [
                                                             hasCatatan ? `Catatan Sewa: ${cleanCatatan}` : '',
                                                             hasKeterangan && cleanKeterangan !== cleanCatatan ? `Keterangan: ${cleanKeterangan}` : ''
                                                          ].filter(Boolean).join('\n');

                                                          return (
                                                             <div className="flex flex-col gap-1 items-start max-w-[220px]" title={tooltipText}>
                                                                {hasCatatan && (
                                                                   <span className="inline-flex items-center gap-1 font-extrabold text-[10.5px] text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-lg shadow-2xs max-w-full transition-colors">
                                                                      <span className="text-amber-600 font-black text-xs shrink-0">⛺</span>
                                                                      <span className="truncate" title={cleanCatatan}>{cleanCatatan}</span>
                                                                   </span>
                                                                )}
                                                                {hasKeterangan && cleanKeterangan !== cleanCatatan && (
                                                                   <span 
                                                                      className={`max-w-full truncate ${hasCatatan ? 'text-slate-500 font-semibold text-[10px] pl-0.5' : 'text-slate-700 font-bold text-xs'}`}
                                                                      title={cleanKeterangan}
                                                                   >
                                                                      {cleanKeterangan}
                                                                   </span>
                                                                )}
                                                             </div>
                                                          );
                                                       })()}
                                                    </td>

                                                    {/* Column 8: Tanggal Penyewaan */}
                                                    <td className={`py-2 px-3 font-bold ${getMonthColorClass(item.tanggal_sewa)}`}>
                                                       {formatAppSheetDate(item.tanggal_sewa)}
                                                    </td>

                                                    {/* Column 9: No.HP Penyewa */}
                                                    <td className="py-2 px-3 font-mono text-slate-700">
                                                       {item.no_hp_penyewa || '-'}
                                                    </td>

                                                    {/* Column 10: Tanggal Pemesanan */}
                                                    <td className="py-2 px-3 text-slate-500" title={formatBookingDateDetail(item.tanggal_booking)}>
                                                       {formatBookingDateShort(item.tanggal_booking)}
                                                    </td>

                                                    {/* Column 11: PIC */}
                                                    <td className="py-2 px-3 font-semibold text-slate-700 uppercase">
                                                       {item.pic_kantor && item.pic_kantor !== '-' ? item.pic_kantor : (item.pic_rombongan || '-')}
                                                    </td>

                                                    {/* Column 12: Biaya */}
                                                    <td className="py-2 px-3 font-mono font-bold text-slate-900 text-right">
                                                       {new Intl.NumberFormat('id-ID').format(item.total_biaya || 0)}
                                                    </td>
                                                 </tr>
                                              );
                                           })}
                                        </tbody>
                                     </table>
                                  )}
                               </div>
                            </>
                         );
                      })()}
                   </div>
                </div>
              </div>
            )}

            {!isKp3User && activeTab === 'pembayaran' && (
              <div className="space-y-6 max-w-[90rem] mx-auto pb-32 lg:pb-12 animate-slide-in-right">
                <div className="sticky top-0 z-[40] bg-slate-50/80 backdrop-blur-lg pt-4 sm:pt-5 lg:pt-8 pb-4 mb-4 -mx-4 px-4 sm:-mx-5 sm:px-5 lg:-mx-8 lg:px-8 border-b border-emerald-900/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                      <h2 className="text-xl md:text-2xl font-black text-emerald-950 tracking-tight">Verifikasi & Mutasi Bank</h2>
                      <p className="text-xs font-semibold text-emerald-600/80 mt-1 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
                        Dikelompokkan berdasarkan <b className="font-extrabold uppercase text-amber-600">Tanggal Transfer Rekening</b>
                      </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch gap-3 w-full sm:w-auto">
                      <div className="flex bg-emerald-950/5 p-1 rounded-xl w-full sm:w-auto border border-emerald-900/10">
                         <button onClick={() => setPembayaranViewMode('list')} className={`flex items-center justify-center flex-1 sm:flex-none px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${ pembayaranViewMode === 'list' ? 'bg-white text-emerald-900 shadow-sm border border-emerald-900/5 font-extrabold' : 'text-emerald-850/70 hover:text-emerald-950 hover:bg-emerald-900/5' }`}><List size={14} className="mr-1.5" /> Daftar</button>
                         <button onClick={() => setPembayaranViewMode('calendar')} className={`flex items-center justify-center flex-1 sm:flex-none px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${ pembayaranViewMode === 'calendar' ? 'bg-white text-emerald-900 shadow-sm border border-emerald-900/5 font-extrabold' : 'text-emerald-850/70 hover:text-emerald-950 hover:bg-emerald-900/5' }`}><LayoutGrid size={14} className="mr-1.5" /> Kalender</button>
                      </div>
                      <div className="flex items-center gap-2">
                          <div 
                              onClick={() => {
                                try {
                                  if (pembayaranDateInputRef.current && typeof pembayaranDateInputRef.current.showPicker === 'function') {
                                    pembayaranDateInputRef.current.showPicker();
                                  } else if (pembayaranDateInputRef.current) {
                                    pembayaranDateInputRef.current.focus();
                                  }
                                } catch (e) {
                                  if (pembayaranDateInputRef.current) pembayaranDateInputRef.current.focus();
                                }
                              }}
                              className="relative flex items-center bg-white px-4 py-2.5 rounded-xl border border-emerald-900/10 shadow-sm hover:shadow hover:border-emerald-300 transition-all cursor-pointer select-none overflow-hidden"
                              title="Klik untuk filter tanggal mutasi pembayaran"
                          >
                              <Wallet className="text-amber-500 mr-2 pointer-events-none select-none" size={16} />
                              <span className="text-emerald-950 font-bold text-sm w-full text-left whitespace-nowrap pointer-events-none select-none">{filterDatePembayaran ? formatTanggalPendek(filterDatePembayaran) : 'Semua Mutasi'}</span>
                              <input 
                                ref={pembayaranDateInputRef}
                                type="date" 
                                value={filterDatePembayaran} 
                                onChange={(e) => setFilterDatePembayaran(e.target.value)} 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  try {
                                    if (typeof e.target.showPicker === 'function') {
                                      e.target.showPicker();
                                    }
                                  } catch (err) {}
                                }}
                                className="overlay-date-picker pointer-events-auto" 
                              />
                          </div>
                          {filterDatePembayaran && <button onClick={() => setFilterDatePembayaran('')} className="bg-rose-50 hover:bg-rose-100 text-rose-600 p-2.5 rounded-xl transition-colors border border-rose-100 shadow-sm"><X size={20} /></button>}
                      </div>
                  </div>
                </div>

                {pembayaranViewMode === 'list' && (
                    <>
                    {groupedPembayaran.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 text-emerald-950/30 bg-white rounded-3xl border border-emerald-900/5 shadow-sm"><CreditCard size={48} className="mb-4 text-emerald-950/20" /><p className="font-extrabold text-sm text-emerald-950/50">Belum ada data transfer yang masuk.</p></div>
                    ) : (
                        groupedPembayaran.slice(0, pembayaranDisplayLimit).map(group => {
                            const totalNominalGroup = group.data.reduce((sum, item) => sum + (item._nominalMutasi !== undefined ? item._nominalMutasi : (item.total_biaya || 0)), 0);

                            return (
                            <div key={group.date} className="mb-10 relative pl-4 sm:pl-0">
                                <div className="absolute left-6 top-8 bottom-0 w-0.5 bg-gradient-to-b from-emerald-500/30 to-emerald-500/5 -z-10"></div>
                                <div className="flex items-center mb-6">
                                    <div className="w-12 h-12 bg-white rounded-2xl border border-emerald-900/10 shadow-sm flex items-center justify-center z-10 glow-emerald-pulse">
                                        <div className="w-9 h-9 bg-gradient-to-br from-amber-400 to-amber-500 text-white rounded-xl flex items-center justify-center shadow-md"><Wallet size={16} className="stroke-[2.5]"/></div>
                                    </div>
                                    <div className="ml-4 flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <h3 className="font-black text-emerald-950 text-base md:text-lg tracking-wide">{formatTanggalIndo(group.date)}</h3>
                                            <p className="text-xs font-semibold text-emerald-700/80 mt-0.5">Total Mutasi Masuk: <span className="text-amber-600 font-extrabold text-sm">{formatRupiah(totalNominalGroup)}</span></p>
                                        </div>
                                        <span className="bg-emerald-950/5 border border-emerald-900/10 text-emerald-900 text-xs px-3.5 py-1.5 rounded-full font-bold w-max shadow-sm text-center shrink-0">
                                            {group.data.length} Transaksi
                                        </span>
                                    </div>
                                </div>
                                
                                <div className="ml-2 sm:ml-12">
                                    <div className="bg-white rounded-3xl border border-emerald-900/5 overflow-hidden shadow-md shadow-emerald-950/[0.02]">
                                      <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm whitespace-nowrap">
                                          <thead className="bg-emerald-950/5 border-b border-emerald-900/10 text-emerald-900 uppercase text-[10px] font-extrabold tracking-widest">
                                            <tr>
                                              <th className="px-6 py-4">ID Transaksi</th>
                                              <th className="px-6 py-4">Penyewa (Lokasi)</th>
                                              <th className="px-6 py-4">Rincian Nominal</th>
                                              <th className="px-6 py-4">Status Verifikasi</th>
                                              <th className="px-6 py-4 text-center">Aksi</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-emerald-900/5 text-xs">
                                            {group.data.map((item, idx) => {
                                              const locInfo = masterLokasiMap.get(item.lokasi_sewa) || masterLokasi.find(l => l.nama === item.lokasi_sewa);
                                              const isLapangan = locInfo?.tipe === 'lapangan' || (item.lokasi_sewa && item.lokasi_sewa.includes('LAP'));
                                              const displayNominal = item._nominalMutasi !== undefined ? item._nominalMutasi : item.total_biaya;
                                              return (
                                              <tr key={idx} className="hover:bg-slate-50/50 transition-all duration-200 group/row">
                                                <td className="px-6 py-4.5 font-black text-emerald-950 group-hover/row:text-emerald-700 transition-colors">
                                                  {item.id_sewa}
                                                </td>
                                                <td className="px-6 py-4.5">
                                                    <p className="font-extrabold text-emerald-950 text-sm">{item.nama_penyewa}</p>
                                                    <p className={`text-[10px] font-bold tracking-wide mt-0.5 flex items-center gap-1 ${isLapangan ? 'text-emerald-700' : 'text-amber-700'}`}>
                                                      <span className={`w-1.5 h-1.5 rounded-full ${isLapangan ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                                                      {item.lokasi_sewa}
                                                    </p>
                                                </td>
                                                <td className="px-6 py-4.5">
                                                    <p className="font-black text-emerald-800 text-sm">{formatRupiah(displayNominal)}</p>
                                                    {item._isListrikRow ? (
                                                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 font-extrabold text-[9px] mt-1 shadow-sm">
                                                          <Zap size={8} className="mr-0.5 text-amber-600 fill-amber-500" /> Pembayaran Listrik
                                                      </span>
                                                    ) : (
                                                      item.listrik_tambahan && !item._hasSeparateListrik && (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/50 font-extrabold text-[9px] mt-1 shadow-sm">
                                                            <Zap size={8} className="mr-0.5 text-amber-500 fill-amber-500" /> +Listrik
                                                        </span>
                                                      )
                                                    )}
                                                </td>
                                                <td className="px-6 py-4.5">
                                                    <div className="flex items-center">
                                                      <span className={`px-2.5 py-1 rounded-xl text-[10px] font-black shadow-sm flex items-center ${getStatusBadgeClass(item.status_pembayaran)}`}>
                                                          {item.status_pembayaran === 'Sudah Transfer' && <CheckCircle2 size={10} className="mr-1 text-emerald-600" />}
                                                          {item.status_pembayaran === 'Menunggu Verifikasi' && <AlertCircle size={10} className="mr-1 text-blue-600 animate-pulse" />}
                                                          {item.status_pembayaran === 'Belum Transfer' && <AlertCircle size={10} className="mr-1 text-rose-600" />}
                                                          {item.status_pembayaran}
                                                      </span>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4.5 text-center">
                                                    <div className="flex items-center justify-center gap-1.5">
                                                      <button onClick={() => handleOpenDetail(item)} className="bg-white border border-emerald-900/15 text-emerald-800 hover:text-emerald-950 hover:bg-emerald-50 hover:border-emerald-500/35 px-3 py-2 rounded-xl text-[10px] font-extrabold shadow-sm transition-all duration-200 flex items-center gap-1.5">
                                                          <FileText size={12} className="text-emerald-600"/> Cek Struk / Validasi
                                                      </button>
                                                      {item.status_pembayaran === 'Belum Transfer' && (
                                                          <button 
                                                              type="button"
                                                              onClick={(e) => { e.stopPropagation(); handleKirimWAReminder(item); }}
                                                              className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300/80 px-2.5 py-2 rounded-xl text-[10px] font-extrabold shadow-sm transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                                                              title="Kirim Reminder WA (H-1)"
                                                          >
                                                              <Bell size={11} className="text-amber-600"/> Reminder H-1
                                                          </button>
                                                      )}
                                                    </div>
                                                </td>
                                              </tr>
                                            )})}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                </div>
                            </div>
                        )})
                    )}

                    {groupedPembayaran.length > pembayaranDisplayLimit && (
                        <div className="text-center py-6">
                            <button 
                                type="button"
                                onClick={() => setPembayaranDisplayLimit(prev => prev + 15)} 
                                className="px-6 py-3 bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-300 rounded-2xl font-bold text-xs shadow-sm transition-all active:scale-95 hover:border-emerald-400"
                            >
                                Tampilkan Lebih Banyak Tanggal ({Math.min(pembayaranDisplayLimit, groupedPembayaran.length)} dari {groupedPembayaran.length} Tanggal)
                            </button>
                        </div>
                    )}
                    </>
                )}

                {pembayaranViewMode === 'calendar' && (
                    <div className="bg-white rounded-3xl border border-emerald-900/5 p-5 md:p-8 shadow-xl shadow-emerald-950/[0.02] overflow-hidden">
                        <div className="flex justify-between items-center mb-6 bg-slate-50 p-3 rounded-2xl border border-emerald-900/5">
                            <button onClick={() => setCalendarMonth(new Date(calendarYear, calendarMonthIndex - 1, 1))} className="p-2 bg-white hover:bg-emerald-50 text-emerald-850 hover:text-emerald-950 border border-emerald-900/10 rounded-xl transition-all active:scale-95 shadow-sm"><ChevronLeft size={18}/></button>
                            <h3 className="text-xs md:text-sm font-black text-emerald-950 uppercase tracking-widest">{namaBulanKalender} {calendarYear}</h3>
                            <button onClick={() => setCalendarMonth(new Date(calendarYear, calendarMonthIndex + 1, 1))} className="p-2 bg-white hover:bg-emerald-50 text-emerald-850 hover:text-emerald-950 border border-emerald-900/10 rounded-xl transition-all active:scale-95 shadow-sm"><ChevronRight size={18}/></button>
                        </div>
                        <div className="overflow-x-auto">
                            <div className="min-w-[800px]">
                                <div className="grid grid-cols-7 gap-px bg-emerald-900/10 border border-emerald-900/10 rounded-2xl overflow-hidden shadow-inner">
                                    {['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map(d => (
                                        <div key={d} className="bg-emerald-950/5 py-3.5 text-center text-[10px] font-extrabold text-emerald-900 uppercase tracking-widest border-b border-emerald-900/10">{d}</div>
                                    ))}
                                    {blanks.map((_, i) => <div key={`b-${i}`} className="bg-slate-50/50 min-h-[140px] p-2"></div>)}
                                    {calendarDays.map(d => {
                                        const dayData = getTransferDataForDate(d);
                                        const total = dayData.reduce((sum, item) => sum + (item._nominalMutasi !== undefined ? item._nominalMutasi : (item.total_biaya || 0)), 0);
                                        const isToday = getTodayString() === `${calendarYear}-${String(calendarMonthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                                        
                                        return (
                                            <div key={d} className={`bg-white min-h-[140px] p-3 flex flex-col hover:bg-slate-50/50 transition-colors relative ${isToday ? 'z-10 ring-2 ring-amber-400 shadow-md shadow-amber-400/20' : 'border-t border-l border-emerald-900/5'}`}>
                                                <div className="flex justify-between items-start mb-3">
                                                    <span className={`w-7 h-7 flex items-center justify-center rounded-full text-xs font-black transition-all ${dayData.length > 0 ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/15' : 'text-slate-400'}`}>{d}</span>
                                                    {dayData.length > 0 && <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded text-[9px] font-black tracking-wide border border-amber-200/40">{dayData.length} Mutasi</span>}
                                                </div>
                                                {dayData.length > 0 && (
                                                    <div className="flex-1 flex flex-col">
                                                        <div className="bg-emerald-500/10 p-2 rounded-xl border border-emerald-500/10 text-center mb-2">
                                                            <p className="text-[8px] text-emerald-700 font-extrabold uppercase tracking-widest">Total Mutasi</p>
                                                            <p className="text-xs font-black text-emerald-950 mt-0.5">{formatRupiah(total)}</p>
                                                        </div>
                                                        <div className="space-y-1 overflow-y-auto max-h-[85px] hide-scrollbar pr-0.5">
                                                            {dayData.map((item, idx) => (
                                                                <div key={idx} className="text-[9px] bg-slate-50 border border-emerald-900/5 hover:border-emerald-500/30 p-1.5 rounded-lg cursor-pointer hover:bg-emerald-50/40 transition-colors" onClick={() => handleOpenDetail(item)}>
                                                                    <div className="font-bold text-emerald-950 line-clamp-1">{item.nama_penyewa} {item._isListrikRow ? '(⚡ Listrik)' : ''}</div>
                                                                    <div className="text-amber-600 font-extrabold mt-0.5">{formatRupiah(item._nominalMutasi !== undefined ? item._nominalMutasi : item.total_biaya)}</div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
              </div>
            )}

            {!isKp3User && activeTab === 'dispensasi' && <SuratDispensasi onNavigate={setActiveTab} initialSewaList={sewaList} />}
            {!isKp3User && activeTab === 'kwitansi' && <CetakKwitansi onNavigate={setActiveTab} initialSewaList={sewaList} />}
            {!isKp3User && activeTab === 'laporan' && <LaporanRekapView sewaList={sewaList} showToast={showToast} />}
            {!isKp3User && activeTab === 'backup' && <BackupExcelView sewaList={sewaList} showToast={showToast} />}

            {!isKp3User && activeTab === 'master' && renderMasterData()}

            {activeTab === 'portal' && (
              <PenagihanKegiatanView
                sewaList={sewaList}
                selectedDate={selectedDate}
                setSelectedDate={setSelectedDate}
                handleOpenDetail={handleOpenDetail}
                showToast={showToast}
                formatRupiah={formatRupiah}
                formatTanggalIndo={formatTanggalIndo}
                formatTanggalPendek={formatTanggalPendek}
                getTodayString={getTodayString}
              />
            )}
        </div>

        {!isPortalRoute && !isKp3User && (
          <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-xl border-t border-emerald-100/80 flex justify-between px-1 pb-safe z-[55] shadow-[0_-8px_30px_rgba(4,120,87,0.07)]">
            {[
              { id: 'reservasi', label: 'Reservasi', icon: LayoutDashboard },
              { id: 'sewa', label: 'Tamu', icon: Users },
              { id: 'pembayaran', label: 'Keuangan', icon: CreditCard },
              { id: 'dispensasi', label: 'Surat', icon: FileText },
              { id: 'kwitansi', label: 'Kwitansi', icon: Printer },
              { id: 'master', label: 'Master', icon: Settings },
              { id: 'portal', label: 'Kegiatan', icon: Wallet }
            ].map(item => (
              <button key={item.id} onClick={() => setActiveTab(item.id)} className={`flex flex-col items-center justify-center flex-1 pt-2.5 pb-1.5 relative min-h-[56px] sm:min-h-[64px] active:opacity-75 transition-opacity`}>
                {activeTab === item.id && <div className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[3px] bg-gradient-to-r from-emerald-500 to-teal-500 rounded-b-full"></div>}
                <div className={`p-2 sm:p-2.5 rounded-2xl mb-0.5 transition-all duration-200 ${activeTab === item.id ? 'bg-emerald-50 shadow-sm' : ''}`}>
                  <item.icon size={22} strokeWidth={activeTab === item.id ? 2.5 : 1.75} className={activeTab === item.id ? 'text-emerald-700' : 'text-slate-400'} />
                </div>
                <span className={`text-[10px] sm:text-[11px] font-bold transition-colors leading-none ${activeTab === item.id ? 'text-emerald-800' : 'text-slate-400'}`}>{item.label}</span>
              </button>
            ))}
          </nav>
        )}
      </main>

      {selectedRecord && renderDetailModal()}
      <MediaModal
        isOpen={mediaModalOpen}
        onClose={() => setMediaModalOpen(false)}
        selectedMediaLokasi={selectedMediaLokasi}
        uploadingMedia={uploadingMedia}
        mediaUploadProgress={mediaUploadProgress}
        isEditingVideo={isEditingVideo}
        setIsEditingVideo={setIsEditingVideo}
        videoInputUrl={videoInputUrl}
        setVideoInputUrl={setVideoInputUrl}
        handleUploadMedia={handleUploadMedia}
        handleDeleteMedia={handleDeleteMedia}
        handleSaveVideoLink={handleSaveVideoLink}
      />

      {fullScreenImage && (
        <div className="fixed inset-0 z-[9999] bg-black/95 flex justify-center items-center p-4 animate-fade-in" onClick={() => setFullScreenImage(null)}>
          <button className="absolute top-4 right-4 bg-white/10 hover:bg-rose-500 text-white rounded-full p-2 transition-colors shadow-lg backdrop-blur-sm" onClick={() => setFullScreenImage(null)}>
            <X size={24} />
          </button>
          <img src={fullScreenImage} alt="Fullscreen Preview" className="max-w-full max-h-full object-contain drop-shadow-2xl" onClick={(e) => e.stopPropagation()} />
        </div>
      )}

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes slide-in-right { from { transform: translateX(100%); } to { transform: translateX(0); } } 
        @keyframes fade-in-down { 0% { opacity: 0; transform: translate(-50%, -20px); } 100% { opacity: 1; transform: translate(-50%, 0); } }
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        .animate-slide-in-right { animation: slide-in-right 0.25s ease-out both; } 
        .animate-fade-in-down { animation: fade-in-down 0.3s ease-out forwards; }
        .animate-fade-in { animation: fade-in 0.2s ease-out both; }
        .pb-safe { padding-bottom: calc(0.5rem + env(safe-area-inset-bottom)); } 
        .hide-scrollbar::-webkit-scrollbar { display: none; } 
        .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        .visible-scrollbar::-webkit-scrollbar { width: 7px; }
        .visible-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 9999px; margin: 4px 0; }
        .visible-scrollbar::-webkit-scrollbar-thumb { background: #10b981; border-radius: 9999px; }
        .visible-scrollbar::-webkit-scrollbar-thumb:hover { background: #059669; }
        .visible-scrollbar { scrollbar-width: thin; scrollbar-color: #10b981 #f1f5f9; }
        .custom-date-picker { position: relative; }
        .custom-date-picker::-webkit-calendar-picker-indicator { position: absolute; top: 0; left: 0; right: 0; bottom: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; padding: 0; margin: 0; }
        .overlay-date-picker { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; opacity: 0 !important; cursor: pointer !important; z-index: 20 !important; margin: 0 !important; padding: 0 !important; border: none !important; }
        .overlay-date-picker::-webkit-calendar-picker-indicator { position: absolute !important; top: 0 !important; left: 0 !important; right: 0 !important; bottom: 0 !important; width: 100% !important; height: 100% !important; opacity: 0 !important; cursor: pointer !important; margin: 0 !important; padding: 0 !important; }
      `}} />
    </div>
  );
}
