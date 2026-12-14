import React, { useState, useEffect } from 'react';
import { UploadCloud, CheckCircle2, AlertCircle, Search, ShieldCheck, Zap, Clock, Copy, FileText } from 'lucide-react';
import { db } from './firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';

const getDeadlineEndOfDay = (dateStr) => {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const matchYmd = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (matchYmd) {
    // Terbuka penuh sepanjang tanggal batas pembayaran hingga 23:59:59.999, tertutup mulai 00:00:00 hari berikutnya
    return new Date(Number(matchYmd[1]), Number(matchYmd[2]) - 1, Number(matchYmd[3]), 23, 59, 59, 999);
  }
  const matchDmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (matchDmy) {
    return new Date(Number(matchDmy[3]), Number(matchDmy[2]) - 1, Number(matchDmy[1]), 23, 59, 59, 999);
  }
  const parsed = new Date(s);
  if (isNaN(parsed.getTime())) return null;
  parsed.setHours(23, 59, 59, 999);
  return parsed;
};

export default function PublicUpload() {
  const [docId, setDocId] = useState('');
  const [bookingData, setBookingData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingText, setLoadingText] = useState('Memproses...');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  
  const [uploadFile, setUploadFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [paymentDate, setPaymentDate] = useState('');
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    if (!bookingData || bookingData.status_pembayaran !== 'Belum Transfer' || !bookingData.batas_pembayaran) {
      setTimeLeft('');
      return;
    }
    const deadlineDate = getDeadlineEndOfDay(bookingData.batas_pembayaran);
    if (!deadlineDate) {
      setTimeLeft('');
      return;
    }

    const updateTimer = () => {
      const now = new Date().getTime();
      const distance = deadlineDate.getTime() - now;
      if (distance < 0) {
        setTimeLeft('Waktu Habis');
        setErrorMsg('Waktu pembayaran telah habis. Pesanan Anda ditangguhkan. Silakan hubungi Admin TMR untuk perpanjangan waktu.');
        setBookingData(null);
        return false;
      }
      const days = Math.floor(distance / (1000 * 60 * 60 * 24));
      const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((distance % (1000 * 60)) / 1000);
      let timeString = '';
      if (days > 0) timeString += `${days} Hari `;
      timeString += `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
      setTimeLeft(timeString);
      return true;
    };

    if (!updateTimer()) return;
    const interval = setInterval(() => {
      if (!updateTimer()) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [bookingData]);

  // Parse URL on load
  useEffect(() => {
    const pathParts = window.location.pathname.split('/');
    if (pathParts.length >= 3 && pathParts[1] === 'upload') {
      const idFromUrl = pathParts[2];
      if (idFromUrl) {
        setDocId(idFromUrl);
        fetchBookingData(idFromUrl);
      }
    }
  }, []);

  const fetchBookingData = async (id) => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const docRef = doc(db, 'sewaList', id);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        const data = docSnap.data();
        const deadlineEnd = getDeadlineEndOfDay(data.batas_pembayaran);
        if (data.status_pembayaran === 'Batal') {
          setErrorMsg('PESANAN DIBATALKAN. Anda melebihi batas waktu pembayaran atau pesanan dibatalkan oleh Admin.');
          setBookingData(null);
        } else if (data.status_pembayaran === 'Belum Transfer' && deadlineEnd && new Date() > deadlineEnd) {
          setErrorMsg('Waktu pembayaran telah habis. Pesanan Anda ditangguhkan. Silakan hubungi Admin TMR untuk perpanjangan waktu.');
          setBookingData(null);
        } else {
          setBookingData({ id: docSnap.id, ...data });
        }
      } else {
        setErrorMsg('Data transaksi tidak ditemukan. Pastikan link yang Anda buka benar.');
        setBookingData(null);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Gagal mengambil data. Pastikan Anda menggunakan link yang valid dari admin.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (!docId.trim()) {
      setErrorMsg('Masukkan Token Link terlebih dahulu.');
      return;
    }
    fetchBookingData(docId.trim());
  };

  const handleFileChange = (e) => {
    setErrorMsg('');
    const file = e.target.files[0];
    if (!file) return;

    // Validate size (max 5MB)
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg('Ukuran file terlalu besar. Maksimal 15 MB.');
      return;
    }

    // Validate type
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      setErrorMsg('Format file tidak didukung. Harap upload gambar (JPG/PNG) atau PDF.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setFilePreview(reader.result);
      setUploadFile(file);
    };
    reader.readAsDataURL(file);
  };

  const compressImage = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          // Dimensi tinggi (1200x1800) agar screenshot m-banking panjang tetap tajam & tidak pecah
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

          // Menjaga ketajaman teks/angka dengan interpolasi kualitas tinggi
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // Background putih untuk menghindari screenshot transparan menjadi hitam di JPEG
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          // Perjelas kontras dan ketajaman huruf/angka pada bukti transfer
          try {
            const imgData = ctx.getImageData(0, 0, width, height);
            const data = imgData.data;
            const totalPixels = width * height;
            const lum = new Float32Array(totalPixels);
            let lumSum = 0;
            for (let i = 0, p = 0; i < data.length; i += 4, p++) {
              const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
              lum[p] = l;
              lumSum += l;
            }
            const isLightBg = (lumSum / Math.max(1, totalPixels)) > 135;

            for (let y = 2; y < height - 2; y++) {
              const rowOffset = y * width;
              for (let x = 2; x < width - 2; x++) {
                const p = rowOffset + x;
                const l = lum[p];
                const meanNear = (lum[p - 1] + lum[p + 1] + lum[p - width] + lum[p + width]) * 0.25;
                const meanWide = (
                  lum[p - 2] + lum[p + 2] +
                  lum[p - 2 * width] + lum[p + 2 * width]
                ) * 0.25;

                let newL = l;
                if (isLightBg) {
                  const diff = meanWide - l;
                  if (diff > 4) newL -= diff * 0.45;
                  newL += (l - meanNear) * 0.35;
                  if (newL > 245 && meanWide > 240) newL = 255;
                } else {
                  const diff = l - meanWide;
                  if (diff > 4) newL += diff * 0.4;
                  newL += (l - meanNear) * 0.3;
                }
                newL = Math.max(0, Math.min(255, newL));

                if (l > 1) {
                  const idx = p * 4;
                  const ratio = newL / l;
                  data[idx] = Math.max(0, Math.min(255, Math.round(data[idx] * ratio)));
                  data[idx + 1] = Math.max(0, Math.min(255, Math.round(data[idx + 1] * ratio)));
                  data[idx + 2] = Math.max(0, Math.min(255, Math.round(data[idx + 2] * ratio)));
                }
              }
            }
            ctx.putImageData(imgData, 0, 0);
          } catch (enhanceErr) {
            console.warn('Skip upload filter:', enhanceErr);
          }

          let dataUrl = canvas.toDataURL('image/jpeg', 0.84);
          if (dataUrl.length > 750000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.74);
          }
          resolve(dataUrl);
        };
        img.onerror = (error) => reject(error);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  // Status helpers
  const isMainPaid = bookingData?.status_pembayaran === 'Lunas' || bookingData?.status_pembayaran === 'Sudah Transfer' || bookingData?.status_pembayaran === 'Sudah Lunas';

  // Perlu bukti transfer listrik terpisah jika:
  // 1. Lokasi utama sudah lunas (isMainPaid)
  // 2. Admin mengaktifkan listrik tambahan (bookingData?.listrik_tambahan)
  // 3. Akses upload listrik aktif (bookingData?.akses_upload_listrik)
  const needsListrik = Boolean(isMainPaid && bookingData?.listrik_tambahan && bookingData?.akses_upload_listrik);
  const isMainPending = Boolean((bookingData?.status_pembayaran === 'Menunggu Verifikasi' || bookingData?.bukti_transfer) && !isMainPaid);
  const isBelumBayar = Boolean(bookingData?.status_pembayaran === 'Belum Transfer' && !bookingData?.bukti_transfer);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!uploadFile || !bookingData) return;

    setIsLoading(true);
    setLoadingText('Mengompresi file...');
    setErrorMsg('');
    
    try {
      let finalDataUrl = '';
      
      if (uploadFile.type.startsWith('image/')) {
        finalDataUrl = await compressImage(uploadFile);
      } else {
        const reader = new FileReader();
        finalDataUrl = await new Promise((resolve) => {
           reader.onload = () => resolve(reader.result);
           reader.readAsDataURL(uploadFile);
        });
        
        const sizeInKB = Math.round((finalDataUrl.length * 3) / 4 / 1024);
        if (sizeInKB > 900) {
           throw new Error("File PDF terlalu besar. Gunakan file berukuran maksimal 600KB, atau gunakan format Gambar (JPG/PNG).");
        }
      }
      
      setLoadingText('Menyimpan data transaksi...');
      const inputDateStr = paymentDate || new Date().toISOString().split('T')[0];
      const isListrikUpload = needsListrik;

      const docRef = doc(db, 'sewaList', bookingData.id);
      
      // Concurrency check
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
          const currentData = docSnap.data();
          if (isListrikUpload) {
              if (currentData.bukti_transfer_listrik && !currentData.akses_upload_listrik) {
                  setErrorMsg('Bukti transfer listrik sudah diunggah sebelumnya. Menunggu verifikasi admin.');
                  setIsLoading(false);
                  return;
              }
          } else {
              const currentDeadlineEnd = getDeadlineEndOfDay(currentData.batas_pembayaran);
              if (currentData.status_pembayaran === 'Belum Transfer' && currentDeadlineEnd && new Date() > currentDeadlineEnd) {
                  setErrorMsg('Waktu pembayaran telah habis. Pesanan Anda ditangguhkan. Silakan hubungi Admin TMR untuk perpanjangan waktu.');
                  setBookingData(null);
                  setIsLoading(false);
                  return;
              }
              if (currentData.status_pembayaran === 'Sudah Transfer' || currentData.status_pembayaran === 'Lunas' || currentData.status_pembayaran === 'Sudah Lunas' || currentData.status_pembayaran === 'Menunggu Verifikasi') {
                  setErrorMsg('Bukti transfer sudah diunggah sebelumnya. Menunggu verifikasi admin.');
                  setIsLoading(false);
                  return;
              }
          }
      }
      
      if (isListrikUpload) {
        await updateDoc(docRef, {
          bukti_transfer_listrik: finalDataUrl,
          tanggal_transfer_listrik: inputDateStr,
          akses_upload_listrik: false
        });
        setSuccessMsg('Bukti pembayaran listrik tambahan berhasil di-upload! Mohon tunggu verifikasi.');
      } else {
        await updateDoc(docRef, {
          status_pembayaran: 'Menunggu Verifikasi',
          bukti_transfer: finalDataUrl,
          tanggal_transfer: inputDateStr
        });
        setSuccessMsg('Bukti transfer berhasil di-upload! Mohon tunggu verifikasi dari Admin.');
      }
      setBookingData(null);
      setFilePreview(null);
      setUploadFile(null);
    } catch (err) {
      console.error("Upload error: ", err);
      setErrorMsg(`Terjadi kesalahan: ${err.message || err.code || 'Gagal menyimpan data'}`);
    } finally {
      setIsLoading(false);
    }
  };

  const formatRupiah = (angka) => {
    if (angka === undefined || angka === null || isNaN(angka)) return '-';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(angka);
  };

  const formatTanggalIndo = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
      const matchYmd = String(dateStr).trim().match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
      const dt = matchYmd
        ? new Date(Number(matchYmd[1]), Number(matchYmd[2]) - 1, Number(matchYmd[3]))
        : new Date(dateStr);
      if (isNaN(dt.getTime())) return dateStr;
      return dt.toLocaleDateString('id-ID', options);
    } catch {
      return dateStr;
    }
  };

  if (successMsg) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl p-8 text-center border border-emerald-100">
          <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 size={40} />
          </div>
          <h2 className="text-2xl font-black text-emerald-950 mb-2 tracking-tight">Upload Berhasil!</h2>
          <p className="text-slate-600 mb-8">{successMsg}</p>
          <button onClick={() => window.location.reload()} className="bg-emerald-600 text-white font-bold py-3 px-8 rounded-xl hover:bg-emerald-700 transition-colors shadow-md">
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 font-sans relative overflow-hidden">
      {/* Background decorations */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-emerald-200/40 rounded-full blur-3xl -z-10"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-teal-200/40 rounded-full blur-3xl -z-10"></div>

      <div className="max-w-xl w-full">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-3 bg-white rounded-2xl mb-4 shadow-lg shadow-emerald-900/10 border border-emerald-100">
            <img src="/logo-ragunan.png" alt="Logo Ragunan" className="w-12 h-12 object-contain" />
          </div>
          <h1 className="text-3xl font-black text-slate-800 tracking-tight mb-2">Portal Bukti Pembayaran</h1>
          <p className="text-slate-500 font-medium text-sm">Taman Margasatwa Ragunan - Layanan Publik Aman</p>
        </div>

        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden backdrop-blur-sm">
          {!bookingData && !isLoading && (
            <div className="p-8 text-center">
              <p className="text-slate-600 mb-6 text-sm">
                Harap gunakan <strong>Link Upload</strong> yang dikirimkan melalui pesan WhatsApp Anda untuk melihat status dan mengunggah bukti pembayaran secara otomatis.
              </p>
              
              <div className="relative flex items-center justify-center mb-6">
                <div className="border-t border-slate-200 w-full"></div>
                <span className="bg-white px-3 text-xs text-slate-400 font-bold uppercase absolute">ATAU MASUKKAN TOKEN</span>
              </div>

              <form onSubmit={handleManualSearch} className="flex gap-2">
                <input 
                  type="text" 
                  placeholder="Token Rahasia (dari URL)" 
                  value={docId}
                  onChange={(e) => setDocId(e.target.value)}
                  className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all font-mono"
                />
                <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white p-3 rounded-xl transition-all shadow-md">
                  <Search size={20} />
                </button>
              </form>
            </div>
          )}

          {isLoading && (
             <div className="p-12 flex flex-col items-center justify-center">
               <div className="w-12 h-12 border-4 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mb-4"></div>
               <p className="text-emerald-800 font-bold animate-pulse">{loadingText}</p>
             </div>
          )}

          {errorMsg && !isLoading && (
            <div className="p-6 m-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3">
              <AlertCircle className="text-rose-500 shrink-0 mt-0.5" size={20} />
              <div>
                <h4 className="text-rose-800 font-bold mb-1">Perhatian</h4>
                <p className="text-rose-600 text-sm">{errorMsg}</p>
                <button onClick={() => { setErrorMsg(''); setDocId(''); }} className="mt-3 text-xs font-bold text-rose-700 underline hover:text-rose-800">Coba Lagi</button>
              </div>
            </div>
          )}

          {bookingData && !isLoading && (
            <div className="p-6 sm:p-8">
              {/* Header Informasi Transaksi */}
              <div className="bg-emerald-50/70 border border-emerald-100 rounded-2xl p-5 mb-6">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-3 sm:gap-0 mb-4">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider mb-1">ID Transaksi</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-black text-emerald-950 text-xl tracking-tight">{bookingData.id_sewa}</p>
                      
                      {isMainPaid && !needsListrik && (
                        <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[11px] font-black px-2.5 py-1 rounded-full border border-emerald-300">
                          <CheckCircle2 size={13} className="text-emerald-600" /> SUDAH LUNAS {bookingData.listrik_tambahan && (bookingData.bukti_transfer_listrik || !bookingData.akses_upload_listrik) ? '+ LISTRIK' : ''}
                        </span>
                      )}
                      {isMainPending && (
                        <span className="inline-flex items-center gap-1 bg-sky-100 text-sky-800 text-[11px] font-black px-2.5 py-1 rounded-full border border-sky-300">
                          <Clock size={13} className="text-sky-600 animate-pulse" /> MENUNGGU VERIFIKASI
                        </span>
                      )}
                      {needsListrik && (
                        <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[11px] font-black px-2.5 py-1 rounded-full border border-amber-300">
                          <Zap size={13} className="text-amber-600" /> PERLU BUKTI LISTRIK
                        </span>
                      )}
                      {isBelumBayar && (
                        <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-800 text-[11px] font-black px-2.5 py-1 rounded-full border border-rose-300">
                          <AlertCircle size={13} className="text-rose-600" /> BELUM BAYAR
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="sm:text-right">
                    <p className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider mb-1">Total Biaya</p>
                    <p className="font-black text-emerald-800 text-xl">{formatRupiah(bookingData.total_biaya)}</p>
                    {isMainPaid && !needsListrik && (
                      <p className="text-[11px] text-emerald-600 font-bold mt-0.5">Telah Lunas Diverifikasi</p>
                    )}
                    {needsListrik && (
                      <p className="text-[11px] text-amber-600 font-bold mt-0.5">Menunggu Struk Listrik (+Rp 100rb)</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm border-t border-emerald-200/50 pt-3">
                  <div>
                    <p className="text-slate-500 text-xs mb-0.5">Nama Penyewa</p>
                    <p className="font-bold text-slate-800">{bookingData.nama_penyewa}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs mb-0.5">{bookingData.kategori_sewa === 'kegiatan' ? 'Tanggal Kegiatan' : 'Tanggal Sewa'}</p>
                    <p className="font-bold text-slate-800">{formatTanggalIndo(bookingData.tanggal_sewa)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500 text-xs mb-0.5">{bookingData.kategori_sewa === 'kegiatan' ? 'Jenis Kegiatan' : 'Lokasi Sewa'}</p>
                    <p className="font-bold text-slate-800">{bookingData.kegiatan || bookingData.lokasi_sewa} {bookingData.luas_lahan && !String(bookingData.lokasi_sewa).includes('m²') && !String(bookingData.lokasi_sewa).includes('m2') ? `(${bookingData.luas_lahan} m²)` : ''}</p>
                  </div>
                </div>

                {bookingData.listrik_tambahan && (
                  <div className="mt-3 pt-2.5 border-t border-emerald-200/40 flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-semibold flex items-center gap-1">
                      <Zap size={14} className="text-amber-500" /> Pemakaian Listrik Tambahan:
                    </span>
                    <span className="font-bold text-slate-800">
                      {bookingData.bukti_transfer_listrik ? 'Lunas / Struk Terverifikasi (+Rp 100.000)' : needsListrik ? 'Perlu Pembayaran (+Rp 100.000)' : 'Termasuk (+Rp 100.000)'}
                    </span>
                  </div>
                )}
              </div>

              {/* KONDISI 1: SUDAH LUNAS & TERVERIFIKASI (SELESAI PENUH) */}
              {isMainPaid && !needsListrik && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center my-4">
                  <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3 shadow-inner">
                    <CheckCircle2 size={36} />
                  </div>
                  <h3 className="text-xl font-black text-emerald-950 mb-1 tracking-tight">Pembayaran Lunas & Terverifikasi</h3>
                  <p className="text-emerald-800 text-sm font-medium leading-relaxed max-w-md mx-auto">
                    Terima kasih! Pembayaran untuk reservasi fasilitas di Taman Margasatwa Ragunan telah diterima dan diverifikasi oleh tim Admin. Reservasi Anda telah terdaftar dan berlaku resmi.
                  </p>
                  
                  {bookingData.tanggal_transfer && (
                    <div className="inline-block mt-3 px-3 py-1 bg-white rounded-lg border border-emerald-200 text-emerald-900 text-xs font-bold">
                      Tanggal Pembayaran Lokasi: {formatTanggalIndo(bookingData.tanggal_transfer)}
                    </div>
                  )}

                  {bookingData.bukti_transfer && (
                    <div className="mt-5 pt-4 border-t border-emerald-200/80">
                      <p className="text-xs font-bold text-emerald-900 mb-2">Struk Bukti Pembayaran Resmi Lokasi:</p>
                      <img 
                        src={bookingData.bukti_transfer} 
                        alt="Bukti Transfer" 
                        className="max-h-64 mx-auto rounded-xl border border-emerald-200 shadow-sm object-contain bg-white"
                      />
                    </div>
                  )}

                  {bookingData.bukti_transfer_listrik && (
                    <div className="mt-5 pt-4 border-t border-amber-200/80 bg-amber-50/50 p-4 rounded-2xl border border-amber-200 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-amber-900 font-extrabold text-xs mb-1">
                        <Zap size={15} className="text-amber-500" />
                        <span>Struk Bukti Pembayaran Listrik Tambahan (+Rp 100.000):</span>
                      </div>
                      {bookingData.tanggal_transfer_listrik && (
                        <p className="text-[11px] text-amber-700 font-semibold mb-2">
                          Tanggal Transfer: {formatTanggalIndo(bookingData.tanggal_transfer_listrik)}
                        </p>
                      )}
                      <img 
                        src={bookingData.bukti_transfer_listrik} 
                        alt="Bukti Transfer Listrik" 
                        className="max-h-64 mx-auto rounded-xl border border-amber-200 shadow-sm object-contain bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* KONDISI 2: MENUNGGU VERIFIKASI ADMIN */}
              {isMainPending && (
                <div className="bg-sky-50 border border-sky-200 rounded-2xl p-6 text-center my-4">
                  <div className="w-16 h-16 bg-sky-100 text-sky-600 rounded-full flex items-center justify-center mx-auto mb-3 shadow-inner">
                    <Clock size={36} className="animate-pulse" />
                  </div>
                  <h3 className="text-xl font-black text-sky-950 mb-1 tracking-tight">Menunggu Verifikasi Admin</h3>
                  <p className="text-sky-800 text-sm font-medium leading-relaxed max-w-md mx-auto">
                    Bukti transfer Anda telah kami terima dan saat ini sedang dalam proses verifikasi oleh tim Admin Taman Margasatwa Ragunan. Harap cek link ini secara berkala.
                  </p>
                  
                  {bookingData.tanggal_transfer && (
                    <div className="inline-block mt-3 px-3 py-1 bg-white rounded-lg border border-sky-200 text-sky-900 text-xs font-bold">
                      Tanggal Transfer: {formatTanggalIndo(bookingData.tanggal_transfer)}
                    </div>
                  )}

                  {bookingData.bukti_transfer && (
                    <div className="mt-5 pt-4 border-t border-sky-200/80">
                      <p className="text-xs font-bold text-sky-900 mb-2">Struk Bukti Transfer yang Diunggah:</p>
                      <img 
                        src={bookingData.bukti_transfer} 
                        alt="Bukti Transfer" 
                        className="max-h-64 mx-auto rounded-xl border border-sky-200 shadow-sm object-contain bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* KONDISI 3: BUTUH UPLOAD LISTRIK TERPISAH */}
              {needsListrik && (
                <>
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6">
                    <div className="flex items-center gap-2 mb-2 text-emerald-800 font-bold text-sm">
                      <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                      <span>Sewa Fasilitas Utama: <strong className="text-emerald-950">LUNAS & TERVERIFIKASI</strong></span>
                    </div>
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-sm pt-2 border-t border-amber-200/70">
                      <Zap size={18} className="text-amber-600 shrink-0" />
                      <span>Tagihan Tambahan Listrik: <strong className="text-amber-950">{formatRupiah(100000)}</strong></span>
                    </div>
                    <p className="text-xs text-amber-800 mt-2 font-medium">
                      Admin telah mengaktifkan pemakaian listrik untuk acara Anda. Silakan transfer biaya listrik sebesar Rp 100.000 ke rekening resmi berikut dan unggah bukti transfer di bawah ini:
                    </p>
                  </div>

                  <div className="bg-sky-50 border border-sky-100 rounded-2xl p-5 mb-6 text-center">
                    <p className="text-xs font-bold text-sky-800 mb-3">Silahkan transfer biaya listrik ke rekening resmi:</p>
                    <div className="bg-white border border-sky-200 rounded-xl p-4 inline-block text-left shadow-sm w-full">
                        <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Bank Tujuan</p>
                        <p className="font-black text-sky-950 text-base mb-2">BANK JAKARTA (Cabang Pondok Labu)</p>
                        
                        <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Atas Nama</p>
                        <p className="font-bold text-slate-800 mb-2">TM Ragunan Penerimaan BLUD</p>
                        
                        <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Nomor Rekening</p>
                        <div className="flex items-center justify-between bg-slate-50 rounded-lg p-3 border border-slate-200 mt-1">
                            <p className="font-mono font-bold text-xl text-slate-800 tracking-widest select-all">40142700918</p>
                            <button type="button" onClick={() => { navigator.clipboard.writeText('40142700918'); alert('Nomor rekening berhasil disalin!'); }} className="flex items-center gap-1.5 bg-sky-100 hover:bg-sky-200 text-sky-700 px-3 py-2 rounded-md font-bold text-xs transition-colors"><Copy size={14}/> Salin</button>
                        </div>

                        <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mt-3">Nominal Transfer Listrik</p>
                        <div className="flex items-center justify-between bg-slate-50 rounded-lg p-3 border border-slate-200 mt-1">
                            <p className="font-mono font-bold text-xl text-amber-600 tracking-widest select-all">{formatRupiah(100000)}</p>
                            <button type="button" onClick={() => { navigator.clipboard.writeText('100000'); alert('Nominal transfer berhasil disalin!'); }} className="flex items-center gap-1.5 bg-amber-100 hover:bg-amber-200 text-amber-700 px-3 py-2 rounded-md font-bold text-xs transition-colors"><Copy size={14}/> Salin</button>
                        </div>
                    </div>
                  </div>
                </>
              )}

              {/* KONDISI 4: BELUM BAYAR (TAGIHAN AWAL) */}
              {isBelumBayar && (
                <div className="bg-sky-50 border border-sky-100 rounded-2xl p-5 mb-6 text-center">
                  <p className="text-xs font-bold text-sky-800 mb-3">Silahkan transfer tagihan ke rekening resmi berikut:</p>
                  <div className="bg-white border border-sky-200 rounded-xl p-4 inline-block text-left shadow-sm w-full">
                      <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Bank Tujuan</p>
                      <p className="font-black text-sky-950 text-base mb-2">BANK JAKARTA (Cabang Pondok Labu)</p>
                      
                      <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Atas Nama</p>
                      <p className="font-bold text-slate-800 mb-2">TM Ragunan Penerimaan BLUD</p>
                      
                      <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Nomor Rekening</p>
                      <div className="flex items-center justify-between bg-slate-50 rounded-lg p-3 border border-slate-200 mt-1">
                          <p className="font-mono font-bold text-xl text-slate-800 tracking-widest select-all">40142700918</p>
                          <button type="button" onClick={() => { navigator.clipboard.writeText('40142700918'); alert('Nomor rekening berhasil disalin!'); }} className="flex items-center gap-1.5 bg-sky-100 hover:bg-sky-200 text-sky-700 px-3 py-2 rounded-md font-bold text-xs transition-colors"><Copy size={14}/> Salin</button>
                      </div>

                      <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mt-3">Nominal Transfer</p>
                      <div className="flex items-center justify-between bg-slate-50 rounded-lg p-3 border border-slate-200 mt-1">
                          <p className="font-mono font-bold text-xl text-amber-600 tracking-widest select-all">{formatRupiah(bookingData.total_biaya)}</p>
                          <button type="button" onClick={() => { navigator.clipboard.writeText(String(bookingData.total_biaya)); alert('Nominal transfer berhasil disalin!'); }} className="flex items-center gap-1.5 bg-amber-100 hover:bg-amber-200 text-amber-700 px-3 py-2 rounded-md font-bold text-xs transition-colors"><Copy size={14}/> Salin</button>
                      </div>
                  </div>
                  {timeLeft && (
                      <div className="mt-4 flex items-center justify-center gap-2 text-rose-600 bg-white border border-rose-200 shadow-sm py-2 px-4 rounded-xl inline-flex font-bold text-sm">
                          <Clock size={16} className="animate-pulse" /> Sisa Waktu Pembayaran: {timeLeft}
                      </div>
                  )}
                </div>
              )}

              {/* FORM UPLOAD HANYA DITAMPILKAN JIKA MEMANG PERLU MENGUNGGAH (BELUM BAYAR ATAU NEEDS LISTRIK) */}
              {(isBelumBayar || needsListrik) && (
                <form onSubmit={handleSubmit}>
                  <div className="mb-6">
                    {needsListrik ? (
                      <>
                        <p className="text-sm font-black text-amber-600 flex items-center mb-1"><Zap size={16} className="mr-1" /> Unggah Bukti Pembayaran Listrik (+Rp 100.000)</p>
                        <p className="text-[11px] text-slate-500 mb-3">Silakan pilih file bukti transfer biaya listrik Anda di bawah ini.</p>
                      </>
                    ) : (
                      <p className="text-sm font-bold text-slate-700 mb-2">Pilih File Bukti Pembayaran</p>
                    )}
                    
                    <div className="mb-4">
                      <label className="block text-sm font-bold text-slate-700 mb-2">Tanggal Pembayaran <span className="text-rose-500">*</span></label>
                      <input 
                        type="date" 
                        required
                        max={new Date().toISOString().split('T')[0]}
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all font-semibold"
                      />
                    </div>

                    {!filePreview ? (
                      <label className="w-full border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-500 hover:text-emerald-600 transition-colors py-10 rounded-2xl flex flex-col items-center justify-center cursor-pointer group">
                        <input type="file" accept="image/jpeg, image/png, application/pdf" className="hidden" onChange={handleFileChange} />
                        <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-sm mb-3 group-hover:scale-110 transition-transform">
                          <UploadCloud size={24} />
                        </div>
                        <span className="font-bold">Klik untuk memilih file</span>
                        <span className="text-xs mt-1 font-medium opacity-70">Maks. 5MB (JPG, PNG, PDF)</span>
                      </label>
                    ) : (
                      <div className="relative">
                        {uploadFile?.type?.startsWith('image/') ? (
                          <img src={filePreview} alt="Preview" className="w-full max-h-[500px] object-contain bg-slate-100 rounded-2xl border border-slate-200 shadow-sm" />
                        ) : (
                          <div className="w-full h-48 bg-slate-100 rounded-2xl border border-slate-200 flex flex-col items-center justify-center text-slate-500">
                             <CheckCircle2 size={40} className="text-emerald-500 mb-2" />
                             <p className="font-bold text-slate-700">{uploadFile.name}</p>
                             <p className="text-xs mt-1">Dokumen PDF Terpilih</p>
                          </div>
                        )}
                        <button 
                          type="button" 
                          onClick={() => { setFilePreview(null); setUploadFile(null); }}
                          className="absolute top-3 right-3 bg-white/90 backdrop-blur text-rose-600 text-xs font-bold px-3 py-1.5 rounded-lg shadow hover:bg-rose-50 transition-colors"
                        >
                          Ganti File
                        </button>
                      </div>
                    )}
                  </div>

                  <button 
                    type="submit" 
                    disabled={!filePreview || !paymentDate || isLoading}
                    className="w-full bg-emerald-600 text-white font-bold py-4 rounded-xl shadow-lg shadow-emerald-600/30 hover:bg-emerald-700 hover:-translate-y-0.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:shadow-none"
                  >
                    Kirim Bukti Pembayaran
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
        
        <p className="text-center text-xs text-slate-400 mt-6 font-medium">
          &copy; {new Date().getFullYear()} Sistem Informasi Taman Margasatwa Ragunan.<br/>Data Anda dilindungi oleh enkripsi end-to-end.
        </p>
      </div>
    </div>
  );
}
