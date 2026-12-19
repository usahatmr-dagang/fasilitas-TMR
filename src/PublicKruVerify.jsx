import React, { useState, useEffect } from 'react';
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
  RefreshCw,
  UserCheck
} from 'lucide-react';

const PIN_STORAGE_KEY = 'tmr_gate_officer_pin';
const OFFICER_STORAGE_KEY = 'tmr_gate_officer_name';

export default function PublicKruVerify() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);

  // Check-in petugas gerbang
  const [pin, setPin] = useState(() => localStorage.getItem(PIN_STORAGE_KEY) || '');
  const [hasSavedPin, setHasSavedPin] = useState(() => Boolean(localStorage.getItem(PIN_STORAGE_KEY)));
  const [officerName, setOfficerName] = useState(() => localStorage.getItem(OFFICER_STORAGE_KEY) || '');
  const [submitting, setSubmitting] = useState(false);
  const [checkInError, setCheckInError] = useState('');
  const [justCheckedIn, setJustCheckedIn] = useState(false);

  const params = new URLSearchParams(window.location.search);
  const promoId = params.get('p') || '';
  const kruNo = params.get('k') || '1';

  const fetchCardStatus = async () => {
    if (!promoId) {
      setLoading(false);
      setErrorMsg('Kode QR tidak lengkap. Pastikan memindai QR langsung dari Kartu Tanda Kru Promo TMR.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const resp = await fetch(`/api/cek-kru?p=${encodeURIComponent(promoId)}&k=${encodeURIComponent(kruNo)}`);
      const json = await resp.json();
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
  };

  useEffect(() => {
    fetchCardStatus();
  }, [promoId, kruNo]);

  const handleCheckIn = async (e) => {
    if (e) e.preventDefault();
    setCheckInError('');
    if (!pin.trim()) {
      setCheckInError('Masukkan PIN Petugas Gerbang terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch('/api/cek-kru', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          promoId,
          kruNo: parseInt(kruNo, 10) || 1,
          pin: pin.trim(),
          gateOfficer: officerName.trim() || 'Petugas Gerbang'
        })
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        if (resp.status === 403) {
          localStorage.removeItem(PIN_STORAGE_KEY);
          setHasSavedPin(false);
        }
        setCheckInError(json.message || 'Gagal mencatat masuk hari ini.');
        return;
      }

      // Simpan PIN & Nama Petugas di HP ini agar scan berikutnya cukup 1 klik
      localStorage.setItem(PIN_STORAGE_KEY, pin.trim());
      setHasSavedPin(true);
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

  // Tentukan status utama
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
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header Resmi TMR */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white p-1.5 flex items-center justify-center shrink-0">
              <img src="/logo-ragunan.png" alt="Logo TMR" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                UPT Taman Margasatwa Ragunan
              </div>
              <h1 className="text-sm font-black tracking-wide uppercase">
                Verifikasi Kartu Kru Promo
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchCardStatus}
            disabled={loading}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-all"
            title="Muat ulang status"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 size={36} className="animate-spin text-emerald-600" />
              <p className="text-xs font-bold uppercase tracking-wider">Memeriksa keaslian kartu...</p>
            </div>
          ) : statusType === 'notfound' ? (
            <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl p-6 text-center space-y-2">
              <XCircle size={48} className="text-rose-600 mx-auto" />
              <h2 className="text-lg font-black text-rose-900 uppercase">Kartu Tidak Terdaftar</h2>
              <p className="text-xs font-semibold text-rose-700 leading-relaxed">{errorMsg}</p>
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

              {/* Detail Kartu Kru (Public-Safe) */}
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

              {/* Aksi Check-In Petugas Gerbang (hanya muncul jika valid & belum scan hari ini) */}
              {statusType === 'valid_ready' && (
                <form onSubmit={handleCheckIn} className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-black text-emerald-950 uppercase flex items-center gap-1.5">
                      <Lock size={14} className="text-emerald-700" />
                      Konfirmasi Masuk Petugas Gerbang
                    </div>
                    {hasSavedPin && (
                      <button
                        type="button"
                        onClick={() => {
                          localStorage.removeItem(PIN_STORAGE_KEY);
                          setHasSavedPin(false);
                          setPin('');
                        }}
                        className="text-[10px] font-bold text-slate-500 underline"
                      >
                        Ganti PIN
                      </button>
                    )}
                  </div>

                  {!hasSavedPin && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        PIN Petugas Gerbang (1x input, otomatis tersimpan di HP ini)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        placeholder="Masukkan 6 digit PIN"
                        className="w-full px-3.5 py-2.5 rounded-xl border-2 border-emerald-300 bg-white text-sm font-black tracking-widest focus:border-emerald-600 outline-none"
                        required
                      />
                    </div>
                  )}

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

              <div className="text-center text-[11px] font-semibold text-slate-400 pt-1">
                Sistem Verifikasi Resmi &bull; UPT Taman Margasatwa Ragunan
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
