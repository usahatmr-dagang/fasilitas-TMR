import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, CheckCircle2, Download, Search, X, Loader2, Info, Settings, Save, ArrowLeft, Trash2, Edit, Lock, MapPin, Phone, Layers, FileSpreadsheet, BadgeCheck, Crosshair, Plus, Minus, Upload, Eye } from 'lucide-react';
import { db, auth } from './firebase';
import { collection, onSnapshot, doc, updateDoc, setDoc, getDoc, deleteDoc } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';

// PizZip and Docxtemplater for docx generation
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { saveAs } from 'file-saver';
import { openKwitansiPrintWindow } from './utils/kwitansiHelper';
import PromoMapView from './components/PromoMapView';
import TitikPromoManager from './components/TitikPromoManager';
import LaporanRekapView from './components/LaporanRekapView';
import KartuKruManager from './components/KartuKruManager';
import { isPromoOnDate, extractPromoDates, normalizeDateToYMD, generateDatesRange, formatDatesSummary } from './utils/promoDateHelper';

const PromoFieldMapper = lazy(() => import('./components/PromoFieldMapper'));

// Konversi angka ke teks (Terbilang)
const terbilang = (angka) => {
    const huruf = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"];
    let hasil = "";
    if (angka < 12) hasil = huruf[angka];
    else if (angka < 20) hasil = terbilang(angka - 10) + " Belas";
    else if (angka < 100) hasil = terbilang(Math.floor(angka / 10)) + " Puluh " + terbilang(angka % 10);
    else if (angka < 200) hasil = "Seratus " + terbilang(angka - 100);
    else if (angka < 1000) hasil = terbilang(Math.floor(angka / 100)) + " Ratus " + terbilang(angka % 100);
    else if (angka < 2000) hasil = "Seribu " + terbilang(angka - 1000);
    else if (angka < 1000000) hasil = terbilang(Math.floor(angka / 1000)) + " Ribu " + terbilang(angka % 1000);
    else if (angka < 1000000000) hasil = terbilang(Math.floor(angka / 1000000)) + " Juta " + terbilang(angka % 1000000);
    else if (angka < 1000000000000) hasil = terbilang(Math.floor(angka / 1000000000)) + " Milyar " + terbilang(angka % 1000000000);
    return hasil.trim();
};

const properCase = (str) => {
    if (!str) return '';
    return str.toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
};

const getMonthDays = (year, month) => {
  const date = new Date(year, month, 1);
  const days = [];
  while (date.getMonth() === month) {
    days.push(new Date(date));
    date.setDate(date.getDate() + 1);
  }
  return days;
};

const monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// Helper: Format teks resmi tanggalPromo dari daftar selectedDates (identik dengan PublicPromoForm)
const buildTanggalPromoText = (items = []) => {
  const valid = (items || [])
    .filter((it) => it && it.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (valid.length === 0) return '';

  const formatDatesGroup = (dateStrings) => {
    const byMonthYear = {};
    dateStrings.forEach((dStr) => {
      const [y, m, d] = dStr.split('-');
      const my = `${monthNames[parseInt(m, 10) - 1] || m} ${y}`;
      if (!byMonthYear[my]) byMonthYear[my] = [];
      byMonthYear[my].push(parseInt(d, 10));
    });
    const monthParts = [];
    for (const [my, days] of Object.entries(byMonthYear)) {
      const uniqDays = [...new Set(days)].sort((a, b) => a - b);
      if (uniqDays.length === 1) {
        monthParts.push(`${uniqDays[0]} ${my}`);
      } else if (uniqDays.length === 2) {
        monthParts.push(`${uniqDays[0]} dan ${uniqDays[1]} ${my}`);
      } else {
        const last = uniqDays.pop();
        monthParts.push(`${uniqDays.join(', ')} dan ${last} ${my}`);
      }
    }
    if (monthParts.length === 1) return monthParts[0];
    if (monthParts.length === 2) return `${monthParts[0]} dan ${monthParts[1]}`;
    const lastPart = monthParts.pop();
    return `${monthParts.join(', ')} dan ${lastPart}`;
  };

  const firstTitik = parseInt(valid[0].titik, 10) || 1;
  const allTitikSame = valid.every((it) => (parseInt(it.titik, 10) || 1) === firstTitik);

  if (allTitikSame) {
    return `${firstTitik} titik untuk tanggal ${formatDatesGroup(valid.map((it) => it.date))}`;
  }

  const groups = {};
  valid.forEach((it) => {
    const t = parseInt(it.titik, 10) || 1;
    if (!groups[t]) groups[t] = [];
    groups[t].push(it.date);
  });
  const parts = Object.entries(groups).map(
    ([t, dateList]) => `${t} titik di tanggal ${formatDatesGroup(dateList)}`
  );
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]}, dan ${parts[1]}`;
  const last = parts.pop();
  return `${parts.join(', ')}, dan ${last}`;
};

// Helper: Normalisasi daftar tanggal promo ke [{ date, titik, banner }] untuk editor admin
const buildInitialEditDates = (promo) => {
  if (!promo) return [];
  const defaultTitik = Math.max(1, parseInt(promo.jumlahTitik, 10) || 1);
  const defaultBanner = Math.max(0, parseInt(promo.jumlahBanner, 10) || 0);
  const byDate = new Map();

  if (Array.isArray(promo.selectedDates) && promo.selectedDates.length > 0) {
    promo.selectedDates.forEach((item) => {
      if (typeof item === 'object' && item !== null) {
        const norm = normalizeDateToYMD(item.date);
        if (!norm) return;
        byDate.set(norm, {
          date: norm,
          titik: Math.max(1, parseInt(item.titik, 10) || defaultTitik),
          banner: Math.max(0, item.banner !== undefined && item.banner !== '' ? parseInt(item.banner, 10) || 0 : defaultBanner)
        });
      } else {
        const norm = normalizeDateToYMD(item);
        if (!norm) return;
        byDate.set(norm, { date: norm, titik: defaultTitik, banner: defaultBanner });
      }
    });
  }

  if (byDate.size === 0) {
    extractPromoDates(promo).forEach((dStr) => {
      if (!dStr) return;
      byDate.set(dStr, { date: dStr, titik: defaultTitik, banner: defaultBanner });
    });
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
};

// Helper: Tambah N hari dari string YYYY-MM-DD
const addDaysToYMD = (ymd, deltaDays = 1) => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const d = new Date();
    d.setDate(d.getDate() + deltaDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  const [y, m, day] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, day + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

// Helper: Kompres foto bukti transfer tambahan agar tetap tajam terbaca namun hemat kuota Firestore/API
const compressTambahanImage = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar valid.'));
      img.onload = () => {
        const MAX_DIM = 1024;
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 260000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.56);
        }
        resolve(dataUrl);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

export default function PromoDashboard({ onNavigate }) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [promoList, setPromoList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedPromo, setSelectedPromo] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('promo'); // 'promo' or 'transfer'
  const [isGenerating, setIsGenerating] = useState(false);
  const [googleAccessToken, setGoogleAccessToken] = useState(null);
  const CLIENT_ID = '905355425334-tbtvuvufgvnom6vnlb5d0rka00ih03if.apps.googleusercontent.com';

  // Map Modal State
  const [showMapModal, setShowMapModal] = useState(false);
  const [showFieldMapper, setShowFieldMapper] = useState(false);
  const [mapTargetDate, setMapTargetDate] = useState(null);
  const [mapTargetTitik, setMapTargetTitik] = useState(null);
  const [kruTargetPromoId, setKruTargetPromoId] = useState(null);

  // Settings State
  const [showSettings, setShowSettings] = useState(false);
  const [tarif, setTarif] = useState({ hargaTitik: 1000000, hargaBanner: 100000 });
  const [tarifForm, setTarifForm] = useState({ hargaTitik: 1000000, hargaBanner: 100000 });
  const [isSavingTarif, setIsSavingTarif] = useState(false);

  // Edit State
  const [editingPromo, setEditingPromo] = useState(null);
  const [editForm, setEditForm] = useState({
    namaPerusahaan: '',
    namaPenandaTangan: '',
    noHp: '',
    namaProduk: '',
    jumlahTitik: '',
    jumlahBanner: '',
    jumlahTransfer: '',
    tanggalTransfer: ''
  });
  const [editDates, setEditDates] = useState([]); // [{ date: 'YYYY-MM-DD', titik: 1, banner: 0 }]
  const [showAddRangeBox, setShowAddRangeBox] = useState(false);
  const [addRangeForm, setAddRangeForm] = useState({ startDate: '', endDate: '' });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Upload Tambahan Promo State (Banner / Spanduk / Titik / Lainnya mendadak -> otomatis masuk API sistem-rekap-tmr)
  const [tambahanTargetPromo, setTambahanTargetPromo] = useState(null);
  const [tambahanForm, setTambahanForm] = useState({
    jenis: 'Banner Tambahan',
    jumlahItem: '1',
    jumlahHari: '1',
    nominal: '',
    tanggalTransfer: '',
    keterangan: ''
  });
  const [tambahanPreviewUrl, setTambahanPreviewUrl] = useState('');
  const [isSavingTambahan, setIsSavingTambahan] = useState(false);
  const [previewTambahanBukti, setPreviewTambahanBukti] = useState(null); // { title, subtitle, src }
  const [loadingTambahanBuktiId, setLoadingTambahanBuktiId] = useState(null);
  const [generatingTambahanDocId, setGeneratingTambahanDocId] = useState(null);

  // Lock state
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [authPassword, setAuthPassword] = useState('');
  const [pendingAction, setPendingAction] = useState(null);
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);

  useEffect(() => {
    // Fetch Promos
    const unsub = onSnapshot(collection(db, 'promoList'), (snapshot) => {
      const promos = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPromoList(promos);
      setIsLoading(false);
    });

    // Fetch Tarif
    const fetchTarif = async () => {
      try {
        const docRef = doc(db, 'masterTarif', 'promo');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setTarif(docSnap.data());
          setTarifForm(docSnap.data());
        }
      } catch (err) {
        console.error("Gagal mengambil tarif:", err);
      }
    };
    fetchTarif();

    // Inisialisasi Google API Client
    if (window.gapi) {
        window.gapi.load('client', () => {});
    }

    return () => unsub();
  }, []);

  const requestGoogleToken = () => {
      return new Promise((resolve, reject) => {
          if (googleAccessToken) {
              resolve(googleAccessToken);
              return;
          }
          if (!window.google) {
              reject(new Error("Google Script belum dimuat. Silakan muat ulang halaman."));
              return;
          }
          const client = window.google.accounts.oauth2.initTokenClient({
              client_id: CLIENT_ID,
              scope: 'https://www.googleapis.com/auth/drive.file',
              callback: (response) => {
                  if (response.error) {
                      reject(response.error);
                  } else {
                      setGoogleAccessToken(response.access_token);
                      resolve(response.access_token);
                  }
              },
          });
          client.requestAccessToken();
      });
  };

  const uploadToGoogleDrive = async (blob, fileName, promoId, urlField = 'pksDriveUrl') => {
      try {
          const token = await requestGoogleToken();
          
          const metadata = {
              name: fileName,
              mimeType: 'application/vnd.google-apps.document', // Auto convert to Google Docs
          };

          const form = new FormData();
          form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
          form.append('file', blob);

          const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
              method: 'POST',
              headers: new Headers({ 'Authorization': 'Bearer ' + token }),
              body: form,
          });

          if (!response.ok) {
              throw new Error("Gagal mengunggah ke Google Drive");
          }
          const result = await response.json();
          const fileId = result.id;
          
          // Ubah izin akses file agar siapa saja yang memiliki link bisa mengeditnya
          await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
              method: 'POST',
              headers: {
                  'Authorization': 'Bearer ' + token,
                  'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                  role: 'writer',
                  type: 'anyone'
              })
          });

          // Get webViewLink (bisa juga kita generate langsung linknya)
          const docUrl = `https://docs.google.com/document/d/${fileId}/edit`;
          
          // Simpan link ke firebase
          if (promoId && urlField) {
            await updateDoc(doc(db, 'promoList', promoId), {
                [urlField]: docUrl
            });
          }

          return docUrl;
      } catch (error) {
          console.error("Drive Error:", error);
          throw error;
      }
  };

  const handleSaveTarif = async () => {
    setIsSavingTarif(true);
    try {
      await setDoc(doc(db, 'masterTarif', 'promo'), {
        hargaTitik: parseInt(tarifForm.hargaTitik) || 0,
        hargaBanner: parseInt(tarifForm.hargaBanner) || 0
      });
      setTarif({
        hargaTitik: parseInt(tarifForm.hargaTitik) || 0,
        hargaBanner: parseInt(tarifForm.hargaBanner) || 0
      });
      setShowSettings(false);
      alert('Harga promo berhasil diperbarui!');
    } catch(err) {
      console.error(err);
      alert('Gagal menyimpan pengaturan harga.');
    } finally {
      setIsSavingTarif(false);
    }
  };

  const nextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  const prevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));

  const daysInMonth = getMonthDays(currentDate.getFullYear(), currentDate.getMonth());
  const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay();
  const blanks = Array(firstDayOfMonth).fill(null);

  const matchesPromoSearch = (promo, rawQuery) => {
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    const dates = extractPromoDates(promo);
    const haystack = [
      promo?.namaPerusahaan,
      promo?.namaProduk,
      promo?.namaPenandaTangan,
      promo?.noHp,
      promo?.tanggalPromo,
      promo?.tanggalTransfer,
      promo?.status,
      promo?.jumlahTransfer,
      dates.length > 0 ? formatDatesSummary(dates) : '',
      dates.join(' ')
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((token) => haystack.includes(token));
  };

  const trimmedSearchQuery = searchQuery.trim();
  const searchMatchedPromos = trimmedSearchQuery
    ? promoList
        .filter((promo) => matchesPromoSearch(promo, trimmedSearchQuery))
        .sort((a, b) => {
          const aDates = extractPromoDates(a);
          const bDates = extractPromoDates(b);
          const aKey = aDates[0] || a.tanggalTransfer || a.createdAt || '';
          const bKey = bDates[0] || b.tanggalTransfer || b.createdAt || '';
          return bKey.localeCompare(aKey);
        })
    : [];

  const getPromosForDate = (date) => {
    const targetDateStr = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    
    return promoList.filter(promo => {
        if (trimmedSearchQuery && !matchesPromoSearch(promo, trimmedSearchQuery)) {
            return false;
        }
        if (viewMode === 'promo') {
            return isPromoOnDate(promo, targetDateStr);
        } else {
            if (promo.tanggalTransfer === targetDateStr) return true;
            if (Array.isArray(promo.tambahanList) && promo.tambahanList.some((t) => t?.tanggalTransfer === targetDateStr)) {
                return true;
            }
            return false;
        }
    });
  };

  const formatRupiah = (angka) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka);
  };



  const handleGenerateKwitansi = (promo) => {
    let printDateObj = new Date();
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

    // Determine sequential number from promoList index
    const promoIndex = promoList.findIndex(p => p.id === promo.id);
    const seqNum = String(promoIndex + 1).padStart(4, '0');
    
    // Parse tanggal transfer untuk ID referensi
    const tglArr = (promo.tanggalTransfer || '').split('-');
    const tahun = tglArr[0] || printDateObj.getFullYear();
    const bulan = tglArr[1] || String(printDateObj.getMonth() + 1).padStart(2, '0');
    const tanggal = tglArr[2] || String(printDateObj.getDate()).padStart(2, '0');
    
    const noRef = `KWT-TMR-${tahun}-${bulan}-${tanggal}-${seqNum}`;

    // Parse nominal transfer
    const nominalNumeric = promo.jumlahTransferNumeric || parseInt(String(promo.jumlahTransfer).replace(/\D/g, ''), 10) || 0;
    
    openKwitansiPrintWindow({
      type: 'promo',
      namaPenyewa: properCase(promo.namaPerusahaan || ''),
      nominal: nominalNumeric,
      namaProduk: promo.namaProduk || '-',
      jumlahHari: promo.jumlahHari || 1,
      tanggalPelaksanaan: promo.tanggalPromo,
      transferChannel: 'Bank DKI',
      noRef: noRef,
      printDate: printDateObj
    });
  };

  const handleGenerateSurat = async (promo) => {
    setIsGenerating(true);
    try {
      const today = new Date();
      const hari = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(today);
      const tanggal = String(today.getDate()).padStart(2, '0');
      const bulan = monthNames[today.getMonth()];
      const tahun = today.getFullYear();
      
      const nominalNumeric = promo.jumlahTransferNumeric || parseInt(String(promo.jumlahTransfer).replace(/\D/g, ''), 10) || 0;
      const terbilangText = terbilang(nominalNumeric);

      const formatDatesGroup = (dateStrings) => {
          const byMonthYear = {};
          dateStrings.forEach(dStr => {
              const [y, m, d] = dStr.split('-');
              const my = `${monthNames[parseInt(m)-1]} ${y}`;
              if (!byMonthYear[my]) byMonthYear[my] = [];
              byMonthYear[my].push(parseInt(d));
          });
          const monthParts = [];
          for (const [my, days] of Object.entries(byMonthYear)) {
              days.sort((a, b) => a - b);
              if (days.length === 1) {
                  monthParts.push(`${days[0]} ${my}`);
              } else if (days.length === 2) {
                  monthParts.push(`${days[0]}, dan ${days[1]} ${my}`);
              } else {
                  const last = days.pop();
                  monthParts.push(`${days.join(', ')}, dan ${last} ${my}`);
              }
          }
          if (monthParts.length === 1) return monthParts[0];
          if (monthParts.length === 2) return `${monthParts[0]} dan ${monthParts[1]}`;
          const lastPart = monthParts.pop();
          return `${monthParts.join(', ')} dan ${lastPart}`;
      };

      let tanggalMurni = promo.tanggalPromo;
      if (promo.selectedDates && Array.isArray(promo.selectedDates)) {
          const validItems = promo.selectedDates.filter(d => typeof d === 'object' && d !== null ? d.date : d);
          if (validItems.length > 0) {
               const dateStrings = validItems.map(d => typeof d === 'object' && d !== null ? d.date : d);
               tanggalMurni = formatDatesGroup(dateStrings);
          }
      }

      // 1. Fetch template
      const response = await fetch('/Perjanjian Kerja Sama.docx');
      if (!response.ok) throw new Error('Gagal mengambil template Perjanjian Kerja Sama.docx');
      const blob = await response.blob();
      const arrayBuffer = await blob.arrayBuffer();

      // 2. Setup PizZip and Docxtemplater
      const zip = new PizZip(arrayBuffer);
      const doc = new Docxtemplater(zip, { 
          paragraphLoop: true, 
          linebreaks: true,
          delimiters: { start: '<<', end: '>>' }
      });

      const data = {
          hari: hari,
          tanggal: tanggal,
          bulan: bulan,
          tahun: tahun,
          "tanggal transfer": promo.tanggalTransfer || "-",
          "Nama proper": properCase(promo.namaPenandaTangan),
          "PT proper": properCase(promo.namaPerusahaan),
          produk: promo.namaProduk,
          "lama hari": promo.jumlahHari,
          "tanggal promo": promo.tanggalPromo,
          "tanggal murni": tanggalMurni,
          "detail titik": promo.tanggalPromo,
          "jumlah transfer": promo.jumlahTransfer,
          "terbilang transfer": terbilangText,
          "jumlah titik": promo.jumlahTitik,
          " banner": promo.jumlahBanner || "0",
          "PT gede": (promo.namaPerusahaan || '').toUpperCase(),
          "Nama Penanda Tangan gede": (promo.namaPenandaTangan || '').toUpperCase()
      };

      // 4. Render and Save
      doc.render(data);
      const outBuffer = doc.getZip().generate({
          type: "blob",
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      const safeName = (promo.namaPerusahaan || 'TMR').replace(/[^a-zA-Z0-9]/g, '_');
      const finalFileName = `SPK_Promo_${safeName}`;
      
      // Upload ke Google Drive
      const url = await uploadToGoogleDrive(outBuffer, finalFileName, promo.id);
      
      // Tutup loading form, lalu buka link
      setIsGenerating(false);
      window.open(url, '_blank');
      
      
    } catch (error) {
      console.error(error);
      alert('Gagal membuat surat perjanjian. Pastikan template .docx berada di folder public (e.g. /Perjanjian Kerja Sama.docx) dan variabel format sesuai (e.g. <<Nama proper>>)');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateBuktiTransfer = async (p) => {
    if (!p || !p.buktiTransferUrl) {
        alert("Bukti transfer belum diunggah.");
        return;
    }
    
    setIsGenerating(true);
    try {
      // 1. Fetch image and convert to base64 to ensure Google Docs can embed it
      const response = await fetch(p.buktiTransferUrl);
      const blob = await response.blob();
      const reader = new FileReader();
      const base64data = await new Promise((resolve) => {
         reader.onloadend = () => resolve(reader.result);
         reader.readAsDataURL(blob);
      });

      // 2. Buat dokumen HTML sederhana
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Bukti Transfer - ${p.namaPerusahaan}</title>
        </head>
        <body>
          <div style="text-align: center; font-family: Arial, sans-serif;">
            <h2 style="color: #064e3b; margin-bottom: 5px;">TAMAN MARGASATWA RAGUNAN</h2>
            <h3 style="color: #059669; letter-spacing: 2px; margin-top: 0;">BUKTI TRANSFER PROMO</h3>
            <hr style="border: 1px solid #059669;" />
            <div style="text-align: left; margin: 20px 0; font-size: 14pt;">
              <p><b>Nama Perusahaan:</b> ${p.namaPerusahaan}</p>
              <p><b>Jenis Produk:</b> ${p.namaProduk}</p>
              <p><b>Tanggal Pelaksanaan:</b> ${p.tanggalPromo}</p>
              <p><b>Tanggal Transfer:</b> ${p.tanggalTransfer || '-'}</p>
              <p><b>Nominal Transfer:</b> Rp ${p.jumlahTransfer}</p>
            </div>
            <div style="border: 2px dashed #059669; padding: 10px;">
              <img src="${base64data}" alt="Bukti Transfer" style="max-width: 100%; max-height: 800px; object-fit: contain;" />
            </div>
          </div>
        </body>
        </html>
      `;

      // 3. Convert to Blob (HTML format)
      const htmlBlob = new Blob([htmlContent], { type: 'text/html' });
      
      const safeName = (p.namaPerusahaan || 'TMR').replace(/[^a-zA-Z0-9]/g, '_');
      const finalFileName = `Bukti_Transfer_${safeName}`;
      
      // 4. Upload ke Google Drive (otomatis diconvert ke Google Doc)
      const docUrl = await uploadToGoogleDrive(htmlBlob, finalFileName, p.id, 'buktiTransferDocUrl');
      
      // Buka link
      window.open(docUrl, '_blank');
    } catch (err) {
      console.error(err);
      alert('Gagal membuat dokumen Bukti Transfer. Pastikan koneksi internet stabil.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleVerifikasi = async (id) => {
      try {
          await updateDoc(doc(db, 'promoList', id), { status: 'Terverifikasi' });
      } catch (err) {
          console.error(err);
          alert('Gagal memverifikasi');
      }
  };

  const handleDelete = async (id, namaPerusahaan) => {
    if (window.confirm(`Apakah Anda yakin ingin menghapus data promo untuk PT ${namaPerusahaan}?`)) {
      try {
        await deleteDoc(doc(db, 'promoList', id));
      } catch (err) {
        console.error("Gagal menghapus data:", err);
        alert("Gagal menghapus data promo.");
      }
    }
  };

  const handleEditClick = (p) => {
      const today = new Date();
      today.setHours(0,0,0,0);
      const isPast = selectedDate && selectedDate < today;
      
      if (isPast) {
          setPendingAction({ type: 'edit', payload: p });
          setPasswordModalOpen(true);
      } else {
          openEditModal(p);
      }
  };

  const handleDeleteClick = (p) => {
      const today = new Date();
      today.setHours(0,0,0,0);
      const isPast = selectedDate && selectedDate < today;
      
      if (isPast) {
          setPendingAction({ type: 'delete', payload: p });
          setPasswordModalOpen(true);
      } else {
          handleDelete(p.id, p.namaPerusahaan);
      }
  };

  const verifyPasswordAndExecute = async (e) => {
      e.preventDefault();
      setIsVerifyingPassword(true);
      try {
          const user = auth.currentUser;
          if (!user) throw new Error("Anda belum login.");
          await signInWithEmailAndPassword(auth, user.email, authPassword);
          setPasswordModalOpen(false);
          setAuthPassword('');
          
          if (pendingAction.type === 'edit') {
              openEditModal(pendingAction.payload);
          } else if (pendingAction.type === 'delete') {
              handleDelete(pendingAction.payload.id, pendingAction.payload.namaPerusahaan);
          }
      } catch (err) {
          alert('Password salah atau sesi tidak valid!');
      } finally {
          setIsVerifyingPassword(false);
      }
  };

  const openEditModal = (promo) => {
    setEditingPromo(promo);
    const initialDates = buildInitialEditDates(promo);
    setEditDates(initialDates);
    setShowAddRangeBox(false);
    const nextSuggestedDate =
      initialDates.length > 0
        ? addDaysToYMD(initialDates[initialDates.length - 1].date, 1)
        : addDaysToYMD('', 0);
    setAddRangeForm({ startDate: nextSuggestedDate, endDate: nextSuggestedDate });

    const cleanTransferNumeric =
      promo.jumlahTransferNumeric !== undefined && promo.jumlahTransferNumeric !== null && promo.jumlahTransferNumeric !== ''
        ? String(promo.jumlahTransferNumeric)
        : String(promo.jumlahTransfer || '').replace(/\D/g, '');

    setEditForm({
      namaPerusahaan: promo.namaPerusahaan || '',
      namaPenandaTangan: promo.namaPenandaTangan || '',
      noHp: promo.noHp || '',
      namaProduk: promo.namaProduk || '',
      jumlahTitik: promo.jumlahTitik || (initialDates[0]?.titik ? String(initialDates[0].titik) : '1'),
      jumlahBanner: promo.jumlahBanner ?? (initialDates[0]?.banner !== undefined ? String(initialDates[0].banner) : '0'),
      jumlahTransfer: cleanTransferNumeric,
      tanggalTransfer: promo.tanggalTransfer || ''
    });
  };

  // Aksi manipulasi daftar tanggal di modal Edit Data Promo
  const handleAddSingleEditDate = () => {
    const defTitik = Math.max(1, parseInt(editForm.jumlahTitik, 10) || 1);
    const defBanner = Math.max(0, parseInt(editForm.jumlahBanner, 10) || 0);
    const existingSet = new Set(editDates.map((d) => d.date));
    let candidate =
      editDates.length > 0
        ? addDaysToYMD(editDates[editDates.length - 1].date, 1)
        : addDaysToYMD('', 0);
    let guard = 0;
    while (existingSet.has(candidate) && guard < 60) {
      candidate = addDaysToYMD(candidate, 1);
      guard++;
    }
    setEditDates((prev) =>
      [...prev, { date: candidate, titik: defTitik, banner: defBanner }].sort((a, b) =>
        a.date.localeCompare(b.date)
      )
    );
  };

  const handleAddRangeEditDates = () => {
    if (!addRangeForm.startDate) return;
    const endD = addRangeForm.endDate && addRangeForm.endDate >= addRangeForm.startDate
      ? addRangeForm.endDate
      : addRangeForm.startDate;
    const rangeList = generateDatesRange(addRangeForm.startDate, endD);
    if (rangeList.length === 0) return;

    const defTitik = Math.max(1, parseInt(editForm.jumlahTitik, 10) || 1);
    const defBanner = Math.max(0, parseInt(editForm.jumlahBanner, 10) || 0);
    setEditDates((prev) => {
      const map = new Map(prev.map((item) => [item.date, item]));
      rangeList.forEach((dStr) => {
        if (!map.has(dStr)) {
          map.set(dStr, { date: dStr, titik: defTitik, banner: defBanner });
        }
      });
      return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
    });
    setShowAddRangeBox(false);
  };

  const handleUpdateEditDateRow = (idx, field, value) => {
    setEditDates((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === 'date') return { ...row, date: value };
        if (field === 'titik') return { ...row, titik: Math.max(1, parseInt(value, 10) || 1) };
        if (field === 'banner') return { ...row, banner: Math.max(0, parseInt(value, 10) || 0) };
        return row;
      })
    );
  };

  const handleRemoveEditDateRow = (idx) => {
    setEditDates((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleApplyGlobalTitikBannerToAllDates = (targetField) => {
    if (editDates.length === 0) return;
    if (targetField === 'titik') {
      const val = Math.max(1, parseInt(editForm.jumlahTitik, 10) || 1);
      setEditDates((prev) => prev.map((r) => ({ ...r, titik: val })));
    } else if (targetField === 'banner') {
      const val = Math.max(0, parseInt(editForm.jumlahBanner, 10) || 0);
      setEditDates((prev) => prev.map((r) => ({ ...r, banner: val })));
    }
  };

  const handleSaveEdit = async () => {
    if (!editingPromo) return;

    // Bersihkan, deduplikasi, dan urutkan tanggal yang valid
    const dedupMap = new Map();
    editDates.forEach((row) => {
      const norm = normalizeDateToYMD(row.date);
      if (!norm) return;
      dedupMap.set(norm, {
        date: norm,
        titik: Math.max(1, parseInt(row.titik, 10) || 1),
        banner: Math.max(0, parseInt(row.banner, 10) || 0)
      });
    });
    const cleanSelectedDates = Array.from(dedupMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const cleanDateStrings = cleanSelectedDates.map((d) => d.date);

    // Hitung ringkasan titik, banner, hari, dan teks tanggalPromo
    const computedMaxTitik =
      cleanSelectedDates.length > 0
        ? Math.max(...cleanSelectedDates.map((d) => d.titik))
        : Math.max(1, parseInt(editForm.jumlahTitik, 10) || 1);
    const computedMaxBanner =
      cleanSelectedDates.length > 0
        ? Math.max(...cleanSelectedDates.map((d) => d.banner))
        : Math.max(0, parseInt(editForm.jumlahBanner, 10) || 0);
    const hasAnyBanner =
      cleanSelectedDates.some((d) => d.banner > 0) || computedMaxBanner > 0;
    const generatedTanggalPromo =
      cleanSelectedDates.length > 0
        ? buildTanggalPromoText(cleanSelectedDates)
        : editingPromo.tanggalPromo || 'tanggal ditentukan kemudian';

    const numericTransfer = parseInt(String(editForm.jumlahTransfer || '').replace(/\D/g, ''), 10) || 0;

    // Bangun payload update (aman: tidak pernah menyentuh buktiTransferUrl, status, pksDriveUrl, kruTicket)
    const updatePayload = {
      namaPerusahaan: editForm.namaPerusahaan,
      namaPenandaTangan: editForm.namaPenandaTangan,
      noHp: editForm.noHp,
      namaProduk: editForm.namaProduk,
      jumlahTitik: String(computedMaxTitik),
      jumlahBanner: String(computedMaxBanner),
      hasBanner: hasAnyBanner,
      jumlahHari: String(cleanSelectedDates.length || parseInt(editingPromo.jumlahHari, 10) || 0),
      selectedDates: cleanSelectedDates,
      dates: cleanDateStrings,
      tanggalPromo: generatedTanggalPromo,
      jumlahTransfer: editForm.jumlahTransfer,
      jumlahTransferNumeric: numericTransfer,
      tanggalTransfer: editForm.tanggalTransfer,
      updatedAt: new Date().toISOString()
    };

    // Jika promo sudah punya pecahan titik dengan daftar tanggal spesifik (alloc.dates),
    // bersihkan tanggal yang sudah dihapus admin agar tidak nyangkut di peta 81 titik
    if (Array.isArray(editingPromo.titikAllocations) && editingPromo.titikAllocations.length > 0 && cleanDateStrings.length > 0) {
      const validSet = new Set(cleanDateStrings);
      const hasAnyExplicitDates = editingPromo.titikAllocations.some(
        (a) => Array.isArray(a?.dates) && a.dates.length > 0
      );
      if (hasAnyExplicitDates) {
        updatePayload.titikAllocations = editingPromo.titikAllocations.map((a) => {
          if (!Array.isArray(a?.dates) || a.dates.length === 0) return a;
          const kept = a.dates.filter((d) => validSet.has(normalizeDateToYMD(d)));
          return { ...a, dates: kept.length > 0 ? kept : cleanDateStrings };
        });
      }
    }

    setIsSavingEdit(true);
    try {
      const docRef = doc(db, 'promoList', editingPromo.id);
      await updateDoc(docRef, updatePayload);
      if (selectedPromo && selectedPromo.id === editingPromo.id) {
        setSelectedPromo((prev) => (prev ? { ...prev, ...updatePayload } : prev));
      }
      setEditingPromo(null);
    } catch (err) {
      console.error("Gagal mengupdate data:", err);
      alert("Gagal menyimpan perubahan data.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  // --- UPLOAD TAMBAHAN PROMO (Banner Tambahan / Spanduk / Titik / Lainnya) ---
  const openTambahanModal = (promo) => {
    const todayStr = addDaysToYMD('', 0);
    setTambahanTargetPromo(promo);
    setTambahanForm({
      jenis: 'Banner Tambahan',
      jumlahItem: '1',
      jumlahHari: '1',
      nominal: String(Number(tarif.hargaBanner) || 100000),
      tanggalTransfer: todayStr,
      keterangan: ''
    });
    setTambahanPreviewUrl('');
  };

  const handleTambahanFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Hanya file gambar (JPG, PNG, WEBP) yang diperbolehkan.');
      e.target.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      alert('Ukuran file maksimal 15MB.');
      e.target.value = '';
      return;
    }
    try {
      const compressed = await compressTambahanImage(file);
      setTambahanPreviewUrl(compressed);
    } catch (err) {
      console.error(err);
      alert('Gagal memproses gambar bukti transfer tambahan.');
    }
  };

  const handleSaveTambahan = async (e) => {
    e.preventDefault();
    if (!tambahanTargetPromo) return;
    const nominalNum = parseInt(String(tambahanForm.nominal || '').replace(/\D/g, ''), 10) || 0;
    if (nominalNum <= 0) {
      alert('Nominal transfer tambahan wajib diisi lebih dari 0.');
      return;
    }
    if (!tambahanForm.tanggalTransfer) {
      alert('Tanggal transfer tambahan wajib diisi agar bisa ditarik oleh sistem rekap.');
      return;
    }

    setIsSavingTambahan(true);
    try {
      const tId = `tmb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const hasBukti = Boolean(tambahanPreviewUrl);

      // 1. Simpan gambar bukti ke koleksi terpisah (aman dari batas 1MB dokumen promoList)
      if (hasBukti) {
        await setDoc(doc(db, 'promoTambahanBukti', `${tambahanTargetPromo.id}_${tId}`), {
          promoId: tambahanTargetPromo.id,
          tambahanId: tId,
          buktiUrl: tambahanPreviewUrl,
          uploadedAt: new Date().toISOString()
        });
      }

      // 2. Tambahkan metadata tambahan ke array tambahanList pada dokumen promoList
      const newEntry = {
        id: tId,
        jenis: tambahanForm.jenis || 'Banner Tambahan',
        jumlahItem: Math.max(0, parseInt(tambahanForm.jumlahItem, 10) || 0),
        jumlahHari: Math.max(1, parseInt(tambahanForm.jumlahHari, 10) || 1),
        nominal: nominalNum,
        tanggalTransfer: tambahanForm.tanggalTransfer,
        keterangan: (tambahanForm.keterangan || '').trim(),
        hasBukti,
        status: 'Terverifikasi',
        createdAt: new Date().toISOString()
      };

      const existingList = Array.isArray(tambahanTargetPromo.tambahanList)
        ? tambahanTargetPromo.tambahanList
        : [];
      const updatedList = [...existingList, newEntry];

      await updateDoc(doc(db, 'promoList', tambahanTargetPromo.id), {
        tambahanList: updatedList,
        updatedAt: new Date().toISOString()
      });

      if (selectedPromo && selectedPromo.id === tambahanTargetPromo.id) {
        setSelectedPromo((prev) => (prev ? { ...prev, tambahanList: updatedList } : prev));
      }
      setTambahanTargetPromo(null);
      setTambahanPreviewUrl('');
    } catch (err) {
      console.error('Gagal menyimpan upload tambahan promo:', err);
      alert('Gagal menyimpan data tambahan promo: ' + (err.message || err));
    } finally {
      setIsSavingTambahan(false);
    }
  };

  const handleViewTambahanBukti = async (promo, item) => {
    if (!item?.hasBukti) return;
    setLoadingTambahanBuktiId(item.id);
    try {
      const snap = await getDoc(doc(db, 'promoTambahanBukti', `${promo.id}_${item.id}`));
      if (snap.exists() && snap.data()?.buktiUrl) {
        setPreviewTambahanBukti({
          title: `${item.jenis || 'Tambahan Promo'} — ${promo.namaPerusahaan || ''}`,
          subtitle: `${formatRupiah(item.nominal)} • Tgl Transfer: ${item.tanggalTransfer || '-'}${item.keterangan ? ` • ${item.keterangan}` : ''}`,
          src: snap.data().buktiUrl
        });
      } else {
        alert('File bukti transfer tambahan tidak ditemukan.');
      }
    } catch (err) {
      console.error('Gagal memuat bukti tambahan:', err);
      alert('Gagal memuat bukti transfer tambahan.');
    } finally {
      setLoadingTambahanBuktiId(null);
    }
  };

  // Helper: Bangun HTML Dokumen Bukti Transfer Tambahan Promo (1 halaman rapi, rata titik dua)
  const buildBuktiTambahanDocHtml = (promo, item, base64data, forPrint = false) => {
    const esc = (s = '') =>
      String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const qtyInfo =
      Number(item.jumlahItem) > 0
        ? ` (${item.jumlahItem} unit × ${item.jumlahHari || 1} hari)`
        : '';
    const jenisLengkap = `${item.jenis || 'Tambahan Promo'}${qtyInfo}`;
    const nominalText = formatRupiah(item.nominal || 0);

    if (forPrint) {
      return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Bukti Transfer Tambahan - ${esc(promo.namaPerusahaan || 'TMR')}</title>
  <style>
    @page { size: A4 portrait; margin: 1.5cm 1.5cm 1.2cm 1.5cm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; color: #111827; background: #f3f4f6; }
    .bar { max-width: 780px; margin: 12px auto; display: flex; justify-content: flex-end; gap: 8px; }
    .btn { background: #059669; color: #fff; border: none; padding: 9px 18px; border-radius: 8px; font-weight: 800; cursor: pointer; font-size: 13px; }
    .page {
      width: 210mm; min-height: 297mm; margin: 0 auto 20px auto; background: #ffffff;
      padding: 1.5cm 1.5cm 1.2cm 1.5cm; box-shadow: 0 4px 20px rgba(0,0,0,0.12);
      display: flex; flex-direction: column;
    }
    .hdr { text-align: center; border-bottom: 2px solid #059669; padding-bottom: 8px; margin-bottom: 12px; }
    .hdr h2 { margin: 0 0 2px 0; font-size: 16pt; color: #064e3b; letter-spacing: 0.5px; }
    .hdr h3 { margin: 0; font-size: 11.5pt; color: #059669; letter-spacing: 1.8px; }
    .meta { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11pt; }
    .meta td { padding: 3px 2px; vertical-align: top; }
    .meta td.lbl { width: 175px; font-weight: 700; color: #1f2937; white-space: nowrap; }
    .meta td.sep { width: 14px; font-weight: 700; text-align: center; }
    .meta td.val { font-weight: 600; color: #111827; }
    .img-wrap {
      flex: 1; border: 1.5px dashed #059669; border-radius: 8px; padding: 8px;
      display: flex; align-items: center; justify-content: center; overflow: hidden;
      min-height: 140mm; max-height: 192mm;
    }
    .img-wrap img {
      max-width: 100%; max-height: 186mm; width: auto; height: auto; object-fit: contain;
      filter: contrast(1.08) brightness(1.01);
    }
    @media print {
      html, body { background: #ffffff; }
      .bar { display: none !important; }
      .page { width: 100%; min-height: auto; height: 268mm; margin: 0; padding: 0; box-shadow: none; }
      .img-wrap { max-height: 195mm; }
      .img-wrap img { max-height: 190mm; }
    }
  </style>
</head>
<body>
  <div class="bar">
    <button class="btn" onclick="window.print()">🖨️ Cetak / Simpan PDF (1 Halaman)</button>
  </div>
  <div class="page">
    <div class="hdr">
      <h2>TAMAN MARGASATWA RAGUNAN</h2>
      <h3>BUKTI TRANSFER TAMBAHAN PROMO</h3>
    </div>
    <table class="meta">
      <tr><td class="lbl">Nama Perusahaan</td><td class="sep">:</td><td class="val">${esc(promo.namaPerusahaan || '-')}</td></tr>
      <tr><td class="lbl">Jenis Produk</td><td class="sep">:</td><td class="val">${esc(promo.namaProduk || '-')}</td></tr>
      <tr><td class="lbl">Jenis Tambahan</td><td class="sep">:</td><td class="val"><b>${esc(jenisLengkap)}</b></td></tr>
      <tr><td class="lbl">Tanggal Pelaksanaan</td><td class="sep">:</td><td class="val">${esc(promo.tanggalPromo || '-')}</td></tr>
      <tr><td class="lbl">Tanggal Transfer</td><td class="sep">:</td><td class="val">${esc(item.tanggalTransfer || '-')}</td></tr>
      <tr><td class="lbl">Nominal Transfer</td><td class="sep">:</td><td class="val"><b>${esc(nominalText)}</b></td></tr>
      ${item.keterangan ? `<tr><td class="lbl">Keterangan</td><td class="sep">:</td><td class="val">${esc(item.keterangan)}</td></tr>` : ''}
    </table>
    <div class="img-wrap">
      ${base64data ? `<img src="${base64data}" alt="Bukti Transfer Tambahan" />` : `<div style="color:#6b7280;font-weight:700;">Tidak ada lampiran gambar bukti transfer.</div>`}
    </div>
  </div>
</body>
</html>`;
    }

    // Format HTML untuk Google Docs (auto-convert di Google Drive, identik gaya dengan Bukti Transfer utama)
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <title>Bukti Transfer Tambahan - ${esc(promo.namaPerusahaan || 'TMR')}</title>
</head>
<body style="font-family: Arial, sans-serif; color: #111827;">
  <div style="text-align: center;">
    <h2 style="color: #064e3b; margin: 0 0 4px 0;">TAMAN MARGASATWA RAGUNAN</h2>
    <h3 style="color: #059669; letter-spacing: 2px; margin: 0 0 8px 0;">BUKTI TRANSFER TAMBAHAN PROMO</h3>
    <hr style="border: 1px solid #059669;" />
    <table style="width: 100%; border-collapse: collapse; text-align: left; margin: 14px 0; font-size: 12pt;">
      <tr><td style="width: 190px; padding: 3px 0; font-weight: bold;">Nama Perusahaan</td><td style="width: 14px;">:</td><td>${esc(promo.namaPerusahaan || '-')}</td></tr>
      <tr><td style="padding: 3px 0; font-weight: bold;">Jenis Produk</td><td>:</td><td>${esc(promo.namaProduk || '-')}</td></tr>
      <tr><td style="padding: 3px 0; font-weight: bold;">Jenis Tambahan</td><td>:</td><td><b>${esc(jenisLengkap)}</b></td></tr>
      <tr><td style="padding: 3px 0; font-weight: bold;">Tanggal Pelaksanaan</td><td>:</td><td>${esc(promo.tanggalPromo || '-')}</td></tr>
      <tr><td style="padding: 3px 0; font-weight: bold;">Tanggal Transfer</td><td>:</td><td>${esc(item.tanggalTransfer || '-')}</td></tr>
      <tr><td style="padding: 3px 0; font-weight: bold;">Nominal Transfer</td><td>:</td><td><b>${esc(nominalText)}</b></td></tr>
      ${item.keterangan ? `<tr><td style="padding: 3px 0; font-weight: bold;">Keterangan</td><td>:</td><td>${esc(item.keterangan)}</td></tr>` : ''}
    </table>
    <div style="border: 2px dashed #059669; padding: 8px; text-align: center;">
      ${base64data ? `<img src="${base64data}" alt="Bukti Transfer Tambahan" style="max-width: 100%; max-height: 620px; object-fit: contain;" />` : `<p style="color: #6b7280;">Belum ada lampiran gambar bukti transfer.</p>`}
    </div>
  </div>
</body>
</html>`;
  };

  // Cetak / Simpan PDF 1 Halaman Bukti Transfer Tambahan (langsung tanpa perlu login Google Drive)
  const handlePrintBuktiTambahan = async (promo, item) => {
    setGeneratingTambahanDocId(item.id);
    try {
      let base64data = '';
      if (item.hasBukti) {
        const snap = await getDoc(doc(db, 'promoTambahanBukti', `${promo.id}_${item.id}`));
        if (snap.exists() && snap.data()?.buktiUrl) {
          base64data = snap.data().buktiUrl;
        }
      }
      const html = buildBuktiTambahanDocHtml(promo, item, base64data, true);
      const w = window.open('', '_blank', 'width=900,height=820');
      if (!w) {
        alert('Pop-up diblokir browser. Izinkan pop-up untuk mencetak Dokumen Bukti Transfer Tambahan.');
        return;
      }
      w.document.open();
      w.document.write(html);
      w.document.close();
    } catch (err) {
      console.error('Gagal cetak dokumen bukti tambahan:', err);
      alert('Gagal membuka dokumen cetak bukti transfer tambahan.');
    } finally {
      setGeneratingTambahanDocId(null);
    }
  };

  // Buat & Simpan Google Doc Bukti Transfer Tambahan ke Google Drive
  const handleGenerateDocBuktiTambahan = async (promo, item) => {
    setGeneratingTambahanDocId(item.id);
    try {
      let base64data = '';
      if (item.hasBukti) {
        const snap = await getDoc(doc(db, 'promoTambahanBukti', `${promo.id}_${item.id}`));
        if (snap.exists() && snap.data()?.buktiUrl) {
          base64data = snap.data().buktiUrl;
        }
      }
      if (!base64data) {
        alert('Bukti transfer tambahan belum diunggah.');
        return;
      }

      const htmlContent = buildBuktiTambahanDocHtml(promo, item, base64data, false);
      const htmlBlob = new Blob([htmlContent], { type: 'text/html' });

      const safeName = (promo.namaPerusahaan || 'TMR').replace(/[^a-zA-Z0-9]/g, '_');
      const safeJenis = (item.jenis || 'Tambahan').replace(/[^a-zA-Z0-9]/g, '_');
      const finalFileName = `Bukti_Transfer_${safeJenis}_${safeName}`;

      // Upload ke Google Drive (otomatis convert ke Google Docs)
      const docUrl = await uploadToGoogleDrive(htmlBlob, finalFileName, null, null);

      // Simpan link buktiDocUrl pada item tambahan terkait di promoList
      const existingList = Array.isArray(promo.tambahanList) ? promo.tambahanList : [];
      const updatedList = existingList.map((x) =>
        x.id === item.id ? { ...x, buktiDocUrl: docUrl } : x
      );
      await updateDoc(doc(db, 'promoList', promo.id), {
        tambahanList: updatedList,
        updatedAt: new Date().toISOString()
      });
      if (selectedPromo && selectedPromo.id === promo.id) {
        setSelectedPromo((prev) => (prev ? { ...prev, tambahanList: updatedList } : prev));
      }

      window.open(docUrl, '_blank');
    } catch (err) {
      console.error('Gagal membuat Google Doc bukti tambahan:', err);
      alert('Gagal membuat dokumen Google Doc Bukti Transfer Tambahan. Pastikan koneksi internet & izin Google Drive aktif.');
    } finally {
      setGeneratingTambahanDocId(null);
    }
  };

  const handleDeleteTambahan = async (promo, item) => {
    if (!window.confirm(`Hapus catatan tambahan "${item.jenis}" (${formatRupiah(item.nominal)})?`)) return;
    try {
      const existingList = Array.isArray(promo.tambahanList) ? promo.tambahanList : [];
      const updatedList = existingList.filter((x) => x.id !== item.id);
      await updateDoc(doc(db, 'promoList', promo.id), {
        tambahanList: updatedList,
        updatedAt: new Date().toISOString()
      });
      if (item.hasBukti) {
        try {
          await deleteDoc(doc(db, 'promoTambahanBukti', `${promo.id}_${item.id}`));
        } catch {
          // Abaikan jika dokumen bukti sudah tidak ada
        }
      }
      if (selectedPromo && selectedPromo.id === promo.id) {
        setSelectedPromo((prev) => (prev ? { ...prev, tambahanList: updatedList } : prev));
      }
    } catch (err) {
      console.error('Gagal menghapus tambahan promo:', err);
      alert('Gagal menghapus data tambahan promo.');
    }
  };

  const renderSidebar = () => {
    const isSearchActive = Boolean(trimmedSearchQuery) && !selectedDate && !selectedPromo;

    if (!isSearchActive && !selectedPromo && !selectedDate) {
      return (
        <div className="bg-white/50 backdrop-blur-sm rounded-3xl border border-emerald-100 flex flex-col items-center justify-center h-full text-center p-8">
          <div className="w-20 h-20 bg-emerald-50 text-emerald-300 rounded-full flex items-center justify-center mb-4">
            <Info size={40} />
          </div>
          <h3 className="text-lg font-bold text-emerald-900 mb-2">Pilih Jadwal</h3>
          <p className="text-sm font-semibold text-emerald-700/60">Klik pada tanggal kalender yang memiliki indikator promo atau gunakan kolom pencarian untuk mencari inputan promo.</p>
        </div>
      );
    }

    const liveSelectedPromo = selectedPromo
      ? promoList.find((x) => x.id === selectedPromo.id) || selectedPromo
      : null;

    const promosToDisplay = selectedDate
      ? getPromosForDate(selectedDate)
      : liveSelectedPromo
      ? [liveSelectedPromo]
      : searchMatchedPromos;

    if (!promosToDisplay || promosToDisplay.length === 0) {
      if (isSearchActive) {
        return (
          <div className="bg-white rounded-3xl shadow-lg border border-emerald-100 flex flex-col items-center justify-center h-full text-center p-8">
            <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mb-4">
              <Search size={30} />
            </div>
            <h3 className="text-base font-black text-slate-800 mb-1">Promo Tidak Ditemukan</h3>
            <p className="text-xs font-semibold text-slate-500 mb-4">
              Tidak ada data promo yang cocok dengan kata kunci &ldquo;{trimmedSearchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-all"
            >
              Reset Pencarian
            </button>
          </div>
        );
      }
      return null;
    }

    const totalPT = promosToDisplay.length;
    const totalTitik = promosToDisplay.reduce((sum, p) => sum + (parseInt(p?.jumlahTitik) || 1), 0);
    const totalBanner = promosToDisplay.reduce((sum, p) => sum + (parseInt(p?.jumlahBanner) || 0), 0);

    return (
      <div className="bg-white rounded-3xl shadow-lg border border-emerald-100 flex flex-col h-full overflow-hidden animate-in fade-in slide-in-from-right-4">
        <div className="p-6 bg-emerald-50/50 border-b border-emerald-100 flex items-start justify-between">
          <div>
            <div className="text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-block mb-3 bg-emerald-200 text-emerald-800">
              {selectedDate
                ? (viewMode === 'transfer'
                    ? `Jadwal Transfer: ${selectedDate.getDate()} ${monthNames[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`
                    : `${selectedDate.getDate()} ${monthNames[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`)
                : isSearchActive
                ? `Hasil Pencarian: "${trimmedSearchQuery}"`
                : 'Detail Promo'}
            </div>
            <h2 className="text-xl font-black text-emerald-950">
              {isSearchActive
                ? `Ditemukan ${totalPT} Promo`
                : viewMode === 'promo'
                ? `Total ${totalPT} Mitra`
                : `Transfer: ${totalPT} Mitra`}
            </h2>
            {(viewMode === 'promo' || isSearchActive) && (
              <p className="text-sm font-semibold text-emerald-700">Total: {totalTitik} Titik, {totalBanner} Banner</p>
            )}
          </div>
          <button
            onClick={() => {
              setSelectedPromo(null);
              setSelectedDate(null);
              if (isSearchActive) setSearchQuery('');
            }}
            className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
            title={isSearchActive ? 'Bersihkan pencarian' : 'Tutup detail'}
          >
            <X size={20} />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50">
          {promosToDisplay.map((p, idx) => (
            <div key={p.id || idx} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h3 className="font-black text-emerald-950 text-lg">{p?.namaPerusahaan || '-'}</h3>
                  <p className="text-sm font-semibold text-emerald-700">{p?.namaProduk || '-'}</p>
                </div>
                <span className={`text-[10px] font-black px-2 py-1 rounded-md uppercase ${p?.status === 'Terverifikasi' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  {p?.status || 'Belum Verifikasi'}
                </span>
              </div>

              {(isSearchActive || (!selectedDate && liveSelectedPromo)) && (() => {
                const pDates = extractPromoDates(p);
                const firstDateStr = pDates[0] || p?.tanggalTransfer || '';
                return (
                  <div className="mb-3 bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 text-xs">
                      <span className="block text-[10px] font-black uppercase text-emerald-700">Jadwal Pelaksanaan</span>
                      <span className="font-bold text-slate-800 break-words">
                        {pDates.length > 0 ? formatDatesSummary(pDates) : (p?.tanggalPromo || '-')}
                      </span>
                      {p?.tanggalTransfer && (
                        <span className="block text-[10px] font-semibold text-slate-500 mt-0.5">
                          Tgl Transfer: {p.tanggalTransfer}
                        </span>
                      )}
                    </div>
                    {firstDateStr && /^\d{4}-\d{2}-\d{2}$/.test(firstDateStr) && (
                      <button
                        type="button"
                        onClick={() => {
                          const [y, m, d] = firstDateStr.split('-').map(Number);
                          const targetDt = new Date(y, m - 1, d);
                          setCurrentDate(new Date(y, m - 1, 1));
                          setSelectedDate(targetDt);
                          setSelectedPromo(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black shrink-0 transition-all"
                        title="Lihat tanggal promo ini di kalender"
                      >
                        Ke Kalender
                      </button>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-2 mb-4">
                <div className="bg-slate-50 p-2 rounded-lg">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Titik Lokasi</span>
                  <span className="text-sm font-bold text-slate-800">{p?.jumlahTitik || 1} Titik</span>
                </div>
                <div className="bg-slate-50 p-2 rounded-lg">
                  <span className="block text-[10px] font-bold text-slate-400 uppercase">Jumlah Banner</span>
                  <span className="text-sm font-bold text-slate-800">{p?.jumlahBanner || 0} Buah</span>
                </div>
                
                {viewMode === 'transfer' && (
                  <>
                    <div className="bg-slate-50 p-2 rounded-lg col-span-2 flex justify-between items-center">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Tanggal Transfer</span>
                      <span className="text-sm font-bold text-slate-800">{p?.tanggalTransfer || '-'}</span>
                    </div>
                    <div className="bg-slate-50 p-2 rounded-lg col-span-2 flex justify-between items-center">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Tanggal Pelaksanaan</span>
                      <span className="text-sm font-bold text-slate-800">{p?.tanggalPromo || '-'}</span>
                    </div>
                    <div className="bg-slate-50 p-2 rounded-lg col-span-2 flex justify-between items-center">
                      <span className="block text-[10px] font-bold text-slate-400 uppercase">Nominal Transfer</span>
                      <span className="text-sm font-black text-emerald-600">Rp {p?.jumlahTransfer || 0}</span>
                    </div>
                  </>
                )}
              </div>

              {/* DATA PENGAJU PROMO LENGKAP & KONTAK HUBUNGI */}
              <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-3 mb-4 shadow-sm">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800">
                    Data Pengaju Promo (Kontak)
                  </span>
                  {p?.noHp && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-900">
                      Kontak Siap
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-slate-800 truncate">{p?.namaPenandaTangan || 'Nama pengaju belum diisi'}</p>
                    <p className="text-xs font-mono font-bold text-slate-500">{p?.noHp || 'No HP belum diisi'}</p>
                  </div>
                  {p?.noHp && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`https://wa.me/${String(p.noHp).replace(/\D/g, '').replace(/^0/, '62')}?text=${encodeURIComponent(
                          `Halo Bapak/Ibu ${p.namaPenandaTangan || ''}, kami dari pihak Pengelola Taman Margasatwa Ragunan ingin menghubungi terkait permohonan promo ${p.namaProduk || ''} (${p.namaPerusahaan || ''})...`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm transition-all"
                        title="Hubungi via WhatsApp"
                      >
                        <Phone size={12} /> WA
                      </a>
                      <a
                        href={`tel:${String(p.noHp).replace(/\D/g, '')}`}
                        className="p-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs transition-all"
                        title="Telepon Langsung"
                      >
                        <Phone size={12} />
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {viewMode === 'transfer' && p?.buktiTransferUrl && (
                <div className="mb-4">
                  <a href={p.buktiTransferUrl} target="_blank" rel="noreferrer" className="block rounded-xl overflow-hidden border border-slate-200 hover:shadow-sm">
                    <div className="h-24 bg-cover bg-center" style={{backgroundImage: `url(${p.buktiTransferUrl})`}}></div>
                  </a>
                </div>
              )}

              {/* RIWAYAT UPLOAD TAMBAHAN PROMO (Banner / Spanduk / Titik Mendadak) */}
              {Array.isArray(p?.tambahanList) && p.tambahanList.length > 0 && (
                <div className="mb-4 bg-violet-50/70 border border-violet-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-violet-900">
                      Tambahan Promo ({p.tambahanList.length}) • Masuk API Rekap
                    </span>
                    <span className="text-[11px] font-black text-violet-800">
                      +{formatRupiah(p.tambahanList.reduce((s, x) => s + (Number(x.nominal) || 0), 0))}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {p.tambahanList.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white border border-violet-200/80 rounded-lg p-2 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-black text-slate-900 leading-tight">
                            {item.jenis}
                            {Number(item.jumlahItem) > 0 && (
                              <span className="text-violet-700"> ({item.jumlahItem} unit &times; {item.jumlahHari || 1} hr)</span>
                            )}
                          </div>
                          <div className="text-[11px] font-bold text-emerald-700 mt-0.5">
                            {formatRupiah(item.nominal)} &bull; <span className="text-slate-500">Tgl Tf: {item.tanggalTransfer || '-'}</span>
                          </div>
                          {item.keterangan && (
                            <div className="text-[10px] font-semibold text-slate-500 mt-0.5 break-words">
                              {item.keterangan}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <div className="flex items-center gap-1">
                            {item.hasBukti && (
                              <button
                                type="button"
                                onClick={() => handleViewTambahanBukti(p, item)}
                                disabled={loadingTambahanBuktiId === item.id}
                                className="px-2 py-1 rounded-md bg-violet-100 hover:bg-violet-200 text-violet-900 text-[10px] font-black flex items-center gap-1 transition-all"
                                title="Lihat foto bukti transfer tambahan"
                              >
                                {loadingTambahanBuktiId === item.id ? <Loader2 size={11} className="animate-spin" /> : <Eye size={11} />}
                                Bukti
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteTambahan(p, item)}
                              className="p-1 rounded-md text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                              title="Hapus tambahan ini"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>

                          {/* Tombol Dokumen Bukti Transfer Tambahan (Cetak 1 Hal + Google Doc) */}
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handlePrintBuktiTambahan(p, item)}
                              disabled={generatingTambahanDocId === item.id}
                              className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black flex items-center gap-1 transition-all"
                              title="Cetak / Simpan PDF Dokumen Bukti Transfer Tambahan (1 Halaman)"
                            >
                              {generatingTambahanDocId === item.id ? <Loader2 size={10} className="animate-spin" /> : <Download size={10} />}
                              Cetak Doc
                            </button>
                            {item.buktiDocUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => window.open(item.buktiDocUrl, '_blank')}
                                  className="px-2 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black transition-all"
                                  title="Buka Google Doc Bukti Transfer Tambahan"
                                >
                                  Buka GDoc
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleGenerateDocBuktiTambahan(p, item)}
                                  disabled={generatingTambahanDocId === item.id}
                                  className="px-1.5 py-1 rounded-md bg-white border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-[10px] font-black transition-all"
                                  title="Buat ulang Google Doc Bukti Transfer Tambahan"
                                >
                                  Ulang
                                </button>
                              </>
                            ) : item.hasBukti ? (
                              <button
                                type="button"
                                onClick={() => handleGenerateDocBuktiTambahan(p, item)}
                                disabled={generatingTambahanDocId === item.id}
                                className="px-2 py-1 rounded-md bg-white border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-[10px] font-black flex items-center gap-1 transition-all"
                                title="Buat & Simpan Google Doc Bukti Transfer Tambahan ke Drive"
                              >
                                <Download size={10} /> GDoc
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2 mt-4">
                {/* Tombol Cek Lokasi di Peta */}
                <button 
                  type="button"
                  onClick={() => {
                    let dateStr = null;
                    if (selectedDate) {
                      dateStr = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
                    } else {
                      const pDates = extractPromoDates(p);
                      if (pDates.length > 0) {
                        dateStr = pDates[0];
                      }
                    }
                    setMapTargetDate(dateStr);
                    setShowMapModal(true);
                  }}
                  className="w-full py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-2 border-emerald-300 rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition-all shadow-sm"
                >
                  <MapPin size={16} className="text-emerald-700" /> Lihat Posisi Titik di Peta
                </button>

                {/* Tombol Kartu Tanda Kru Promo & Kuitansi Tiket */}
                <button
                  type="button"
                  onClick={() => {
                    setKruTargetPromoId(p.id);
                    setViewMode('kartuKru');
                  }}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition-all shadow-sm"
                >
                  <BadgeCheck size={16} className="text-emerald-400" />
                  Kartu Kru &amp; Tiket ({p?.kruTicket?.jumlahKru ? `${p.kruTicket.jumlahKru} Kru` : 'Atur'})
                </button>

                {/* Tombol Upload Tambahan Promo (Banner / Spanduk / Titik Mendadak -> Otomatis masuk API Rekap) */}
                <button
                  type="button"
                  onClick={() => openTambahanModal(p)}
                  className="w-full py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition-all shadow-sm"
                >
                  <Upload size={16} />
                  Upload Tambahan (Banner / Lainnya)
                </button>

                {p?.status !== 'Terverifikasi' && (
                  <button onClick={() => handleVerifikasi(p.id)} className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 text-sm">
                    <CheckCircle2 size={16} /> Verifikasi
                  </button>
                )}
                {p.pksDriveUrl ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button 
                      onClick={() => window.open(p.pksDriveUrl, '_blank')}
                      className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 text-sm"
                    >
                      Buka Google Doc
                    </button>
                    <button 
                      onClick={() => handleGenerateSurat(p)}
                      disabled={isGenerating}
                      className="w-full py-2 bg-white border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-xl font-bold flex items-center justify-center gap-2 text-sm"
                    >
                      {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                      Buat Ulang PKS
                    </button>
                  </div>
                ) : (
                  <button 
                    onClick={() => handleGenerateSurat(p)}
                    disabled={isGenerating}
                    className="w-full py-2 bg-white border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-xl font-bold flex items-center justify-center gap-2 text-sm"
                  >
                    {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    Buat & Simpan ke Drive
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2 mt-2">
                  {p.buktiTransferDocUrl ? (
                    <>
                      <button 
                        onClick={() => window.open(p.buktiTransferDocUrl, '_blank')}
                        className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 text-sm"
                      >
                        Buka Doc Bukti
                      </button>
                      <button 
                        onClick={() => handleGenerateBuktiTransfer(p)}
                        disabled={isGenerating}
                        className="w-full py-2 bg-white border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-xl font-bold flex items-center justify-center gap-2 text-sm"
                      >
                        {isGenerating ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                        Buat Ulang Bukti
                      </button>
                    </>
                  ) : (
                    <button 
                      onClick={() => handleGenerateBuktiTransfer(p)}
                      disabled={isGenerating}
                      className="w-full py-2 bg-white border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-xl font-bold flex items-center justify-center gap-2 text-sm col-span-2 lg:col-span-1"
                    >
                      <Download size={16} /> Bukti Transfer
                    </button>
                  )}

                  <button 
                    onClick={() => handleGenerateKwitansi(p)}
                    disabled={isGenerating}
                    className="w-full py-2 bg-white border-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-xl font-bold flex items-center justify-center gap-2 text-sm col-span-2 lg:col-span-1"
                  >
                    <Download size={16} /> Kwitansi
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-2">
                  <button 
                    onClick={() => handleEditClick(p)}
                    className="w-full py-2 bg-white border-2 border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition-all"
                  >
                    <Edit size={16} /> Edit Data
                  </button>

                  <button 
                    onClick={() => handleDeleteClick(p)}
                    className="w-full py-2 bg-white border-2 border-rose-500 text-rose-600 hover:bg-rose-50 rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition-all"
                  >
                    <Trash2 size={16} /> Hapus
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 bg-[#F4F7F4] flex flex-col h-screen overflow-hidden">
      {/* Password Lock Modal */}
      {passwordModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form onSubmit={verifyPasswordAndExecute} className="bg-white p-6 rounded-3xl shadow-xl max-w-sm w-full animate-in fade-in zoom-in-95 space-y-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-black text-rose-950 flex items-center gap-2">
                <Lock className="text-rose-600" size={20} /> Autentikasi Diperlukan
              </h3>
              <button type="button" onClick={() => { setPasswordModalOpen(false); setAuthPassword(''); }} className="text-slate-400 hover:bg-slate-100 p-2 rounded-xl transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <p className="text-xs font-bold text-rose-600 bg-rose-50 p-3 rounded-xl border border-rose-100">
              Data ini berada di tanggal yang sudah lewat. Silakan masukkan password login Anda untuk mengizinkan perubahan.
            </p>
            
            <div>
               <input 
                 required 
                 type="password" 
                 value={authPassword} 
                 onChange={e => setAuthPassword(e.target.value)} 
                 placeholder="Masukkan password admin" 
                 className="w-full px-4 py-2.5 border-2 border-rose-200 rounded-xl text-sm focus:ring-4 focus:ring-rose-500/10 focus:border-rose-600 outline-none font-semibold text-rose-950 bg-white placeholder:text-rose-300" 
               />
            </div>
            
            <button 
              type="submit"
              disabled={isVerifyingPassword}
              className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black shadow-[0_4px_12px_rgba(225,29,72,0.2)] transition-all flex items-center justify-center gap-2"
            >
              {isVerifyingPassword ? <Loader2 size={16} className="animate-spin" /> : "Verifikasi & Lanjutkan"}
            </button>
          </form>
        </div>
      )}

      {/* Preview Bukti Transfer Tambahan Promo Modal */}
      {previewTambahanBukti && (
        <div
          onClick={() => setPreviewTambahanBukti(null)}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl shadow-2xl max-w-xl w-full overflow-hidden animate-in fade-in zoom-in-95"
          >
            <div className="px-5 py-4 bg-violet-950 text-white flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-black">{previewTambahanBukti.title}</h4>
                <p className="text-xs text-violet-200 font-semibold mt-0.5">{previewTambahanBukti.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTambahanBukti(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewTambahanBukti.src}
                alt="Bukti Transfer Tambahan"
                className="max-w-full max-h-[68vh] rounded-xl object-contain shadow-md"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Upload Tambahan Promo (Banner / Spanduk / Titik / Lainnya) */}
      {tambahanTargetPromo && (() => {
        const qtyItem = Math.max(0, parseInt(tambahanForm.jumlahItem, 10) || 0);
        const qtyHari = Math.max(1, parseInt(tambahanForm.jumlahHari, 10) || 1);
        const jenisLower = String(tambahanForm.jenis || '').toLowerCase();
        const unitRate = jenisLower.includes('titik')
          ? (Number(tarif.hargaTitik) || 1000000)
          : (jenisLower.includes('banner') || jenisLower.includes('spanduk'))
          ? (Number(tarif.hargaBanner) || 100000)
          : 0;
        const estAuto = unitRate > 0 && qtyItem > 0 ? unitRate * qtyItem * qtyHari : 0;

        return (
          <div className="fixed inset-0 bg-black/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveTambahan}
              className="bg-white p-5 sm:p-6 rounded-3xl shadow-xl max-w-lg w-full animate-in fade-in zoom-in-95 max-h-[92vh] overflow-y-auto space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-black text-violet-950 flex items-center gap-2">
                    <Upload className="text-violet-600" size={22} /> Upload Tambahan Promo
                  </h3>
                  <p className="text-xs font-bold text-slate-500 mt-0.5">
                    {tambahanTargetPromo.namaPerusahaan} &bull; {tambahanTargetPromo.namaProduk}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTambahanTargetPromo(null)}
                  className="text-slate-400 hover:bg-slate-100 p-2 rounded-xl transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="bg-violet-50 border border-violet-200 rounded-xl p-3 text-[11px] font-bold text-violet-900">
                Data &amp; bukti transfer tambahan ini otomatis muncul sebagai transaksi tersendiri di <b>API Promo (`/api/promo`)</b> sesuai <b>Tanggal Transfer Tambahan</b> sehingga langsung terbaca oleh web <b>sistem-rekap-tmr</b>.
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase mb-1">Jenis Tambahan</label>
                  <select
                    value={tambahanForm.jenis}
                    onChange={(e) => {
                      const nextJenis = e.target.value;
                      const nextLower = nextJenis.toLowerCase();
                      const nextRate = nextLower.includes('titik')
                        ? (Number(tarif.hargaTitik) || 1000000)
                        : (nextLower.includes('banner') || nextLower.includes('spanduk'))
                        ? (Number(tarif.hargaBanner) || 100000)
                        : 0;
                      const qItem = Math.max(0, parseInt(tambahanForm.jumlahItem, 10) || 0);
                      const qHari = Math.max(1, parseInt(tambahanForm.jumlahHari, 10) || 1);
                      setTambahanForm((prev) => ({
                        ...prev,
                        jenis: nextJenis,
                        nominal: nextRate > 0 && qItem > 0 ? String(nextRate * qItem * qHari) : prev.nominal
                      }));
                    }}
                    className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-violet-500 outline-none bg-white"
                  >
                    <option value="Banner Tambahan">Banner Tambahan</option>
                    <option value="Spanduk Tambahan">Spanduk Tambahan</option>
                    <option value="Titik Tambahan">Titik Promo Tambahan</option>
                    <option value="Listrik / Fasilitas Tambahan">Listrik / Fasilitas Tambahan</option>
                    <option value="Tambahan Lainnya">Tambahan Promo Lainnya</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 uppercase mb-1">Jumlah Unit / Buah</label>
                    <input
                      type="number"
                      min="0"
                      value={tambahanForm.jumlahItem}
                      onChange={(e) => setTambahanForm({ ...tambahanForm, jumlahItem: e.target.value })}
                      className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-violet-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black text-slate-700 uppercase mb-1">Jumlah Hari</label>
                    <input
                      type="number"
                      min="1"
                      value={tambahanForm.jumlahHari}
                      onChange={(e) => setTambahanForm({ ...tambahanForm, jumlahHari: e.target.value })}
                      className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-violet-500 outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 uppercase mb-1">Tanggal Transfer *</label>
                    <input
                      type="date"
                      required
                      value={tambahanForm.tanggalTransfer}
                      onChange={(e) => setTambahanForm({ ...tambahanForm, tanggalTransfer: e.target.value })}
                      className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-violet-500 outline-none"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-black text-slate-700 uppercase">Nominal (Rp) *</label>
                      {estAuto > 0 && (
                        <button
                          type="button"
                          onClick={() => setTambahanForm((prev) => ({ ...prev, nominal: String(estAuto) }))}
                          className="text-[10px] font-extrabold text-violet-700 hover:underline"
                          title="Hitung otomatis sesuai tarif"
                        >
                          Est: {formatRupiah(estAuto)}
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      min="1"
                      required
                      value={tambahanForm.nominal}
                      onChange={(e) => setTambahanForm({ ...tambahanForm, nominal: e.target.value })}
                      placeholder="Contoh: 200000"
                      className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-sm font-black text-emerald-800 focus:border-violet-500 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase mb-1">Keterangan / Catatan</label>
                  <input
                    type="text"
                    value={tambahanForm.keterangan}
                    onChange={(e) => setTambahanForm({ ...tambahanForm, keterangan: e.target.value })}
                    placeholder="Contoh: Tambah 2 banner mendadak tgl 28-29 Des"
                    className="w-full border-2 border-slate-200 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-violet-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase mb-1">
                    Upload Bukti Transfer Tambahan (JPG / PNG)
                  </label>
                  <label className="cursor-pointer flex flex-col items-center justify-center gap-2 border-2 border-dashed border-violet-300 hover:border-violet-500 bg-violet-50/40 rounded-2xl p-4 transition-all">
                    {tambahanPreviewUrl ? (
                      <div className="w-full space-y-2 text-center">
                        <img
                          src={tambahanPreviewUrl}
                          alt="Preview Bukti Tambahan"
                          className="max-h-44 mx-auto rounded-xl object-contain border border-violet-200 bg-white"
                        />
                        <span className="inline-block text-[11px] font-extrabold text-violet-700 underline">
                          Klik untuk ganti gambar bukti transfer
                        </span>
                      </div>
                    ) : (
                      <>
                        <Upload size={24} className="text-violet-500" />
                        <span className="text-xs font-bold text-violet-900">Klik untuk pilih / upload foto bukti transfer</span>
                        <span className="text-[10px] font-semibold text-slate-500">Otomatis dikompres ringan &amp; aman untuk API Rekap</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleTambahanFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTambahanTargetPromo(null)}
                  className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition-all"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingTambahan}
                  className="flex-1 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 shadow-md transition-all"
                >
                  {isSavingTambahan ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                  Simpan Tambahan Promo
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-3xl shadow-xl max-w-md w-full animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-emerald-950 flex items-center gap-2">
                <Settings className="text-emerald-600" size={24} /> Pengaturan Harga
              </h3>
              <button onClick={() => setShowSettings(false)} className="text-slate-400 hover:bg-slate-100 p-2 rounded-xl transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Harga 1 Titik Promo / Hari (Rp)</label>
                <input 
                  type="number" 
                  value={tarifForm.hargaTitik} 
                  onChange={(e) => setTarifForm({...tarifForm, hargaTitik: e.target.value})}
                  className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-700 focus:border-emerald-500 focus:ring-0" 
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">Harga 1 Banner / Hari (Rp)</label>
                <input 
                  type="number" 
                  value={tarifForm.hargaBanner} 
                  onChange={(e) => setTarifForm({...tarifForm, hargaBanner: e.target.value})}
                  className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-700 focus:border-emerald-500 focus:ring-0" 
                />
              </div>
            </div>

            <button 
              onClick={handleSaveTarif}
              disabled={isSavingTarif}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex justify-center items-center gap-2 transition-all"
            >
              {isSavingTarif ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
              Simpan Perubahan
            </button>
          </div>
        </div>
      )}

      {/* Edit Promo Modal */}
      {editingPromo && (() => {
        const totalTitikHari = editDates.reduce((s, r) => s + (parseInt(r.titik, 10) || 1), 0);
        const totalBannerHari = editDates.reduce((s, r) => s + (parseInt(r.banner, 10) || 0), 0);
        const estimatedTotal =
          totalTitikHari * (Number(tarif.hargaTitik) || 0) +
          totalBannerHari * (Number(tarif.hargaBanner) || 0);
        const previewTanggalText = buildTanggalPromoText(editDates);

        return (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-xl max-w-2xl w-full animate-in fade-in zoom-in-95 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-emerald-950 flex items-center gap-2">
                <Edit className="text-emerald-600" size={24} /> Edit Data Promo
              </h3>
              <button onClick={() => setEditingPromo(null)} className="text-slate-400 hover:bg-slate-100 p-2 rounded-xl transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="space-y-4 mb-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Nama Perusahaan (PT)</label>
                  <input 
                    type="text" 
                    value={editForm.namaPerusahaan} 
                    onChange={(e) => setEditForm({...editForm, namaPerusahaan: e.target.value})}
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-900 focus:border-emerald-500 focus:ring-0" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Nama Produk</label>
                  <input 
                    type="text" 
                    value={editForm.namaProduk} 
                    onChange={(e) => setEditForm({...editForm, namaProduk: e.target.value})}
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-900 focus:border-emerald-500 focus:ring-0" 
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Nama Pengaju / Penanggung Jawab</label>
                  <input 
                    type="text" 
                    value={editForm.namaPenandaTangan} 
                    onChange={(e) => setEditForm({...editForm, namaPenandaTangan: e.target.value})}
                    placeholder="Nama lengkap pengaju"
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-900 focus:border-emerald-500 focus:ring-0" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">No HP / WhatsApp Pengaju</label>
                  <input 
                    type="text" 
                    value={editForm.noHp} 
                    onChange={(e) => setEditForm({...editForm, noHp: e.target.value})}
                    placeholder="0812xxxxxxx"
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-900 focus:border-emerald-500 focus:ring-0" 
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-sm font-bold text-slate-700">Jumlah Titik (Default)</label>
                    {editDates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleApplyGlobalTitikBannerToAllDates('titik')}
                        className="text-[10px] font-extrabold text-emerald-700 hover:underline"
                        title="Terapkan angka titik ini ke seluruh tanggal di bawah"
                      >
                        Samakan semua tgl
                      </button>
                    )}
                  </div>
                  <input 
                    type="number" 
                    min="1"
                    value={editForm.jumlahTitik} 
                    onChange={(e) => setEditForm({...editForm, jumlahTitik: e.target.value})}
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-900 focus:border-emerald-500 focus:ring-0" 
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="block text-sm font-bold text-slate-700">Jumlah Banner (Default)</label>
                    {editDates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleApplyGlobalTitikBannerToAllDates('banner')}
                        className="text-[10px] font-extrabold text-emerald-700 hover:underline"
                        title="Terapkan angka banner ini ke seluruh tanggal di bawah"
                      >
                        Samakan semua tgl
                      </button>
                    )}
                  </div>
                  <input 
                    type="number" 
                    min="0"
                    value={editForm.jumlahBanner} 
                    onChange={(e) => setEditForm({...editForm, jumlahBanner: e.target.value})}
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-900 focus:border-emerald-500 focus:ring-0" 
                  />
                </div>
              </div>

              {/* EDITOR TANGGAL KEGIATAN, TITIK & BANNER PER HARI */}
              <div className="bg-emerald-50/60 border-2 border-emerald-200 rounded-2xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                      <CalendarIcon size={14} className="text-emerald-600" />
                      Tanggal Kegiatan, Titik &amp; Banner ({editDates.length} Hari)
                    </div>
                    <p className="text-[11px] font-semibold text-emerald-700/80">
                      Tambah, ubah, atau hapus tanggal kegiatan beserta jumlah titik &amp; banner per tanggal.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowAddRangeBox((v) => !v)}
                      className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-extrabold flex items-center gap-1 transition-all"
                    >
                      <CalendarIcon size={12} /> + Rentang
                    </button>
                    <button
                      type="button"
                      onClick={handleAddSingleEditDate}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold flex items-center gap-1 shadow-xs transition-all"
                    >
                      <Plus size={13} /> Tambah Tanggal
                    </button>
                  </div>
                </div>

                {/* Panel Tambah Rentang Tanggal Cepat */}
                {showAddRangeBox && (
                  <div className="bg-white border border-emerald-300 rounded-xl p-2.5 flex flex-wrap items-end gap-2">
                    <div className="flex-1 min-w-[130px]">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Dari Tanggal</label>
                      <input
                        type="date"
                        value={addRangeForm.startDate}
                        onChange={(e) => setAddRangeForm((prev) => ({
                          startDate: e.target.value,
                          endDate: prev.endDate && prev.endDate >= e.target.value ? prev.endDate : e.target.value
                        }))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-800"
                      />
                    </div>
                    <div className="flex-1 min-w-[130px]">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Sampai Tanggal</label>
                      <input
                        type="date"
                        min={addRangeForm.startDate}
                        value={addRangeForm.endDate}
                        onChange={(e) => setAddRangeForm((prev) => ({ ...prev, endDate: e.target.value }))}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-800"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddRangeEditDates}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black"
                    >
                      Masukkan
                    </button>
                  </div>
                )}

                {/* Daftar Baris Tanggal */}
                {editDates.length === 0 ? (
                  <div className="bg-white border border-dashed border-emerald-300 rounded-xl p-4 text-center text-xs font-bold text-slate-500">
                    Belum ada tanggal kegiatan. Klik <b>+ Tambah Tanggal</b> untuk menambahkan jadwal.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    <div className="grid grid-cols-12 gap-2 px-2 text-[10px] font-black uppercase text-slate-500">
                      <span className="col-span-5">Tanggal Kegiatan</span>
                      <span className="col-span-3 text-center">Titik</span>
                      <span className="col-span-3 text-center">Banner</span>
                      <span className="col-span-1 text-center">Hapus</span>
                    </div>
                    {editDates.map((row, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-2 items-center bg-white border border-slate-200 rounded-xl px-2 py-1.5 shadow-2xs"
                      >
                        <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-black text-slate-400 w-4 shrink-0">{idx + 1}.</span>
                          <input
                            type="date"
                            value={row.date}
                            onChange={(e) => handleUpdateEditDateRow(idx, 'date', e.target.value)}
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:border-emerald-500 outline-none"
                          />
                        </div>

                        <div className="col-span-3 flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateEditDateRow(idx, 'titik', Math.max(1, (parseInt(row.titik, 10) || 1) - 1))}
                            className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0"
                            title="Kurangi titik"
                          >
                            <Minus size={11} />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={row.titik}
                            onChange={(e) => handleUpdateEditDateRow(idx, 'titik', e.target.value)}
                            className="w-10 text-center py-1 border border-slate-200 rounded-md text-xs font-black text-emerald-900 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateEditDateRow(idx, 'titik', (parseInt(row.titik, 10) || 1) + 1)}
                            className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0"
                            title="Tambah titik"
                          >
                            <Plus size={11} />
                          </button>
                        </div>

                        <div className="col-span-3 flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateEditDateRow(idx, 'banner', Math.max(0, (parseInt(row.banner, 10) || 0) - 1))}
                            className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0"
                            title="Kurangi banner"
                          >
                            <Minus size={11} />
                          </button>
                          <input
                            type="number"
                            min="0"
                            value={row.banner}
                            onChange={(e) => handleUpdateEditDateRow(idx, 'banner', e.target.value)}
                            className="w-10 text-center py-1 border border-slate-200 rounded-md text-xs font-black text-amber-900 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateEditDateRow(idx, 'banner', (parseInt(row.banner, 10) || 0) + 1)}
                            className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0"
                            title="Tambah banner"
                          >
                            <Plus size={11} />
                          </button>
                        </div>

                        <div className="col-span-1 flex justify-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveEditDateRow(idx)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                            title="Hapus tanggal ini"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Ringkasan Jadwal & Estimasi Tarif (Opsional) */}
                {editDates.length > 0 && (
                  <div className="bg-white border border-emerald-200 rounded-xl p-2.5 space-y-1.5 text-[11px]">
                    <div className="font-bold text-slate-700">
                      Preview Keterangan Jadwal:{' '}
                      <span className="text-emerald-900 font-black">{previewTanggalText || '-'}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                      <span className="font-bold text-slate-600">
                        Total: <b>{editDates.length} Hari</b> &bull; <b>{totalTitikHari} Titik&times;Hari</b> &bull; <b>{totalBannerHari} Banner&times;Hari</b> (Est. <b className="text-emerald-700">{formatRupiah(estimatedTotal)}</b>)
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditForm((prev) => ({ ...prev, jumlahTransfer: String(estimatedTotal) }))}
                        className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold text-[10px] transition-all"
                        title="Salin estimasi tarif ke kolom Nominal Transfer di bawah"
                      >
                        Pakai ke Nominal
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Tgl Transfer</label>
                  <input 
                    type="date" 
                    value={editForm.tanggalTransfer} 
                    onChange={(e) => setEditForm({...editForm, tanggalTransfer: e.target.value})}
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-900 focus:border-emerald-500 focus:ring-0" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">Nominal Transfer (Rp)</label>
                  <input 
                    type="number" 
                    value={editForm.jumlahTransfer} 
                    onChange={(e) => setEditForm({...editForm, jumlahTransfer: e.target.value})}
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-2 font-bold text-emerald-900 focus:border-emerald-500 focus:ring-0" 
                  />
                </div>
              </div>
            </div>

            <button 
              onClick={handleSaveEdit}
              disabled={isSavingEdit}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex justify-center items-center gap-2 transition-all"
            >
              {isSavingEdit ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
              Simpan Perubahan
            </button>
          </div>
        </div>
        );
      })()}

      {/* Header */}
      <div className="bg-white px-4 lg:px-8 py-4 lg:py-5 border-b border-emerald-100 flex flex-col lg:flex-row items-start lg:items-center justify-between shadow-sm z-10 gap-4">
        <div className="flex items-center gap-3 lg:gap-4">
          <button 
            onClick={() => onNavigate && onNavigate('dashboard')} 
            className="p-2 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-all"
            title="Kembali ke Menu Utama"
          >
            <ArrowLeft size={24} />
          </button>
          <div>
            <h1 className="text-2xl font-black text-emerald-950 flex items-center gap-3">
              <CalendarIcon size={28} className="text-emerald-600" />
              Dashboard Promo TMR
            </h1>
            <p className="text-sm font-semibold text-emerald-700/70 mt-1">Kelola jadwal promosi dan selling pengunjung di area Taman Margasatwa Ragunan.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button 
            type="button"
            onClick={() => {
              if (viewMode === 'kartuKru') {
                setKruTargetPromoId(null);
                setViewMode('promo');
              } else {
                setKruTargetPromoId(null);
                setViewMode('kartuKru');
              }
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all border ${
              viewMode === 'kartuKru' 
                ? 'bg-slate-900 text-white border-slate-950 shadow-md' 
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
          >
            <BadgeCheck size={18} /> {viewMode === 'kartuKru' ? 'Kembali ke Kalender' : 'Kartu Kru Promo'}
          </button>
          <button 
            type="button"
            onClick={() => setViewMode(viewMode === 'laporan' ? 'promo' : 'laporan')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all border ${
              viewMode === 'laporan' 
                ? 'bg-amber-500 text-emerald-950 border-amber-600 shadow-md' 
                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
            }`}
          >
            <FileSpreadsheet size={18} /> {viewMode === 'laporan' ? 'Kembali ke Kalender' : 'Laporan Promo'}
          </button>
          <button 
            type="button"
            onClick={() => setViewMode('titik')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all border ${
              viewMode === 'titik' 
                ? 'bg-emerald-800 text-white border-emerald-900 shadow-md' 
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
            }`}
          >
            <Layers size={18} /> Kelola 81 Titik
          </button>
          <button 
            type="button"
            onClick={() => setShowFieldMapper(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-md shadow-blue-600/20"
            title="Mapping / geser / tambah titik stand langsung di lokasi menggunakan GPS HP"
          >
            <Crosshair size={18} /> Mapping Lapangan (HP)
          </button>
          <button 
            type="button"
            onClick={() => {
              const d = selectedDate || new Date();
              const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              setMapTargetDate(dateStr);
              setMapTargetTitik(null);
              setShowMapModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-all shadow-md shadow-emerald-600/20"
          >
            <MapPin size={18} /> Peta 81 Titik Promo
          </button>
          <button 
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl font-bold transition-all border border-emerald-200"
          >
            <Settings size={18} /> Pengaturan Harga
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 lg:p-8 relative">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="animate-spin text-emerald-500" size={40} />
          </div>
        ) : viewMode === 'kartuKru' ? (
          <div className="max-w-7xl mx-auto w-full pb-12">
            <KartuKruManager
              promoList={promoList}
              initialPromoId={kruTargetPromoId}
              onBack={() => {
                setKruTargetPromoId(null);
                setViewMode('promo');
              }}
            />
          </div>
        ) : viewMode === 'laporan' ? (
          <div className="max-w-7xl mx-auto w-full pb-12">
            <LaporanRekapView
              promoList={promoList}
              initialReportType="promo"
              showBackButton={true}
              onBack={() => setViewMode('calendar')}
            />
          </div>
        ) : viewMode === 'titik' ? (
          <div className="max-w-7xl mx-auto w-full pb-12">
            <TitikPromoManager 
              promoList={promoList}
              initialDate={selectedDate ? `${selectedDate.getFullYear()}-${String(selectedDate.getMonth()+1).padStart(2,'0')}-${String(selectedDate.getDate()).padStart(2,'0')}` : null}
              onOpenMapAtTitik={(titikId, dateStr) => {
                setMapTargetTitik(titikId);
                setMapTargetDate(dateStr);
                setShowMapModal(true);
              }}
            />
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 max-w-7xl mx-auto lg:h-full items-start w-full">
            
            {/* Calendar Section */}
            <div className="flex-1 w-full bg-white rounded-3xl shadow-lg border border-emerald-100 p-4 lg:p-6 flex flex-col min-h-[600px] lg:h-full lg:overflow-hidden">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-0 mb-6">
                <div>
                  <h2 className="text-xl font-bold text-emerald-900">Jadwal TMR</h2>
                  <div className="flex gap-2 mt-2">
                    <button 
                      onClick={() => setViewMode('promo')}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${viewMode === 'promo' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'}`}
                    >
                      Jadwal Promo
                    </button>
                    <button 
                      onClick={() => setViewMode('transfer')}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${viewMode === 'transfer' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'}`}
                    >
                      Jadwal Transfer
                    </button>
                    <button 
                      onClick={() => setViewMode('titik')}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg border flex items-center gap-1.5 ${viewMode === 'titik' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'}`}
                    >
                      <Layers size={13} />
                      Kelola 81 Titik
                    </button>
                  </div>
                </div>
                <div className="flex items-center w-full sm:w-auto justify-between sm:justify-start gap-4">
                  <button onClick={prevMonth} className="p-2 bg-slate-50 text-slate-600 hover:bg-emerald-50 hover:text-emerald-600 rounded-xl transition-all">
                    <ChevronLeft size={20} />
                  </button>
                  <span className="font-black text-emerald-800 text-base sm:text-lg min-w-[120px] sm:min-w-[150px] text-center">
                    {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
                  </span>
                  <button onClick={nextMonth} className="p-2 bg-slate-50 text-slate-600 hover:bg-emerald-50 hover:text-emerald-600 rounded-xl transition-all">
                    <ChevronRight size={20} />
                  </button>
                </div>
              </div>

              {/* Kolom Pencarian Inputan Promo */}
              <div className="mb-4 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-600 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      if (val.trim()) {
                        setSelectedDate(null);
                        setSelectedPromo(null);
                      }
                    }}
                    placeholder="Cari inputan promo (nama PT/CV, produk, pengaju, no HP, tanggal)..."
                    className="w-full pl-10 pr-24 py-2.5 text-xs sm:text-sm font-semibold bg-slate-50 focus:bg-white border-2 border-emerald-100 focus:border-emerald-500 rounded-2xl outline-none text-slate-800 placeholder:text-slate-400 transition-all"
                  />
                  {trimmedSearchQuery && (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {searchMatchedPromos.length} hasil
                      </span>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Hapus pencarian"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
                {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map(day => (
                  <div key={day} className="text-center font-bold text-[9px] sm:text-xs uppercase tracking-wider text-emerald-600/70 py-1 sm:py-2">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-2 flex-1 auto-rows-fr min-h-0">
                {blanks.map((_, i) => (
                  <div key={`blank-${i}`} className="bg-slate-50/50 rounded-lg sm:rounded-2xl border border-transparent"></div>
                ))}
                {daysInMonth.map((date, i) => {
                  const promos = getPromosForDate(date);
                  const isToday = new Date().toDateString() === date.toDateString();
                  
                  return (
                    <div 
                      key={i} 
                      className={`rounded-lg sm:rounded-xl border p-1 sm:p-1.5 flex flex-col transition-all cursor-pointer h-full min-h-0 ${isToday ? 'bg-emerald-50 border-emerald-300 shadow-inner' : 'bg-white border-slate-200 hover:border-emerald-400 hover:shadow-md'}`}
                      onClick={() => {
                        if (promos.length > 0) {
                          setSelectedDate(date);
                          setSelectedPromo(null);
                        }
                      }}
                    >
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center shrink-0 mb-0.5 gap-1 sm:gap-0">
                        <span className={`text-[10px] sm:text-xs font-bold w-4 h-4 sm:w-5 sm:h-5 flex items-center justify-center rounded-full ${isToday ? 'bg-emerald-600 text-white' : 'text-slate-700'}`}>
                          {date.getDate()}
                        </span>
                        {promos.length > 0 && (
                          <span className="text-[7px] sm:text-[9px] font-bold text-indigo-700 bg-indigo-50 px-1 py-0.5 sm:px-1.5 rounded border border-indigo-200 shadow-sm truncate max-w-full text-center">
                            {promos.reduce((sum, p) => sum + (parseInt(p?.jumlahTitik) || 1), 0)} Titik
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5 flex-1 min-h-0 overflow-y-auto no-scrollbar">
                        {promos.map((p, idx) => (
                          <div key={idx} className={`text-[8px] sm:text-[9px] font-bold px-1 py-0.5 rounded border shrink-0 leading-[1.1] ${p.status === 'Terverifikasi' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'}`}>
                            <div className="truncate">{p.namaPerusahaan}</div>
                            <div className="truncate font-medium opacity-80 hidden sm:block">{p.namaProduk}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Section Promo Tanpa Tanggal (> 20 Hari) */}
              {promoList.filter(p => p.selectedDates && p.selectedDates.length === 0 && p.tanggalPromo === 'tanggal ditentukan kemudian').length > 0 && (
                <div className="mt-4 border-t border-slate-200 pt-4">
                  <h3 className="text-sm font-bold text-slate-700 mb-3">Promo &gt; 20 Hari (Menunggu Penentuan Tanggal)</h3>
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {promoList.filter(p => p.selectedDates && p.selectedDates.length === 0 && p.tanggalPromo === 'tanggal ditentukan kemudian').map((p, idx) => (
                      <div 
                        key={idx} 
                        onClick={() => { setSelectedPromo(p); setSelectedDate(null); }}
                        className="min-w-[200px] bg-amber-50 border border-amber-200 p-3 rounded-xl cursor-pointer hover:shadow-md hover:border-amber-400 transition-all"
                      >
                        <div className={`text-[9px] font-bold px-2 py-0.5 rounded-sm uppercase inline-block mb-1 ${p.status === 'Terverifikasi' ? 'bg-emerald-200 text-emerald-800' : 'bg-amber-200 text-amber-800'}`}>
                          {p.status}
                        </div>
                        <h4 className="text-sm font-black text-amber-950 truncate">{p.namaPerusahaan}</h4>
                        <p className="text-xs font-semibold text-amber-800">{p.jumlahHari} Hari</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sidebar Details */}
            <div className="w-full lg:w-[400px] h-auto lg:h-full flex flex-col shrink-0 min-h-[400px] pb-10 lg:pb-0">
              {renderSidebar()}
            </div>
          </div>
        )}
      </div>

      {/* Mobile GPS Field Mapper Modal (Lazy-loaded, super ringan) */}
      {showFieldMapper && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col items-center justify-center text-white gap-3">
              <Loader2 className="animate-spin text-emerald-400" size={36} />
              <span className="text-xs font-bold uppercase tracking-wider">Membuka Mapping Lapangan (GPS)...</span>
            </div>
          }
        >
          <PromoFieldMapper onClose={() => setShowFieldMapper(false)} />
        </Suspense>
      )}

      {/* Interactive Map View Modal (100 Titik) */}
      {showMapModal && (
        <PromoMapView 
          promoList={promoList}
          initialDate={mapTargetDate}
          initialTitikId={mapTargetTitik}
          onClose={() => {
            setShowMapModal(false);
            setMapTargetTitik(null);
          }}
        />
      )}
    </div>
  );
}
