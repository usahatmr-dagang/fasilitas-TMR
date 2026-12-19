import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  ShieldCheck,
  Calendar,
  MapPin,
  Users,
  Bike,
  Car,
  Lock,
  LogOut,
  RefreshCw,
  UserCheck,
  Camera,
  QrCode,
  ImagePlus,
  StopCircle
} from 'lucide-react';

const PIN_STORAGE_KEY = 'tmr_gate_officer_pin';
const OFFICER_STORAGE_KEY = 'tmr_gate_officer_name';

/**
 * Parsing QR Kartu Tanda Kru Promo:
 * 1. Format baru (aman, bukan URL web): "TMRKRU|<promoId>|<kruNo>"
 * 2. Kompatibilitas kartu lama (jika sudah terlanjur dicetak): URL "?p=<promoId>&k=<kruNo>"
 */
function parseKruQrPayload(rawText) {
  if (!rawText) return null;
  const text = String(rawText).trim();

  // Format utama: TMRKRU|<promoId>|<kruNo>
  if (text.toUpperCase().startsWith('TMRKRU|')) {
    const parts = text.split('|');
    const p = (parts[1] || '').trim();
    const k = String(Math.max(1, parseInt(parts[2] || '1', 10) || 1));
    if (p) return { promoId: p, kruNo: k };
  }

  // Fallback format lama (URL)
  try {
    const url = new URL(text);
    const p = url.searchParams.get('p');
    const k = url.searchParams.get('k') || '1';
    if (p) return { promoId: p.trim(), kruNo: String(Math.max(1, parseInt(k, 10) || 1)) };
  } catch {
    const pMatch = text.match(/[?&]p=([^&#]+)/i);
    if (pMatch) {
      const kMatch = text.match(/[?&]k=(\d+)/i);
      return {
        promoId: decodeURIComponent(pMatch[1]).trim(),
        kruNo: kMatch ? kMatch[1] : '1'
      };
    }
  }
  return null;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1040;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 110);
  } catch {
    // Abaikan jika browser memblokir audio otomatis
  }
}

export default function PublicKruVerify() {
  const initialParams = new URLSearchParams(window.location.search);
  const initialPromoId = (initialParams.get('p') || '').trim();
  const initialKruNo = String(Math.max(1, parseInt(initialParams.get('k') || '1', 10) || 1));

  // Autentikasi PIN Petugas WAJIB sebelum kamera scanner atau data kartu terbuka
  const [savedPin, setSavedPin] = useState(() => localStorage.getItem(PIN_STORAGE_KEY) || '');
  const [pinInput, setPinInput] = useState(() => localStorage.getItem(PIN_STORAGE_KEY) || '');
  const [officerName, setOfficerName] = useState(() => localStorage.getItem(OFFICER_STORAGE_KEY) || '');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(Boolean(localStorage.getItem(PIN_STORAGE_KEY)));
  const [authError, setAuthError] = useState('');

  // Mode setelah unlock: 'scanner' (kamera aktif) atau 'verify' (tampilkan hasil kartu)
  const [mode, setMode] = useState(initialPromoId ? 'verify' : 'scanner');
  const [activePromoId, setActivePromoId] = useState(initialPromoId);
  const [activeKruNo, setActiveKruNo] = useState(initialKruNo);

  // State verifikasi kartu
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);

  // State check-in petugas gerbang
  const [submitting, setSubmitting] = useState(false);
  const [checkInError, setCheckInError] = useState('');
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  // State kamera QR scanner
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [scanFeedback, setScanFeedback] = useState('');

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  const handleLockScanner = useCallback(() => {
    stopCamera();
    localStorage.removeItem(PIN_STORAGE_KEY);
    setSavedPin('');
    setPinInput('');
    setIsUnlocked(false);
    setResult(null);
    setErrorMsg('');
    setAuthError('');
  }, [stopCamera]);

  const fetchCardStatus = useCallback(
    async (pId, kNo, gatePin) => {
      if (!pId) {
        setLoading(false);
        setErrorMsg('Kode QR tidak lengkap.');
        return;
      }

      const pinToUse = gatePin || savedPin;
      setLoading(true);
      setErrorMsg('');
      setCheckInError('');
      setJustCheckedIn(false);
      try {
        const resp = await fetch(`/api/cek-kru?p=${encodeURIComponent(pId)}&k=${encodeURIComponent(kNo)}`, {
          headers: { 'x-gate-pin': pinToUse }
        });
        const json = await resp.json();
        if (resp.status === 403) {
          handleLockScanner();
          setAuthError(json.message || 'PIN petugas tidak valid atau telah diubah.');
          return;
        }
        if (!resp.ok || !json.success) {
          setErrorMsg(json.message || 'Kartu tidak terdaftar di sistem Taman Margasatwa Ragunan.');
          setResult(null);
        } else {
          setResult(json);
        }
      } catch (err) {
        console.error('Gagal verifikasi kartu kru:', err);
        setErrorMsg('Gagal terhubung ke server verifikasi TMR. Periksa koneksi internet Anda.');
      } finally {
        setLoading(false);
      }
    },
    [savedPin, handleLockScanner]
  );

  const handleQrDetected = useCallback(
    (rawValue) => {
      const parsed = parseKruQrPayload(rawValue);
      if (!parsed) {
        setScanFeedback('QR terbaca, tetapi bukan Kartu Tanda Kru Promo TMR yang valid.');
        return;
      }
      playBeep();
      stopCamera();
      setScanFeedback('');
      setActivePromoId(parsed.promoId);
      setActiveKruNo(parsed.kruNo);
      setMode('verify');
      fetchCardStatus(parsed.promoId, parsed.kruNo, savedPin);
    },
    [stopCamera, fetchCardStatus, savedPin]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError('');
    setScanFeedback('');
    setCameraStarting(true);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStarting(false);
      setCameraError(
        'Browser tidak mendukung akses kamera langsung. Gunakan tombol "Ambil Foto QR" di bawah.'
      );
      return;
    }

    try {
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 720 },
            height: { ideal: 720 }
          },
          audio: false
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setCameraStarting(false);

      scanTimerRef.current = setInterval(() => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || video.readyState < 2 || !video.videoWidth) return;

        const targetW = Math.min(video.videoWidth, 640);
        const scale = targetW / video.videoWidth;
        const targetH = Math.round(video.videoHeight * scale);
        canvas.width = targetW;
        canvas.height = targetH;

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'dontInvert'
        });
        if (code && code.data) {
          handleQrDetected(code.data);
        }
      }, 180);
    } catch (err) {
      console.error('Kamera error:', err);
      setCameraStarting(false);
      setCameraError(
        'Izin kamera belum diberikan atau kamera sedang dipakai aplikasi lain. Izinkan akses kamera di browser, atau klik "Ambil Foto QR".'
      );
    }
  }, [stopCamera, handleQrDetected]);

  // Validasi PIN ke server sebelum membuka scanner atau data kartu
  const verifyPinAndUnlock = useCallback(
    async (candidatePin, isAutoCheck = false) => {
      const cleanPin = String(candidatePin || '').trim();
      if (!cleanPin) {
        setCheckingAuth(false);
        if (!isAutoCheck) setAuthError('Masukkan PIN Petugas Gerbang.');
        return;
      }

      setCheckingAuth(true);
      setAuthError('');
      try {
        const resp = await fetch('/api/cek-kru?action=verifyPin', {
          headers: { 'x-gate-pin': cleanPin }
        });
        const json = await resp.json();
        if (!resp.ok || !json.success) {
          localStorage.removeItem(PIN_STORAGE_KEY);
          setSavedPin('');
          setIsUnlocked(false);
          if (!isAutoCheck) {
            setAuthError(json.message || 'PIN petugas gerbang salah.');
          }
          return;
        }

        localStorage.setItem(PIN_STORAGE_KEY, cleanPin);
        if (officerName.trim()) {
          localStorage.setItem(OFFICER_STORAGE_KEY, officerName.trim());
        }
        setSavedPin(cleanPin);
        setIsUnlocked(true);

        if (initialPromoId) {
          setMode('verify');
          fetchCardStatus(initialPromoId, initialKruNo, cleanPin);
        } else {
          setMode('scanner');
        }
      } catch {
        if (!isAutoCheck) {
          setAuthError('Gagal terhubung ke server verifikasi. Periksa koneksi internet.');
        }
      } finally {
        setCheckingAuth(false);
      }
    },
    [officerName, initialPromoId, initialKruNo, fetchCardStatus]
  );

  // Cek otomatis jika HP petugas sudah pernah login PIN sebelumnya
  useEffect(() => {
    const existingPin = localStorage.getItem(PIN_STORAGE_KEY);
    if (existingPin) {
      verifyPinAndUnlock(existingPin, true);
    }
    return () => {
      stopCamera();
    };
  }, []);

  // Nyalakan kamera otomatis saat sudah unlock & berada di mode scanner
  useEffect(() => {
    if (isUnlocked && mode === 'scanner') {
      startCamera();
    } else {
      stopCamera();
    }
  }, [isUnlocked, mode]);

  const handlePhotoUploadScan = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanFeedback('Membaca QR dari foto...');

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = canvasRef.current || document.createElement('canvas');
        const maxDim = 1000;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth'
        });
        if (code && code.data) {
          handleQrDetected(code.data);
        } else {
          setScanFeedback('QR tidak terbaca di foto. Pastikan fokus jelas & pencahayaan cukup, lalu coba lagi.');
        }
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setScanFeedback('Gagal membaca file gambar.');
    };
    img.src = objectUrl;
  };

  const openNextScan = () => {
    setResult(null);
    setErrorMsg('');
    setCheckInError('');
    setJustCheckedIn(false);
    setMode('scanner');
    try {
      window.history.replaceState(null, '', '/scan-kru');
    } catch {
      // ignore
    }
  };

  const handleCheckIn = async (e) => {
    if (e) e.preventDefault();
    setCheckInError('');
    setSubmitting(true);
    try {
      const resp = await fetch('/api/cek-kru', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-gate-pin': savedPin
        },
        body: JSON.stringify({
          promoId: activePromoId,
          kruNo: parseInt(activeKruNo, 10) || 1,
          pin: savedPin,
          gateOfficer: officerName.trim() || 'Petugas Gerbang'
        })
      });
      const json = await resp.json();
      if (resp.status === 403) {
        handleLockScanner();
        setAuthError(json.message || 'PIN petugas tidak valid.');
        return;
      }
      if (!resp.ok || !json.success) {
        setCheckInError(json.message || 'Gagal mencatat masuk hari ini.');
        return;
      }

      if (officerName.trim()) {
        localStorage.setItem(OFFICER_STORAGE_KEY, officerName.trim());
      }

      setJustCheckedIn(!json.alreadyScanned);
      setResult((prev) =>
        prev
          ? {
              ...prev,
              scanStatus: json.scanStatus
            }
          : prev
      );
    } catch (err) {
      console.error('Gagal check-in kru:', err);
      setCheckInError('Koneksi bermasalah saat mencatat check-in. Coba ulangi.');
    } finally {
      setSubmitting(false);
    }
  };

  const card = result?.card;
  const scan = result?.scanStatus;

  let statusType = 'loading';
  if (!loading) {
    if (errorMsg || !card) {
      statusType = 'notfound';
    } else if (!card.isValidToday) {
      statusType = 'invalid_date';
    } else if (!card.isKruNumberValid) {
      statusType = 'invalid_num';
    } else if (scan?.scannedToday) {
      statusType = justCheckedIn ? 'just_checked_in' : 'already_scanned';
    } else {
      statusType = 'valid_ready';
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4 font-sans text-slate-900">
      <canvas ref={canvasRef} className="hidden" />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header Resmi TMR */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white p-1.5 flex items-center justify-center shrink-0">
              <img src="/logo-ragunan.png" alt="Logo TMR" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                Taman Margasatwa Ragunan
              </div>
              <h1 className="text-sm font-black tracking-wide uppercase">
                {!isUnlocked
                  ? 'Akses Petugas Gerbang'
                  : mode === 'scanner'
                  ? 'Scanner QR Kru Promo'
                  : 'Verifikasi Kartu Kru Promo'}
              </h1>
            </div>
          </div>

          {isUnlocked && (
            <div className="flex items-center gap-1.5">
              {mode === 'verify' && (
                <button
                  type="button"
                  onClick={() => fetchCardStatus(activePromoId, activeKruNo, savedPin)}
                  disabled={loading}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-all"
                  title="Muat ulang status"
                >
                  <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                </button>
              )}
              <button
                type="button"
                onClick={handleLockScanner}
                className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-700 text-slate-200 hover:text-white text-[10px] font-black uppercase flex items-center gap-1 transition-all"
                title="Kunci kembali akses scanner"
              >
                <LogOut size={13} /> Kunci
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5">
          {checkingAuth ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={36} className="animate-spin text-emerald-600" />
              <p className="text-xs font-bold uppercase tracking-wider">Memverifikasi sesi petugas...</p>
            </div>
          ) : !isUnlocked ? (
            /* LAYAR KUNCI PIN PETUGAS — WAJIB SEBELUM SCAN ATAU LIHAT DATA */
            <form
              onSubmit={(e) => {
                e.preventDefault();
                verifyPinAndUnlock(pinInput, false);
              }}
              className="space-y-4 py-2"
            >
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-slate-900 text-emerald-400 flex items-center justify-center mx-auto shadow-sm">
                  <Lock size={24} />
                </div>
                <h2 className="text-base font-black text-slate-900 uppercase">
                  Khusus Petugas Gerbang TMR
                </h2>
                <p className="text-xs font-semibold text-slate-500 leading-relaxed">
                  Masukkan <b>PIN Petugas</b> untuk membuka kamera pemindai Kartu Tanda Kru Promo. Kartu kru hanya dapat diverifikasi melalui halaman ini.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                    PIN Petugas Gerbang
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Masukkan 6 digit PIN"
                    className="w-full px-4 py-3 rounded-xl border-2 border-slate-300 focus:border-emerald-600 outline-none text-base font-black tracking-widest text-center"
                    required
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                    Nama Petugas / Pintu Gerbang (Opsional)
                  </label>
                  <input
                    type="text"
                    value={officerName}
                    onChange={(e) => setOfficerName(e.target.value)}
                    placeholder="Contoh: Pintu Utara - Budi"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-xs font-bold"
                  />
                </div>
              </div>

              {authError && (
                <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 text-center">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md flex items-center justify-center gap-2 transition-all"
              >
                <ShieldCheck size={18} /> Masuk &amp; Buka Scanner Kamera
              </button>

              <div className="text-center text-[11px] font-semibold text-slate-400 pt-1">
                Sistem Verifikasi Internal &bull; Taman Margasatwa Ragunan
              </div>
            </form>
          ) : mode === 'scanner' ? (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-extrabold">
                  <QrCode size={14} /> Arahkan Kamera ke QR Kartu Kru
                </div>
                <p className="text-xs font-semibold text-slate-500">
                  Otomatis memeriksa masa berlaku hari ini &amp; mencegah kartu dipakai 2&times;.
                </p>
              </div>

              {/* Viewport Kamera Live */}
              <div className="relative w-full aspect-square bg-slate-950 rounded-2xl overflow-hidden border-2 border-slate-900 shadow-inner flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                />

                {cameraActive && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-56 h-56 border-2 border-emerald-400/90 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] relative">
                      <div className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
                      <div className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
                      <div className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
                      <div className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />
                      <div className="absolute inset-x-3 top-1/2 h-0.5 bg-emerald-400/80 animate-pulse" />
                    </div>
                  </div>
                )}

                {cameraStarting && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white bg-slate-900/85">
                    <Loader2 size={32} className="animate-spin text-emerald-400" />
                    <span className="text-xs font-bold">Menyalakan kamera...</span>
                  </div>
                )}

                {!cameraActive && !cameraStarting && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-300">
                    <Camera size={40} className="text-slate-400" />
                    <p className="text-xs font-semibold leading-relaxed">
                      {cameraError || 'Tekan tombol di bawah untuk mengaktifkan kamera pemindai QR.'}
                    </p>
                  </div>
                )}
              </div>

              {scanFeedback && (
                <div className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-center">
                  {scanFeedback}
                </div>
              )}

              {/* Tombol Kontrol Kamera & Backup Foto */}
              <div className="grid grid-cols-2 gap-2.5">
                {cameraActive ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="py-3 px-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-black text-xs flex items-center justify-center gap-1.5 transition-all"
                  >
                    <StopCircle size={16} /> Matikan Kamera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all"
                  >
                    <Camera size={16} /> Aktifkan Kamera
                  </button>
                )}

                <label className="cursor-pointer py-3 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all">
                  <ImagePlus size={16} /> Ambil Foto QR
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUploadScan}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="text-center text-[11px] font-semibold text-slate-400 pt-1">
                Petugas Aktif: <b className="text-slate-600">{officerName || 'Petugas Gerbang'}</b> &bull; Taman Margasatwa Ragunan
              </div>
            </div>
          ) : loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={36} className="animate-spin text-emerald-600" />
              <p className="text-xs font-bold uppercase tracking-wider">Memeriksa keaslian kartu...</p>
            </div>
          ) : statusType === 'notfound' ? (
            <div className="space-y-4">
              <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-6 text-center space-y-2">
                <XCircle size={48} className="text-rose-600 mx-auto" />
                <h2 className="text-lg font-black text-rose-900 uppercase">Kartu Tidak Terdaftar</h2>
                <p className="text-xs font-semibold text-rose-700 leading-relaxed">{errorMsg}</p>
              </div>
              <button
                type="button"
                onClick={openNextScan}
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <Camera size={18} /> Scan Kartu Kru Lainnya
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Banner Status Utama */}
              {statusType === 'valid_ready' && (
                <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 text-center space-y-1">
                  <CheckCircle2 size={44} className="text-emerald-600 mx-auto" />
                  <div className="text-base font-black text-emerald-900 uppercase">
                    VALID &mdash; BELUM MASUK HARI INI
                  </div>
                  <p className="text-xs font-bold text-emerald-700">
                    Kartu resmi terdaftar dan berlaku hari ini ({result.todayYMD}).
                  </p>
                </div>
              )}

              {statusType === 'just_checked_in' && (
                <div className="bg-emerald-600 text-white rounded-2xl p-4 text-center space-y-1 shadow-md">
                  <UserCheck size={44} className="mx-auto" />
                  <div className="text-base font-black uppercase">
                    BERHASIL DICATAT MASUK!
                  </div>
                  <p className="text-xs font-bold text-emerald-100">
                    Tercatat masuk hari ini pukul {scan?.scannedTimeWIB || result.currentTimeWIB} oleh {scan?.gateOfficer || 'Petugas Gerbang'}.
                  </p>
                </div>
              )}

              {statusType === 'already_scanned' && (
                <div className="bg-amber-50 border-2 border-amber-500 rounded-2xl p-4 text-center space-y-1">
                  <AlertTriangle size={44} className="text-amber-600 mx-auto" />
                  <div className="text-base font-black text-amber-950 uppercase">
                    SUDAH DI-SCAN HARI INI!
                  </div>
                  <p className="text-xs font-bold text-amber-800">
                    Kartu ini sudah tercatat masuk pada pukul <b>{scan?.scannedTimeWIB || '-'}</b> ({scan?.gateOfficer || 'Petugas Gerbang'}).
                  </p>
                  <p className="text-[11px] font-extrabold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 mt-2">
                    Perhatian Petugas: Cek apakah kru keluar-masuk sementara atau kartu dipinjamkan ke orang lain!
                  </p>
                </div>
              )}

              {statusType === 'invalid_date' && (
                <div className="bg-rose-50 border-2 border-rose-500 rounded-2xl p-4 text-center space-y-1">
                  <XCircle size={44} className="text-rose-600 mx-auto" />
                  <div className="text-base font-black text-rose-900 uppercase">
                    TIDAK BERLAKU HARI INI
                  </div>
                  <p className="text-xs font-bold text-rose-700">
                    Hari ini: <b>{result.todayYMD}</b>. Kartu hanya berlaku pada tanggal: <b>{card.dateSummary}</b>.
                  </p>
                </div>
              )}

              {statusType === 'invalid_num' && (
                <div className="bg-rose-50 border-2 border-rose-500 rounded-2xl p-4 text-center space-y-1">
                  <XCircle size={44} className="text-rose-600 mx-auto" />
                  <div className="text-base font-black text-rose-900 uppercase">
                    NOMOR KRU MELEBIHI KUOTA
                  </div>
                  <p className="text-xs font-bold text-rose-700">
                    Nomor kartu #{card.kruNo} melebihi kuota terdaftar ({card.totalKru} kru).
                  </p>
                </div>
              )}

              {/* Detail Kartu Kru */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-black tracking-wide flex items-center gap-1">
                    <MapPin size={12} /> {card.standLabel}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white border-2 border-slate-900 text-slate-900 text-xs font-black flex items-center gap-1">
                    <Users size={12} /> PETUGAS {card.kruNo} DARI {card.totalKru}
                  </span>
                </div>

                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Brand / Produk &amp; Perusahaan
                  </div>
                  <div className="text-base font-black text-slate-900 uppercase leading-tight mt-0.5">
                    {card.namaProduk}
                  </div>
                  {card.namaPerusahaan && card.namaPerusahaan !== card.namaProduk && (
                    <div className="text-xs font-bold text-slate-600">{card.namaPerusahaan}</div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                      <Calendar size={11} /> Masa Berlaku
                    </div>
                    <div className="text-xs font-black text-slate-900 mt-0.5">{card.dateSummary}</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5">
                    <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                      <ShieldCheck size={11} /> Tiket Kru
                    </div>
                    <div
                      className={`text-xs font-black mt-0.5 ${
                        card.statusBayarKru === 'Lunas' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {card.statusBayarKru}
                    </div>
                  </div>
                </div>

                {(card.jumlahMotor > 0 || card.jumlahMobil > 0) && (
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="text-[10px] font-extrabold text-slate-400 uppercase">Kuota Kendaraan Promo:</span>
                    <div className="flex items-center gap-3">
                      {card.jumlahMotor > 0 && (
                        <span className="flex items-center gap-1">
                          <Bike size={13} className="text-emerald-700" /> {card.jumlahMotor} Motor
                        </span>
                      )}
                      {card.jumlahMobil > 0 && (
                        <span className="flex items-center gap-1">
                          <Car size={13} className="text-emerald-700" /> {card.jumlahMobil} Mobil
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Aksi Check-In 1 Klik (PIN sudah terverifikasi di awal) */}
              {statusType === 'valid_ready' && (
                <form onSubmit={handleCheckIn} className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Nama / Pintu Gerbang (Opsional)
                    </label>
                    <input
                      type="text"
                      value={officerName}
                      onChange={(e) => setOfficerName(e.target.value)}
                      placeholder="Contoh: Pintu Utara - Budi"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold focus:border-emerald-600 outline-none"
                    />
                  </div>

                  {checkInError && (
                    <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      {checkInError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-sm shadow-md flex items-center justify-center gap-2 transition-all"
                  >
                    {submitting ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                    TANDAI SUDAH MASUK HARI INI
                  </button>
                </form>
              )}

              {/* Tombol Scan Kartu Berikutnya */}
              <button
                type="button"
                onClick={openNextScan}
                className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <Camera size={18} /> Scan Kartu Kru Berikutnya
              </button>

              <div className="text-center text-[11px] font-semibold text-slate-400 pt-1">
                Sistem Verifikasi Internal &bull; Taman Margasatwa Ragunan
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
