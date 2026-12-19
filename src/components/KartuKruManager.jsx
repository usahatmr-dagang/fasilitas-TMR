import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Car,
  Bike,
  Users,
  Printer,
  Receipt,
  Save,
  Search,
  CheckCircle2,
  Clock,
  QrCode,
  Layers,
  RefreshCw,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Info,
  Camera,
  Copy,
  Check
} from 'lucide-react';
import { db } from '../firebase';
import { collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import {
  extractPromoDates,
  formatDatesSummary,
  formatPromoDisplayName
} from '../utils/promoDateHelper';
import {
  TARIF_KRU_PER_HARI,
  TARIF_MOTOR_PER_HARI,
  TARIF_MOBIL_PER_HARI,
  calculateKruTicketBreakdown,
  getStandLabelFromPromo,
  openKartuKruPrintWindow,
  openKuitansiTiketKruWindow
} from '../utils/kartuKruHelper';

const getTodayWIB = () => {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatRupiah = (angka) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(Number(angka) || 0);

export default function KartuKruManager({ promoList = [], initialPromoId = null, onBack }) {
  const todayYMD = useMemo(() => getTodayWIB(), []);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllPromos, setShowAllPromos] = useState(Boolean(initialPromoId));
  const [printStyle, setPrintStyle] = useState('dark'); // 'dark' | 'light'
  const [logoBwContrast, setLogoBwContrast] = useState(true);

  // Draft konfigurasi kru per promoId
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [savedNoticeId, setSavedNoticeId] = useState(null);
  const [printingId, setPrintingId] = useState(null);

  // Pilihan gabung cetak F4 (multi-brand dalam 1 lembar 8 kartu)
  const [batchSelectedIds, setBatchSelectedIds] = useState([]);

  // Ringkasan scan hari ini dari /api/cek-kru
  const [scanSummaryByPromo, setScanSummaryByPromo] = useState({});
  const [loadingScans, setLoadingScans] = useState(false);
  const [copiedScanLink, setCopiedScanLink] = useState(false);

  const handleCopyScanLink = async () => {
    const url = `${window.location.origin}/scan-kru`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedScanLink(true);
      setTimeout(() => setCopiedScanLink(false), 2500);
    } catch {
      window.prompt('Salin link Scanner Gerbang di bawah ini:', url);
    }
  };

  const fetchTodayScans = async () => {
    setLoadingScans(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'kruScanLogs'), where('date', '==', todayYMD))
      );
      const byPromo = {};
      snap.forEach((d) => {
        const data = d.data() || {};
        if (!data.promoId) return;
        if (!byPromo[data.promoId]) byPromo[data.promoId] = [];
        byPromo[data.promoId].push({
          kruNo: data.kruNo,
          scannedTimeWIB: data.scannedTimeWIB || '',
          gateOfficer: data.gateOfficer || ''
        });
      });
      setScanSummaryByPromo(byPromo);
    } catch (err) {
      console.error('Gagal memuat log scan kru hari ini:', err);
    } finally {
      setLoadingScans(false);
    }
  };

  useEffect(() => {
    fetchTodayScans();
  }, [todayYMD]);

  // Helper mengambil state form untuk sebuah promo
  const getDraft = (promo) => {
    if (drafts[promo.id]) return drafts[promo.id];
    const kt = promo.kruTicket || {};
    const dates = extractPromoDates(promo);
    const defaultDays = kt.jumlahHari || dates.length || parseInt(promo.jumlahHari, 10) || 1;
    return {
      jumlahKru: kt.jumlahKru ?? 2,
      jumlahMotor: kt.jumlahMotor ?? 0,
      jumlahMobil: kt.jumlahMobil ?? 0,
      jumlahHari: defaultDays,
      statusBayar: kt.statusBayar || 'Belum Bayar'
    };
  };

  const updateDraftField = (promo, field, value) => {
    const current = getDraft(promo);
    setDrafts((prev) => ({
      ...prev,
      [promo.id]: {
        ...current,
        [field]: value
      }
    }));
  };

  const isDirty = (promo) => {
    if (!drafts[promo.id]) return false;
    const d = drafts[promo.id];
    const kt = promo.kruTicket || {};
    const dates = extractPromoDates(promo);
    const baseDays = kt.jumlahHari || dates.length || parseInt(promo.jumlahHari, 10) || 1;
    return (
      Number(d.jumlahKru) !== Number(kt.jumlahKru ?? 2) ||
      Number(d.jumlahMotor) !== Number(kt.jumlahMotor ?? 0) ||
      Number(d.jumlahMobil) !== Number(kt.jumlahMobil ?? 0) ||
      Number(d.jumlahHari) !== Number(baseDays) ||
      d.statusBayar !== (kt.statusBayar || 'Belum Bayar') ||
      !promo.kruTicket
    );
  };

  // Simpan hanya sub-objek kruTicket (aman, tidak menyentuh data transfer/sewa/rekon)
  const saveKruConfig = async (promo, silent = false) => {
    const d = getDraft(promo);
    const calc = calculateKruTicketBreakdown(d);
    if (calc.kru < 1) {
      if (!silent) alert('Jumlah kru minimal 1 orang.');
      return null;
    }

    const payload = {
      jumlahKru: calc.kru,
      jumlahMotor: calc.motor,
      jumlahMobil: calc.mobil,
      jumlahHari: calc.hari,
      totalBiaya: calc.grandTotal,
      statusBayar: d.statusBayar || 'Belum Bayar',
      updatedAt: new Date().toISOString()
    };

    setSavingId(promo.id);
    try {
      await updateDoc(doc(db, 'promoList', promo.id), {
        kruTicket: payload
      });
      setSavedNoticeId(promo.id);
      setTimeout(() => {
        setSavedNoticeId((prev) => (prev === promo.id ? null : prev));
      }, 2500);
      return payload;
    } catch (err) {
      console.error('Gagal menyimpan data kru:', err);
      if (!silent) alert('Gagal menyimpan konfigurasi kru ke database.');
      return null;
    } finally {
      setSavingId(null);
    }
  };

  const handlePrintSingle = async (promo) => {
    setPrintingId(promo.id);
    try {
      const d = getDraft(promo);
      // Simpan otomatis ke Firestore agar QR scan gerbang langsung mengenal jumlahKru & statusBayar terbaru
      if (isDirty(promo) || !promo.kruTicket) {
        await saveKruConfig(promo, true);
      }
      await openKartuKruPrintWindow(
        [
          {
            promo,
            jumlahKru: parseInt(d.jumlahKru, 10) || 1,
            jumlahMotor: parseInt(d.jumlahMotor, 10) || 0,
            jumlahMobil: parseInt(d.jumlahMobil, 10) || 0,
            statusBayar: d.statusBayar
          }
        ],
        { style: printStyle, logoBwContrast }
      );
    } finally {
      setPrintingId(null);
    }
  };

  const handlePrintKuitansi = async (promo) => {
    const d = getDraft(promo);
    if (isDirty(promo) || !promo.kruTicket) {
      await saveKruConfig(promo, true);
    }
    openKuitansiTiketKruWindow({
      promo,
      jumlahKru: d.jumlahKru,
      jumlahMotor: d.jumlahMotor,
      jumlahMobil: d.jumlahMobil,
      jumlahHari: d.jumlahHari
    });
  };

  const toggleBatchSelect = (promoId) => {
    setBatchSelectedIds((prev) =>
      prev.includes(promoId) ? prev.filter((id) => id !== promoId) : [...prev, promoId]
    );
  };

  const handlePrintBatch = async () => {
    const items = [];
    for (const id of batchSelectedIds) {
      const promo = promoList.find((p) => p.id === id);
      if (!promo) continue;
      const d = getDraft(promo);
      if (isDirty(promo) || !promo.kruTicket) {
        await saveKruConfig(promo, true);
      }
      items.push({
        promo,
        jumlahKru: parseInt(d.jumlahKru, 10) || 1,
        jumlahMotor: parseInt(d.jumlahMotor, 10) || 0,
        jumlahMobil: parseInt(d.jumlahMobil, 10) || 0,
        statusBayar: d.statusBayar
      });
    }
    if (items.length === 0) return;
    setPrintingId('BATCH');
    try {
      await openKartuKruPrintWindow(items, { style: printStyle, logoBwContrast });
    } finally {
      setPrintingId(null);
    }
  };

  // Filter dan urutkan promo: default tampilkan promo aktif/mendatang (atau target initialPromoId)
  const filteredPromos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return promoList
      .map((promo) => {
        const dates = extractPromoDates(promo);
        const upcomingDates = dates.filter((d) => d >= todayYMD);
        const isActiveOrUpcoming = upcomingDates.length > 0 || dates.length === 0;
        const isTodayActive = dates.includes(todayYMD);
        return {
          promo,
          dates,
          upcomingDates,
          isActiveOrUpcoming,
          isTodayActive,
          firstDate: upcomingDates[0] || dates[0] || '9999-99-99'
        };
      })
      .filter((row) => {
        if (initialPromoId && row.promo.id === initialPromoId) return true;
        if (!showAllPromos && !row.isActiveOrUpcoming) return false;
        if (!q) return true;
        const hay = `${row.promo.namaProduk || ''} ${row.promo.namaPerusahaan || ''} ${getStandLabelFromPromo(row.promo)} ${row.promo.tanggalPromo || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (initialPromoId) {
          if (a.promo.id === initialPromoId) return -1;
          if (b.promo.id === initialPromoId) return 1;
        }
        if (a.isTodayActive !== b.isTodayActive) return a.isTodayActive ? -1 : 1;
        return a.firstDate.localeCompare(b.firstDate);
      });
  }, [promoList, searchQuery, showAllPromos, todayYMD, initialPromoId]);

  // Statistik Mode Gabung F4
  const batchStats = useMemo(() => {
    let totalCards = 0;
    batchSelectedIds.forEach((id) => {
      const p = promoList.find((x) => x.id === id);
      if (!p) return;
      const d = getDraft(p);
      totalCards += Math.max(1, parseInt(d.jumlahKru, 10) || 1);
    });
    const sheets = totalCards > 0 ? Math.ceil(totalCards / 8) : 0;
    const remainder = totalCards % 8;
    const emptySlots = remainder === 0 ? 0 : 8 - remainder;
    return { totalCards, sheets, emptySlots };
  }, [batchSelectedIds, promoList, drafts]);

  return (
    <div className="space-y-5">
      {/* Header Panel */}
      <div className="bg-white rounded-3xl shadow-sm border border-emerald-100 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-2.5 bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 rounded-xl transition-all shrink-0"
              title="Kembali ke Kalender Promo"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <div>
            <h2 className="text-xl font-black text-emerald-950 flex items-center gap-2">
              <BadgeCheck className="text-emerald-600" size={24} />
              Kartu Tanda Kru Promo &amp; Tiket Masuk
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-slate-500 mt-0.5">
              Cetak ID Card Kru format <span className="text-emerald-800 font-bold">8 Kartu / Lembar F4 Landscape</span> (Hitam-Putih Elegan + QR Verifikasi) &amp; Kuitansi Tiket Kru/Kendaraan.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-600 flex items-center gap-2">
            <ShieldCheck size={15} className="text-emerald-600" />
            PIN Gerbang: <span className="font-mono font-black text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-200">123456</span>
          </div>
          <a
            href="/scan-kru"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all"
            title="Buka halaman kamera pemindai QR khusus petugas gerbang"
          >
            <Camera size={14} className="text-emerald-400" />
            Scanner Kamera Gerbang
          </a>
          <button
            type="button"
            onClick={handleCopyScanLink}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5 transition-all"
            title="Salin link /scan-kru untuk dikirim ke HP petugas gerbang"
          >
            {copiedScanLink ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
            {copiedScanLink ? 'Link Tersalin!' : 'Salin Link Scan'}
          </button>
          <button
            type="button"
            onClick={fetchTodayScans}
            disabled={loadingScans}
            className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <RefreshCw size={14} className={loadingScans ? 'animate-spin' : ''} />
            Refresh Scan
          </button>
        </div>
      </div>

      {/* Pengaturan Gaya Cetak B&W & Filter Bar */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Search & Filter */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk, perusahaan/CV, atau nomor stand..."
              className="w-full pl-10 pr-4 py-2 text-sm font-semibold border border-slate-200 rounded-xl focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAllPromos((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
              showAllPromos
                ? 'bg-emerald-700 text-white border-emerald-800'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {showAllPromos ? 'Semua Promo (Termasuk Lewat)' : 'Hanya Promo Aktif & Mendatang'}
          </button>
        </div>

        {/* Pengaturan Cetak Printer Hitam-Putih */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setPrintStyle('dark')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                printStyle === 'dark' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Header Hitam
            </button>
            <button
              type="button"
              onClick={() => setPrintStyle('light')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                printStyle === 'light' ? 'bg-white text-slate-900 shadow-sm border border-slate-300' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hemat Tinta
            </button>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => setLogoBwContrast(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                logoBwContrast ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Mempertegas warna logo TMR agar tercetak tajam & pekat di printer hitam-putih"
            >
              Logo B&amp;W Pekat
            </button>
            <button
              type="button"
              onClick={() => setLogoBwContrast(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                !logoBwContrast ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Logo Warna Asli
            </button>
          </div>
        </div>
      </div>

      {/* Info Tarif Cepat */}
      <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-900">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5"><Info size={14} className="text-emerald-700" /> Tarif Tiket Kru:</span>
          <span>👤 Kru: <b>{formatRupiah(TARIF_KRU_PER_HARI)}</b>/org/hari</span>
          <span>🏍️ Motor: <b>{formatRupiah(TARIF_MOTOR_PER_HARI)}</b>/unit/hari</span>
          <span>🚗 Mobil: <b>{formatRupiah(TARIF_MOBIL_PER_HARI)}</b>/unit/hari</span>
        </div>
        <span className="text-[11px] font-semibold text-emerald-700">
          Keamanan QR: QR kartu berupa <b>kode internal (bukan link web)</b> &mdash; hanya bisa di-scan lewat <b>Scanner Kamera Gerbang</b> dengan PIN Petugas.
        </span>
      </div>

      {/* Sticky Bar Mode Gabung F4 */}
      {batchSelectedIds.length > 0 && (
        <div className="sticky top-2 z-20 bg-slate-900 text-white rounded-2xl p-4 shadow-xl border border-slate-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <Layers size={20} />
            </div>
            <div>
              <div className="text-sm font-black">
                Mode Gabung Cetak F4: {batchSelectedIds.length} Brand &bull; Total {batchStats.totalCards} Kartu ({batchStats.sheets} Lembar F4)
              </div>
              <div className="text-xs text-slate-300 font-semibold">
                {batchStats.emptySlots === 0
                  ? 'Pas penuh 8/8 slot per lembar F4 — tidak ada kertas terbuang!'
                  : `Sisa ${batchStats.emptySlots} slot kosong di lembar terakhir (bisa tambah brand lain untuk penuhi 8 kartu).`}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setBatchSelectedIds([])}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={handlePrintBatch}
              disabled={printingId === 'BATCH'}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-2 shadow-md transition-all"
            >
              {printingId === 'BATCH' ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}
              Cetak Gabung F4 ({batchStats.totalCards} Kartu)
            </button>
          </div>
        </div>
      )}

      {/* Daftar Promo & Editor Kartu Kru */}
      {filteredPromos.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <p className="text-sm font-bold text-slate-500">
            Tidak ada jadwal promo yang cocok dengan pencarian/filter.
          </p>
          {!showAllPromos && (
            <button
              type="button"
              onClick={() => setShowAllPromos(true)}
              className="mt-3 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-800 font-bold text-xs border border-emerald-200 hover:bg-emerald-100"
            >
              Tampilkan Semua Promo (Termasuk Tanggal Lewat)
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPromos.map(({ promo, dates, isTodayActive }) => {
            const draft = getDraft(promo);
            const calc = calculateKruTicketBreakdown(draft);
            const standLabel = getStandLabelFromPromo(promo);
            const dateSummary = dates.length > 0 ? formatDatesSummary(dates) : (promo.tanggalPromo || '-');
            const isSelectedBatch = batchSelectedIds.includes(promo.id);
            const todayScans = scanSummaryByPromo[promo.id] || [];
            const dirty = isDirty(promo);
            const isFocused = initialPromoId === promo.id;

            return (
              <div
                key={promo.id}
                className={`bg-white rounded-2xl border-2 transition-all p-4 sm:p-5 shadow-sm ${
                  isFocused
                    ? 'border-emerald-500 ring-4 ring-emerald-500/10'
                    : isSelectedBatch
                    ? 'border-slate-900 bg-slate-50/40'
                    : 'border-slate-200 hover:border-emerald-300'
                }`}
              >
                {/* Top Header Row */}
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white text-[11px] font-black tracking-wide">
                        {standLabel}
                      </span>
                      {isTodayActive && (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black uppercase">
                          Aktif Hari Ini
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border ${
                          draft.statusBayar === 'Lunas'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        Tiket Kru: {draft.statusBayar}
                      </span>
                      {todayScans.length > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-black flex items-center gap-1">
                          <QrCode size={11} />
                          Scan Hari Ini: {todayScans.length} / {calc.kru} Kru
                        </span>
                      )}
                    </div>

                    <h3 className="text-base sm:text-lg font-black text-slate-900 leading-snug">
                      {formatPromoDisplayName(promo.namaPerusahaan, promo.namaProduk)}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-bold text-slate-600 mt-1">
                      <span>
                        Produk: <b className="text-slate-900">{promo.namaProduk || '-'}</b>
                      </span>
                      <span className="text-slate-300">&bull;</span>
                      <span>
                        PT / CV: <b className="text-slate-900">{promo.namaPerusahaan || '-'}</b>
                      </span>
                      {promo.namaPenandaTangan && (
                        <>
                          <span className="text-slate-300">&bull;</span>
                          <span>
                            PIC: <b className="text-slate-800">{promo.namaPenandaTangan}</b>
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-500 mt-1">
                      Jadwal: <span className="text-slate-800">{dateSummary}</span> ({dates.length || draft.jumlahHari} hari)
                    </p>
                  </div>

                  {/* Checkbox Gabung F4 & Link Test QR */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label
                      className={`cursor-pointer select-none px-3 py-2 rounded-xl border-2 text-xs font-black flex items-center gap-2 transition-all ${
                        isSelectedBatch
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelectedBatch}
                        onChange={() => toggleBatchSelect(promo.id)}
                        className="w-4 h-4 accent-emerald-500 rounded"
                      />
                      Gabung F4 ({calc.kru} Kartu)
                    </label>
                    <a
                      href={`/cek-kru?p=${encodeURIComponent(promo.id)}&k=1`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all"
                      title="Buka halaman hasil scan QR Kru #1 (untuk tes petugas gerbang)"
                    >
                      <ExternalLink size={13} /> Tes QR #1
                    </a>
                  </div>
                </div>

                {/* Form Inputs Kru & Kendaraan */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-4">
                  <div>
                    <label className="text-[11px] font-extrabold text-slate-600 uppercase flex items-center gap-1 mb-1">
                      <Users size={13} className="text-emerald-600" /> Jumlah Kru
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={draft.jumlahKru}
                      onChange={(e) => updateDraftField(promo, 'jumlahKru', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border-2 border-slate-200 focus:border-emerald-500 outline-none text-sm font-black text-slate-900"
                    />
                    <span className="text-[10px] font-semibold text-slate-400">@ Rp 4.000/hr</span>
                  </div>

                  <div>
                    <label className="text-[11px] font-extrabold text-slate-600 uppercase flex items-center gap-1 mb-1">
                      <Bike size={13} className="text-emerald-600" /> Motor
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="50"
                      value={draft.jumlahMotor}
                      onChange={(e) => updateDraftField(promo, 'jumlahMotor', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border-2 border-slate-200 focus:border-emerald-500 outline-none text-sm font-black text-slate-900"
                    />
                    <span className="text-[10px] font-semibold text-slate-400">@ Rp 3.000/hr</span>
                  </div>

                  <div>
                    <label className="text-[11px] font-extrabold text-slate-600 uppercase flex items-center gap-1 mb-1">
                      <Car size={13} className="text-emerald-600" /> Mobil
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="30"
                      value={draft.jumlahMobil}
                      onChange={(e) => updateDraftField(promo, 'jumlahMobil', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border-2 border-slate-200 focus:border-emerald-500 outline-none text-sm font-black text-slate-900"
                    />
                    <span className="text-[10px] font-semibold text-slate-400">@ Rp 6.000/hr</span>
                  </div>

                  <div>
                    <label className="text-[11px] font-extrabold text-slate-600 uppercase flex items-center gap-1 mb-1">
                      <Clock size={13} className="text-emerald-600" /> Jumlah Hari
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={draft.jumlahHari}
                      onChange={(e) => updateDraftField(promo, 'jumlahHari', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border-2 border-slate-200 focus:border-emerald-500 outline-none text-sm font-black text-slate-900"
                    />
                    <span className="text-[10px] font-semibold text-slate-400">Otomatis dari jadwal</span>
                  </div>

                  <div className="col-span-2 sm:col-span-1">
                    <label className="text-[11px] font-extrabold text-slate-600 uppercase block mb-1">
                      Status Bayar Tiket
                    </label>
                    <select
                      value={draft.statusBayar}
                      onChange={(e) => updateDraftField(promo, 'statusBayar', e.target.value)}
                      className={`w-full px-3 py-2 rounded-xl border-2 outline-none text-sm font-black ${
                        draft.statusBayar === 'Lunas'
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                          : 'border-amber-300 bg-amber-50 text-amber-900'
                      }`}
                    >
                      <option value="Belum Bayar">Belum Bayar</option>
                      <option value="Lunas">Lunas</option>
                    </select>
                    <span className="text-[10px] font-semibold text-slate-400">Tercetak di Kartu</span>
                  </div>
                </div>

                {/* Summary Total + Action Buttons */}
                <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="font-bold text-slate-600">
                      Kru: <b className="text-slate-900">{formatRupiah(calc.subtotalKru)}</b>
                    </span>
                    {calc.motor > 0 && (
                      <span className="font-bold text-slate-600">
                        Motor: <b className="text-slate-900">{formatRupiah(calc.subtotalMotor)}</b>
                      </span>
                    )}
                    {calc.mobil > 0 && (
                      <span className="font-bold text-slate-600">
                        Mobil: <b className="text-slate-900">{formatRupiah(calc.subtotalMobil)}</b>
                      </span>
                    )}
                    <span className="font-black text-sm text-emerald-700">
                      Total Tiket: {formatRupiah(calc.grandTotal)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => saveKruConfig(promo)}
                      disabled={savingId === promo.id}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border-2 transition-all ${
                        savedNoticeId === promo.id
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-400'
                          : dirty
                          ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-sm'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                      }`}
                    >
                      {savingId === promo.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : savedNoticeId === promo.id ? (
                        <CheckCircle2 size={14} />
                      ) : (
                        <Save size={14} />
                      )}
                      {savedNoticeId === promo.id ? 'Tersimpan!' : 'Simpan Data'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintKuitansi(promo)}
                      className="px-3.5 py-2 rounded-xl text-xs font-black bg-white hover:bg-emerald-50 text-emerald-800 border-2 border-emerald-600 flex items-center gap-1.5 transition-all"
                    >
                      <Receipt size={14} />
                      Cetak Kuitansi Tiket
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintSingle(promo)}
                      disabled={printingId === promo.id}
                      className="px-4 py-2 rounded-xl text-xs font-black bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5 shadow-sm transition-all"
                    >
                      {printingId === promo.id ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
                      Cetak Kartu F4 ({calc.kru} Kru)
                    </button>
                  </div>
                </div>

                {/* Log Detail Scan Hari Ini jika ada */}
                {todayScans.length > 0 && (
                  <div className="mt-3 bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2 text-[11px] text-blue-900 font-semibold flex flex-wrap items-center gap-2">
                    <span className="font-black uppercase">Riwayat Scan Masuk Hari Ini ({todayYMD}):</span>
                    {todayScans
                      .sort((a, b) => (a.kruNo || 0) - (b.kruNo || 0))
                      .map((s, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 bg-white border border-blue-200 rounded-md font-bold text-blue-900"
                        >
                          Kru #{s.kruNo} &bull; {s.scannedTimeWIB || 'Tercatat'} ({s.gateOfficer || 'Gerbang'})
                        </span>
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
