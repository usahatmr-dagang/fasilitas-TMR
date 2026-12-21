import React, { useState, useEffect, useRef, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { 
  Calendar as CalendarIcon, 
  MapPin, 
  Move, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Save, 
  Loader2, 
  Info,
  Plus,
  Trash2,
  Edit3,
  Flag,
  Package,
  AlertTriangle,
  ArrowRightLeft,
  Lock,
  Check,
  Layers,
  ExternalLink,
  RotateCcw,
  Camera,
  Upload,
  ZoomIn,
  Tag,
  Unlink,
  ListChecks,
  Search,
  Split,
  Sparkles,
  Copy
} from 'lucide-react';
import { db } from '../firebase';
import { collection, doc, onSnapshot, setDoc, getDoc, addDoc, updateDoc, writeBatch } from 'firebase/firestore';
import {
  defaultTitikPromoList,
  promoMapLandmarks,
  mergeTitikWithFirestore,
  getDefaultLabelDirection,
  PROMO_MAP_VERSION,
  MY_MAPS_SOURCE_URL,
  PROMO_MAP_CENTER
} from '../data/defaultTitikPromo';
import {
  monthNames,
  normalizeDateToYMD,
  formatShortDate,
  extractPromoDates,
  isPromoOnDate,
  getPromoRequestedTitikQty,
  getPromoMaxRequestedTitikQty,
  getPromoTitikAllocations,
  getTotalAllocatedQty,
  buildTitikAllocationPayload,
  formatPromoDisplayName,
  getPromoDateQtyMap,
  hasVariableTitikPerDate,
  formatPerDateQtySummary,
  getAllocationEffectiveDates,
  getRemainingDateQtyMap,
  hasPromoBannerOnDate,
  getPromoBannerCountOnDate,
  formatDatesSummary,
  generateDatesRange
} from '../utils/promoDateHelper';

// Konfigurasi Google Street (Roadmap) & Satelit Hybrid khusus kawasan Ragunan
const GOOGLE_STREET_URL = 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';
const GOOGLE_SATELLITE_URL = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';

// Escape karakter HTML agar nama produk/brand aman dirender di label Leaflet
const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Ambil daftar ID titik eksplisit yang sudah ditempatkan admin pada suatu promo
const getExplicitTitikIds = (promo, validTitikIds = null) => {
  return getPromoTitikAllocations(promo, validTitikIds).map(a => a.titikId);
};

/**
 * SISTEM ALOKASI MANUAL OLEH ADMIN & ANTI-TABRAKAN (100% BEBAS BENTROK)
 * Defaultnya promo yang baru masuk BELUM ditempatkan di titik mana pun.
 * Hanya promo yang sudah secara eksplisit ditempatkan admin (titikIds / titikId) yang tampil di peta.
 */
const computeAllocationForDate = (promoList, dateYMD, titikList) => {
  const allocation = {}; // titikId -> promo object
  const promoToTitikMap = {}; // promoId -> array of titikIds
  if (!dateYMD || !promoList || promoList.length === 0 || !titikList || titikList.length === 0) {
    return { allocation, promoToTitikMap };
  }

  const activePromos = promoList.filter(p => isPromoOnDate(p, dateYMD));
  if (activePromos.length === 0) {
    return { allocation, promoToTitikMap };
  }

  const occupied = new Set();
  const validTitikIds = new Set(titikList.map(t => t.id));

  activePromos.forEach(promo => {
    const allocs = getPromoTitikAllocations(promo, validTitikIds);
    if (allocs.length > 0) {
      const assigned = [];
      allocs.forEach(alloc => {
        // Hanya tempati titik pada dateYMD jika alokasi berlaku untuk tanggal tersebut
        const appliesOnDate = !alloc.dates || alloc.dates.length === 0 || alloc.dates.includes(dateYMD);
        if (appliesOnDate && !occupied.has(alloc.titikId)) {
          occupied.add(alloc.titikId);
          allocation[alloc.titikId] = promo;
          assigned.push(alloc.titikId);
        }
      });
      if (assigned.length > 0) {
        promoToTitikMap[promo.id] = assigned;
      }
    }
  });

  return { allocation, promoToTitikMap };
};

export default function PromoMapView({ promoList = [], initialDate = null, initialTitikId = null, onClose }) {
  const getTodayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const [selectedDate, setSelectedDate] = useState(initialDate ? normalizeDateToYMD(initialDate) : getTodayStr());
  const [filterZona, setFilterZona] = useState('SEMUA');
  const [isDragMode, setIsDragMode] = useState(false);
  const [mapLayer, setMapLayer] = useState('street'); // 'street' | 'satellite'
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [showStandLabels, setShowStandLabels] = useState(true);
  const [showUnassignedPanel, setShowUnassignedPanel] = useState(false);
  const [unassignedSearch, setUnassignedSearch] = useState('');
  const [unassignedFilterMode, setUnassignedFilterMode] = useState('upcoming'); // 'upcoming' | 'selectedDate'
  const [placingPromoId, setPlacingPromoId] = useState(null);
  const [placingQty, setPlacingQty] = useState(1);
  const [selectedAssignPromoId, setSelectedAssignPromoId] = useState('');
  const [selectedAssignQty, setSelectedAssignQty] = useState(1);
  const [isAssigningTitik, setIsAssigningTitik] = useState(false);

  // Modal Pemecahan Titik Promo (Split 1 promo multi-titik ke beberapa nomor stand dengan jumlah berbeda)
  const [splitModalPromo, setSplitModalPromo] = useState(null);
  const [splitRows, setSplitRows] = useState([]);
  const [isSavingSplit, setIsSavingSplit] = useState(false);
  const [isResettingMyMaps, setIsResettingMyMaps] = useState(false);
  const [titikList, setTitikList] = useState(defaultTitikPromoList);
  const [selectedTitik, setSelectedTitik] = useState(null);

  // Auto-focus ke initialTitikId jika diarahkan dari dashboard Kelola Titik
  useEffect(() => {
    if (initialTitikId && titikList && titikList.length > 0) {
      const found = titikList.find(t => t.id === initialTitikId || t.nomor === Number(initialTitikId) || t.kode === initialTitikId);
      if (found) {
        setSelectedTitik(found);
        setEditTitikForm({
          nama: found.nama || `Stand ${String(found.nomor).padStart(2, '0')}`,
          zona: found.zona || '',
          keterangan: found.keterangan || '',
          lat: found.lat,
          lng: found.lng
        });
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([found.lat, found.lng], 19, { animate: true });
        }
      }
    }
  }, [initialTitikId, titikList]);
  const [isSavingTitik, setIsSavingTitik] = useState(false);
  const [toast, setToast] = useState(null);

  // Form Booking Baru / Edit Booking
  const [isBookingFormOpen, setIsBookingFormOpen] = useState(false);
  const [editingBookingId, setEditingBookingId] = useState(null);
  const [isSavingBooking, setIsSavingBooking] = useState(false);
  const [isDeletingBooking, setIsDeletingBooking] = useState(false);
  
  const [bookingFormData, setBookingFormData] = useState({
    namaPerusahaan: '',
    namaProduk: '',
    dateMode: 'range',
    startDate: '',
    endDate: '',
    hasBanner: false,
    jumlahBanner: '1',
    catatan: ''
  });

  // Modal Pindah Titik (Relokasi Titik)
  const [relocateModalData, setRelocateModalData] = useState(null); // { promo, currentTitikId }
  const [targetNewTitikId, setTargetNewTitikId] = useState('');
  const [isSavingRelocation, setIsSavingRelocation] = useState(false);

  // Form edit koordinat & zona titik
  const [editTitikForm, setEditTitikForm] = useState({
    nama: '',
    zona: '',
    keterangan: '',
    labelDirection: '',
    lat: 0,
    lng: 0
  });

  // State Foto Lokasi per Titik (On-Demand dari koleksi titikPromoPhotos agar peta tetap ringan)
  const [customPhotos, setCustomPhotos] = useState([]);
  const [removedDefaultPhotos, setRemovedDefaultPhotos] = useState([]);
  const [aiTentPhoto, setAiTentPhoto] = useState(null);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);
  const photoInputRef = useRef(null);
  const aiPhotoInputRef = useRef(null);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});
  const tileLayerRef = useRef(null);
  const landmarksLayerRef = useRef(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // 1. Sinkronisasi Data 81 Titik Stand Promo (Google My Maps v2 + Firestore override)
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'masterTitikPromo'), (snapshot) => {
      if (!snapshot.empty) {
        const remotePoints = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setTitikList(mergeTitikWithFirestore(remotePoints));
      } else {
        setTitikList(defaultTitikPromoList);
      }
    }, (err) => {
      console.warn("Gagal membaca masterTitikPromo:", err);
      setTitikList(defaultTitikPromoList);
    });

    return () => unsub();
  }, []);

  // Zona unik
  const uniqueZones = useMemo(() => {
    const zones = new Set();
    titikList.forEach(t => {
      if (t.zona && t.zona.trim()) {
        zones.add(t.zona.trim());
      }
    });
    return Array.from(zones);
  }, [titikList]);

  // 2. HASIL ALOKASI TITIK PADA TANGGAL TERPILIH (HANYA PROMO YANG SUDAH DITEMPATKAN ADMIN)
  const { allocation: bookedTitikOnSelectedDateMap } = useMemo(() => {
    return computeAllocationForDate(promoList, selectedDate, titikList);
  }, [promoList, selectedDate, titikList]);

  // 2b. DAFTAR PROMO MENDATANG YANG SUDAH DITEMPATKAN PER TITIK (UNTUK LABEL LANGSUNG DI PETA + INFO PECAHAN PER TANGGAL)
  const assignedUpcomingByTitik = useMemo(() => {
    const todayYMD = getTodayStr();
    const validTitikIds = new Set(titikList.map(t => t.id));
    const titikNameById = new Map(titikList.map(t => [t.id, t.nama || t.kode]));
    const map = {};

    promoList.forEach(promo => {
      const allocs = getPromoTitikAllocations(promo, validTitikIds);
      if (allocs.length === 0) return;

      const upcomingDates = extractPromoDates(promo).filter(dStr => dStr >= todayYMD);
      if (upcomingDates.length === 0) return;

      const dateQtyMap = getPromoDateQtyMap(promo, upcomingDates);
      const isVariablePerDate = hasVariableTitikPerDate(dateQtyMap);
      const totalRequestedQty = getPromoMaxRequestedTitikQty(promo, upcomingDates);
      const totalAllocatedQty = allocs.reduce((sum, a) => sum + a.qty, 0);
      const displayName = formatPromoDisplayName(promo.namaPerusahaan, promo.namaProduk);

      const splitSummary = allocs
        .map(a => {
          const effDates = getAllocationEffectiveDates(a, upcomingDates);
          const standLabel = titikNameById.get(a.titikId) || a.titikId;
          const dateNote = a.dates && a.dates.length > 0 && effDates.length !== upcomingDates.length
            ? ` [${formatDatesSummary(effDates)}]`
            : '';
          return `${standLabel}: ${a.qty} titik${dateNote}`;
        })
        .join(', ');

      allocs.forEach((alloc) => {
        const effDates = getAllocationEffectiveDates(alloc, upcomingDates);
        if (effDates.length === 0) return;

        const entry = {
          id: promo.id,
          titikId: alloc.titikId,
          qty: alloc.qty,
          totalRequestedQty,
          totalAllocatedQty,
          isVariablePerDate,
          isSplit: allocs.length > 1 || totalRequestedQty > 1,
          splitSummary,
          allocations: allocs,
          produk: promo.namaProduk || promo.namaPerusahaan || 'Promo',
          brand: promo.namaPerusahaan || '',
          displayName,
          dates: effDates,
          dateSummary: formatDatesSummary(effDates),
          isActiveOnSelectedDate: effDates.includes(selectedDate),
          hasBanner: Boolean(
            promo.hasBanner ||
            (parseInt(promo.jumlahBanner, 10) > 0) ||
            (promo.selectedDates && promo.selectedDates.some(d => typeof d === 'object' && parseInt(d?.banner, 10) > 0))
          ),
          jumlahBanner: parseInt(promo.jumlahBanner, 10) || (promo.hasBanner ? 1 : 0),
          rawPromo: promo
        };

        if (!map[alloc.titikId]) map[alloc.titikId] = [];
        map[alloc.titikId].push(entry);
      });
    });

    Object.values(map).forEach(list => {
      list.sort((a, b) => (a.dates[0] || '').localeCompare(b.dates[0] || ''));
    });

    return map;
  }, [promoList, titikList, selectedDate]);

  // 2c. ANTREAN PROMO MENDATANG YANG BELUM DITEMPATKAN (MENDUKUNG VARIASI JUMLAH TITIK PER TANGGAL)
  const unassignedUpcomingPromos = useMemo(() => {
    const todayYMD = getTodayStr();
    const validTitikIds = new Set(titikList.map(t => t.id));
    const titikNameById = new Map(titikList.map(t => [t.id, t.nama || t.kode]));
    const items = [];

    promoList.forEach(promo => {
      const upcomingDates = extractPromoDates(promo).filter(dStr => dStr >= todayYMD);
      if (upcomingDates.length === 0) return;

      const allocations = getPromoTitikAllocations(promo, validTitikIds);
      const assignedIds = [...new Set(allocations.map(a => a.titikId))];
      const requestedQty = getPromoMaxRequestedTitikQty(promo, upcomingDates);
      const remInfo = getRemainingDateQtyMap(promo, upcomingDates, validTitikIds);

      if (remInfo.hasRemaining) {
        const isVariablePerDate = hasVariableTitikPerDate(remInfo.requestedMap);
        const perDateScheduleSummary = formatPerDateQtySummary(remInfo.requestedMap);
        const remainingDateSummary = formatPerDateQtySummary(remInfo.remainingMap);
        const allocatedQty = isVariablePerDate
          ? Math.max(0, requestedQty - remInfo.maxRemainingQty)
          : allocations.reduce((sum, a) => sum + a.qty, 0);

        const allocationSummary = allocations
          .map(a => {
            const effDates = getAllocationEffectiveDates(a, upcomingDates);
            const standName = titikNameById.get(a.titikId) || a.titikId;
            const dateNote = a.dates && a.dates.length > 0 && effDates.length !== upcomingDates.length
              ? ` • ${formatDatesSummary(effDates)}`
              : '';
            return `${standName} (${a.qty} titik${dateNote})`;
          })
          .join(', ');

        items.push({
          id: promo.id,
          brand: promo.namaPerusahaan || 'Tanpa Brand',
          produk: promo.namaProduk || promo.namaPerusahaan || 'Produk Promo',
          displayName: formatPromoDisplayName(promo.namaPerusahaan, promo.namaProduk),
          dates: upcomingDates,
          dateSummary: formatDatesSummary(upcomingDates),
          perDateScheduleSummary,
          isVariablePerDate,
          requestedMap: remInfo.requestedMap,
          remainingMap: remInfo.remainingMap,
          remainingDates: remInfo.remainingDates,
          remainingDateSummary,
          requestedQty,
          allocatedQty,
          allocations,
          allocationSummary,
          assignedIds,
          remainingQty: remInfo.maxRemainingQty,
          recommendedPlaceQty: Math.max(1, remInfo.minRemainingQtyOnPendingDates || 1),
          isOnSelectedDate: upcomingDates.includes(selectedDate),
          rawPromo: promo
        });
      }
    });

    items.sort((a, b) => (a.dates[0] || '').localeCompare(b.dates[0] || ''));
    return items;
  }, [promoList, titikList, selectedDate]);

  // Promo yang sedang aktif dipilih dalam Mode Penempatan di Peta
  const placingPromo = useMemo(() => {
    if (!placingPromoId) return null;
    return unassignedUpcomingPromos.find(p => p.id === placingPromoId) || null;
  }, [placingPromoId, unassignedUpcomingPromos]);

  // Pastikan placingQty selalu tidak melebihi sisa titik promo yang sedang ditempatkan
  useEffect(() => {
    if (placingPromo) {
      setPlacingQty(prev => {
        const clamped = Math.min(Math.max(1, prev || 1), placingPromo.remainingQty);
        return clamped;
      });
    } else {
      setPlacingQty(1);
    }
  }, [placingPromo?.id, placingPromo?.remainingQty]);

  // Filter antrean belum ditempatkan untuk panel kiri
  const filteredUnassignedPromos = useMemo(() => {
    return unassignedUpcomingPromos.filter(item => {
      if (unassignedFilterMode === 'selectedDate' && !item.isOnSelectedDate) return false;
      if (unassignedSearch.trim()) {
        const q = unassignedSearch.toLowerCase().trim();
        return (
          item.brand.toLowerCase().includes(q) ||
          item.produk.toLowerCase().includes(q) ||
          item.dateSummary.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [unassignedUpcomingPromos, unassignedFilterMode, unassignedSearch]);

  // Statistik Titik
  const stats = useMemo(() => {
    const bookedOnDateCount = Object.keys(bookedTitikOnSelectedDateMap).length;
    const scheduledUpcomingCount = Object.keys(assignedUpcomingByTitik).length;
    return {
      total: titikList.length,
      booked: bookedOnDateCount,
      scheduled: scheduledUpcomingCount,
      available: Math.max(0, titikList.length - bookedOnDateCount),
      unassignedPromos: unassignedUpcomingPromos.length
    };
  }, [titikList, bookedTitikOnSelectedDateMap, assignedUpcomingByTitik, unassignedUpcomingPromos]);

  // Promo yang aktif pada selectedDate di titik yang sedang diklik (JAMINAN MAKSIMAL 1 PROMO)
  const activePromoOnSelectedTitik = useMemo(() => {
    if (!selectedTitik) return null;
    return bookedTitikOnSelectedDateMap[selectedTitik.id] || null;
  }, [selectedTitik, bookedTitikOnSelectedDateMap]);

  // 3. DAFTAR JADWAL AKTIF & MENDATANG DI TITIK TERPILIH (HANYA TANGGAL HARI INI & KE DEPAN)
  const titikSchedules = useMemo(() => {
    if (!selectedTitik) return [];
    const entries = assignedUpcomingByTitik[selectedTitik.id] || [];
    return entries.map((entry) => ({
      id: entry.id,
      namaPerusahaan: entry.brand || 'Tanpa Brand',
      namaProduk: entry.produk || 'Produk Promo',
      dates: entry.dates,
      tanggalPromo: entry.dateSummary,
      hasBanner: entry.hasBanner,
      jumlahBanner: entry.jumlahBanner,
      qty: entry.qty,
      totalRequestedQty: entry.totalRequestedQty,
      isSplit: entry.isSplit,
      splitSummary: entry.splitSummary,
      rawPromo: entry.rawPromo
    }));
  }, [selectedTitik, assignedUpcomingByTitik]);

  // 4. VALIDASI ANTI-BENTROK UNTUK FORM BOOKING
  const activeFormDates = useMemo(() => {
    if (bookingFormData.dateMode === 'range') {
      return generateDatesRange(bookingFormData.startDate, bookingFormData.endDate);
    }
    return bookingFormData.startDate ? [bookingFormData.startDate] : [];
  }, [bookingFormData.dateMode, bookingFormData.startDate, bookingFormData.endDate]);

  const conflictCheck = useMemo(() => {
    if (!selectedTitik || activeFormDates.length === 0) {
      return { hasConflict: false };
    }

    for (const dStr of activeFormDates) {
      const { allocation } = computeAllocationForDate(promoList, dStr, titikList);
      const existing = allocation[selectedTitik.id];
      if (existing && (!editingBookingId || existing.id !== editingBookingId)) {
        return {
          hasConflict: true,
          conflictingDate: dStr,
          conflictingBrand: existing.namaPerusahaan || existing.namaProduk,
          conflictingProduk: existing.namaProduk
        };
      }
    }

    return { hasConflict: false };
  }, [selectedTitik, activeFormDates, promoList, titikList, editingBookingId]);

  // 5. Inisialisasi Peta Leaflet Khusus Kawasan Ragunan (Sesuai Google My Maps)
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const ragunanBounds = L.latLngBounds(
        L.latLng(-6.3210, 106.8130),
        L.latLng(-6.3030, 106.8270)
      );

      const map = L.map(mapContainerRef.current, {
        center: PROMO_MAP_CENTER,
        zoom: 17,
        minZoom: 15,
        maxZoom: 21,
        maxBounds: ragunanBounds,
        maxBoundsViscosity: 1.0,
        zoomControl: false,
        preferCanvas: true
      });

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      tileLayerRef.current = L.tileLayer(GOOGLE_STREET_URL, {
        attribution: '&copy; Google Maps',
        bounds: ragunanBounds,
        minZoom: 15,
        maxNativeZoom: 20,
        maxZoom: 21,
        updateWhenIdle: true,
        updateWhenZooming: false,
        keepBuffer: 1
      }).addTo(map);

      landmarksLayerRef.current = L.layerGroup().addTo(map);

      // Fit awal agar semua 81 titik stand Google My Maps terlihat proporsional
      if (!initialTitikId && defaultTitikPromoList.length > 0) {
        const standBounds = L.latLngBounds(defaultTitikPromoList.map(t => [t.lat, t.lng]));
        map.fitBounds(standBounds, { padding: [36, 36], maxZoom: 17 });
      }

      mapInstanceRef.current = map;
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        landmarksLayerRef.current = null;
      }
    };
  }, []);

  // 5b. Ganti Basemap (Peta Jalan vs Satelit Hybrid)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const ragunanBounds = L.latLngBounds(
      L.latLng(-6.3210, 106.8130),
      L.latLng(-6.3030, 106.8270)
    );

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const url = mapLayer === 'satellite' ? GOOGLE_SATELLITE_URL : GOOGLE_STREET_URL;
    tileLayerRef.current = L.tileLayer(url, {
      attribution: '&copy; Google Maps',
      bounds: ragunanBounds,
      minZoom: 15,
      maxNativeZoom: 20,
      maxZoom: 21,
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 1
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [mapLayer]);

  // 5c. Render Layer Tanda-tanda / Patokan Lapangan dari Google My Maps (22 Landmark)
  useEffect(() => {
    const layer = landmarksLayerRef.current;
    if (!layer) return;

    layer.clearLayers();
    if (!showLandmarks) return;

    promoMapLandmarks.forEach((lm) => {
      let iconHtml = '';
      let iconSize = [16, 16];
      let iconAnchor = [8, 8];

      if (lm.type === 'office' || lm.type === 'bike' || lm.type === 'toilet') {
        const emoji = lm.type === 'office' ? '🏢' : lm.type === 'bike' ? '🚲' : '🚻';
        iconHtml = `
          <div style="display:flex;align-items:center;gap:4px;white-space:nowrap;transform:translate(-12px,-12px);">
            <span style="width:22px;height:22px;border-radius:9999px;background:${lm.color};color:#fff;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);display:inline-flex;align-items:center;justify-content:center;font-size:11px;">
              ${emoji}
            </span>
            <span style="background:rgba(15,23,42,0.86);color:#fff;font-size:9px;font-weight:800;padding:2px 6px;border-radius:6px;border:1px solid rgba(255,255,255,0.25);box-shadow:0 1px 4px rgba(0,0,0,0.3);letter-spacing:0.02em;">
              ${lm.label}
            </span>
          </div>
        `;
        iconSize = [24, 24];
        iconAnchor = [12, 12];
      } else {
        iconHtml = `
          <div style="width:12px;height:12px;border-radius:9999px;background:${lm.color};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></div>
        `;
        iconSize = [12, 12];
        iconAnchor = [6, 6];
      }

      const lmIcon = L.divIcon({
        className: 'custom-landmark-pin',
        html: iconHtml,
        iconSize,
        iconAnchor
      });

      const lmMarker = L.marker([lm.lat, lm.lng], {
        icon: lmIcon,
        zIndexOffset: lm.showLabel ? -10 : -80
      });

      lmMarker.bindTooltip(
        `<div style="font-size:11px;line-height:1.35;padding:2px 4px;">
          <b style="color:${lm.color};">📍 ${lm.label}</b><br/>
          <span style="color:#64748b;font-size:10px;">Tanda Patokan Google My Maps</span>
        </div>`,
        { offset: [0, -8], direction: 'top' }
      );

      lmMarker.addTo(layer);
    });
  }, [showLandmarks]);

  // Helper cek bentrok sebuah promo jika ditempatkan di titik tertentu pada daftar tanggal targetDates
  const findConflictAtTitik = (promoObj, targetTitikId, targetDates = null) => {
    const todayYMD = getTodayStr();
    const promoDates = Array.isArray(targetDates) && targetDates.length > 0
      ? targetDates
      : extractPromoDates(promoObj).filter(d => d >= todayYMD);
    const existingAtTarget = assignedUpcomingByTitik[targetTitikId] || [];
    for (const dStr of promoDates) {
      const conflict = existingAtTarget.find(
        item => item.id !== promoObj.id && item.dates.includes(dStr)
      );
      if (conflict) {
        return { date: dStr, conflict };
      }
    }
    return null;
  };

  // Tempatkan promo terdaftar (belum ditempatkan / masih punya sisa titik) ke titik stand tertentu
  // Otomatis menyesuaikan tanggal sisa untuk promo dengan variasi titik per hari (misal 1,2,5 = 1 titik; 3,4 = 2 titik)
  const handleAssignPromoToTitik = async (promoObj, targetTitik, qtyToPlace = 1) => {
    if (!promoObj || !targetTitik) return;
    const validTitikIds = new Set(titikList.map(t => t.id));
    const currentAllocs = getPromoTitikAllocations(promoObj, validTitikIds);
    const todayYMD = getTodayStr();
    const promoDates = extractPromoDates(promoObj).filter(d => d >= todayYMD);
    const remInfo = getRemainingDateQtyMap(promoObj, promoDates, validTitikIds);
    const displayLabel = formatPromoDisplayName(promoObj.namaPerusahaan, promoObj.namaProduk);

    if (!remInfo.hasRemaining) {
      showToast(`Seluruh jadwal titik untuk ${displayLabel} sudah ditempatkan. Gunakan menu Pecah Titik untuk mengubah komposisi.`, 'error');
      return;
    }

    const parsedQty = Math.max(1, parseInt(qtyToPlace, 10) || 1);
    // Ambil tanggal yang benar-benar masih punya sisa >= parsedQty; jika tidak ada, ambil semua remainingDates dengan qty aman
    let targetDates = remInfo.remainingDates.filter(d => remInfo.remainingMap[d] >= parsedQty);
    let safeQty = parsedQty;
    if (targetDates.length === 0) {
      targetDates = remInfo.remainingDates;
      safeQty = Math.max(1, remInfo.minRemainingQtyOnPendingDates || 1);
    }

    // Cek anti-bentrok khusus pada targetDates di targetTitik
    const conflictInfo = findConflictAtTitik(promoObj, targetTitik.id, targetDates);
    if (conflictInfo) {
      showToast(
        `Bentrok di ${targetTitik.nama} pada ${formatShortDate(conflictInfo.date)} dengan ${conflictInfo.conflict.displayName}!`,
        'error'
      );
      return;
    }

    setIsAssigningTitik(true);
    try {
      const updatedAllocs = [...currentAllocs, { titikId: targetTitik.id, qty: safeQty, dates: targetDates }];
      const payload = buildTitikAllocationPayload(updatedAllocs, promoDates);

      await updateDoc(doc(db, 'promoList', promoObj.id), {
        ...payload,
        updatedAt: new Date().toISOString()
      });

      // Hitung sisa setelah penempatan baru
      const updatedPromoSim = { ...promoObj, ...payload };
      const afterRem = getRemainingDateQtyMap(updatedPromoSim, promoDates, validTitikIds);
      const qtyText = safeQty > 1 ? ` (${safeQty} titik)` : '';
      const dateNote = targetDates.length !== promoDates.length ? ` [${formatDatesSummary(targetDates)}]` : '';

      if (placingPromoId === promoObj.id && !afterRem.hasRemaining) {
        setPlacingPromoId(null);
        setSelectedTitik(targetTitik);
        showToast(`${displayLabel}${qtyText}${dateNote} selesai ditempatkan di ${targetTitik.nama}!`);
      } else if (placingPromoId === promoObj.id) {
        setPlacingQty(Math.min(placingQty, afterRem.maxRemainingQty));
        showToast(
          `${displayLabel}${qtyText}${dateNote} dipasang di ${targetTitik.nama}! Sisa: ${formatPerDateQtySummary(afterRem.remainingMap)} — klik pin berikutnya.`
        );
      } else {
        showToast(`${displayLabel}${qtyText}${dateNote} berhasil ditempatkan di ${targetTitik.nama}!`);
      }
      setSelectedAssignPromoId('');
      setSelectedAssignQty(1);
    } catch (err) {
      console.error('Gagal menempatkan promo ke titik:', err);
      showToast('Gagal menempatkan promo: ' + err.message, 'error');
    } finally {
      setIsAssigningTitik(false);
    }
  };

  // Lepaskan promo dari titik ini TANPA menghapus data promo dari database (kembali ke antrean Belum Ditempatkan)
  const handleUnassignPromoFromTitik = async (promoObj, titikIdToRemove) => {
    if (!promoObj || !titikIdToRemove) return;
    const displayLabel = formatPromoDisplayName(promoObj.namaPerusahaan, promoObj.namaProduk);
    if (!window.confirm(`Lepaskan "${displayLabel}" dari titik ini? (Data promo & bukti transfer tetap aman dan kembali ke daftar Belum Ditempatkan)`)) {
      return;
    }

    setIsAssigningTitik(true);
    try {
      const todayYMD = getTodayStr();
      const promoDates = extractPromoDates(promoObj).filter(d => d >= todayYMD);
      const currentAllocs = getPromoTitikAllocations(promoObj);
      const remainingAllocs = currentAllocs.filter(a => a.titikId !== titikIdToRemove);
      const payload = buildTitikAllocationPayload(remainingAllocs, promoDates);

      await updateDoc(doc(db, 'promoList', promoObj.id), {
        ...payload,
        updatedAt: new Date().toISOString()
      });
      showToast(`${displayLabel} dilepas dari titik dan kembali ke daftar Belum Ditempatkan.`);
    } catch (err) {
      console.error('Gagal melepas titik promo:', err);
      showToast('Gagal melepas titik: ' + err.message, 'error');
    } finally {
      setIsAssigningTitik(false);
    }
  };

  // Buka Modal Pemecahan Titik Promo (Mendukung split jumlah titik DAN variasi jumlah titik per tanggal)
  const handleOpenSplitModal = (promoObj) => {
    if (!promoObj) return;
    const validTitikIds = new Set(titikList.map(t => t.id));
    const todayYMD = getTodayStr();
    const upcomingDates = extractPromoDates(promoObj).filter(d => d >= todayYMD);
    const requestedMap = getPromoDateQtyMap(promoObj, upcomingDates);
    const isVariablePerDate = hasVariableTitikPerDate(requestedMap);
    const requestedQty = getPromoMaxRequestedTitikQty(promoObj, upcomingDates);
    const existingAllocs = getPromoTitikAllocations(promoObj, validTitikIds);

    let initialRows = [];
    if (existingAllocs.length > 0) {
      initialRows = existingAllocs.map((a, idx) => ({
        rowId: `row-${Date.now()}-${idx}`,
        titikId: a.titikId,
        qty: a.qty,
        dates: getAllocationEffectiveDates(a, upcomingDates)
      }));
      const remInfo = getRemainingDateQtyMap(promoObj, upcomingDates, validTitikIds);
      if (remInfo.hasRemaining) {
        initialRows.push({
          rowId: `row-${Date.now()}-rem`,
          titikId: '',
          qty: Math.max(1, remInfo.minRemainingQtyOnPendingDates || 1),
          dates: [...remInfo.remainingDates]
        });
      }
    } else if (isVariablePerDate) {
      // Auto-pecah cerdas untuk pengajuan beda titik per tanggal!
      // Misal: tgl 1,2,5 = 1 titik & tgl 3,4 = 2 titik ->
      // Baris 1: 1 titik di seluruh tanggal [1,2,3,4,5]
      // Baris 2: 1 titik khusus di tanggal tambahan [3,4]
      const simRem = { ...requestedMap };
      let layerIdx = 0;
      while (layerIdx < 6) {
        const activeDates = upcomingDates.filter(d => (simRem[d] || 0) > 0);
        if (activeDates.length === 0) break;
        const minQ = activeDates.reduce((m, d) => Math.min(m, simRem[d]), Infinity);
        initialRows.push({
          rowId: `row-${Date.now()}-${layerIdx}`,
          titikId: '',
          qty: minQ,
          dates: activeDates
        });
        activeDates.forEach(d => {
          simRem[d] -= minQ;
        });
        layerIdx++;
      }
    } else if (requestedQty > 1) {
      const firstQty = Math.max(1, requestedQty - 1);
      initialRows = [
        { rowId: `row-${Date.now()}-1`, titikId: '', qty: firstQty, dates: [...upcomingDates] },
        { rowId: `row-${Date.now()}-2`, titikId: '', qty: requestedQty - firstQty, dates: [...upcomingDates] }
      ];
    } else {
      initialRows = [{ rowId: `row-${Date.now()}-1`, titikId: '', qty: 1, dates: [...upcomingDates] }];
    }

    setSplitModalPromo({
      id: promoObj.id,
      brand: promoObj.namaPerusahaan || 'Tanpa Brand',
      produk: promoObj.namaProduk || promoObj.namaPerusahaan || 'Produk Promo',
      displayName: formatPromoDisplayName(promoObj.namaPerusahaan, promoObj.namaProduk),
      dates: upcomingDates,
      dateSummary: formatDatesSummary(upcomingDates),
      perDateScheduleSummary: formatPerDateQtySummary(requestedMap),
      requestedMap,
      isVariablePerDate,
      requestedQty,
      rawPromo: promoObj
    });
    setSplitRows(initialRows);
  };

  // Simpan hasil Pemecahan Titik ke Firestore (validasi kuota per tanggal & anti-bentrok per tanggal)
  const handleSaveSplitAllocations = async () => {
    if (!splitModalPromo) return;
    const activeRows = splitRows.filter(
      r => r.titikId && parseInt(r.qty, 10) > 0 && Array.isArray(r.dates) && r.dates.length > 0
    );

    // Validasi kuota per tanggal (agar tidak ada tanggal yang melebihi kuota pengajuan)
    const allocatedPerDate = {};
    splitModalPromo.dates.forEach(d => {
      allocatedPerDate[d] = 0;
    });
    activeRows.forEach(r => {
      const q = parseInt(r.qty, 10) || 0;
      r.dates.forEach(d => {
        if (allocatedPerDate[d] !== undefined) allocatedPerDate[d] += q;
      });
    });

    for (const dStr of splitModalPromo.dates) {
      const req = splitModalPromo.requestedMap[dStr] || 1;
      if ((allocatedPerDate[dStr] || 0) > req) {
        showToast(
          `Tanggal ${formatShortDate(dStr)} kelebihan kuota (${allocatedPerDate[dStr]}/${req} titik)! Kurangi jumlah atau lepas centang tanggal tersebut.`,
          'error'
        );
        return;
      }
    }

    // Validasi anti-bentrok khusus pada tanggal yang dipilih untuk tiap titik tujuan
    for (const row of activeRows) {
      const conflictInfo = findConflictAtTitik(splitModalPromo.rawPromo, row.titikId, row.dates);
      if (conflictInfo) {
        const standName = titikList.find(t => t.id === row.titikId)?.nama || row.titikId;
        showToast(
          `Bentrok di ${standName} pada ${formatShortDate(conflictInfo.date)} dengan ${conflictInfo.conflict.displayName}!`,
          'error'
        );
        return;
      }
    }

    setIsSavingSplit(true);
    try {
      const payload = buildTitikAllocationPayload(
        activeRows.map(r => ({
          titikId: r.titikId,
          qty: parseInt(r.qty, 10) || 1,
          dates: r.dates
        })),
        splitModalPromo.dates
      );

      await updateDoc(doc(db, 'promoList', splitModalPromo.id), {
        ...payload,
        updatedAt: new Date().toISOString()
      });

      const summaryText = payload.titikAllocations
        .map(a => {
          const stand = titikList.find(t => t.id === a.titikId);
          const dateNote = a.dates && a.dates.length > 0 ? ` [${formatDatesSummary(a.dates)}]` : '';
          return `${stand?.nama || a.titikId} (${a.qty} titik${dateNote})`;
        })
        .join(', ');

      showToast(
        payload.titikAllocations.length > 0
          ? `Pemecahan ${splitModalPromo.displayName} tersimpan: ${summaryText}!`
          : `Penempatan titik ${splitModalPromo.displayName} dikosongkan (kembali ke antrean).`
      );
      setSplitModalPromo(null);
      setSplitRows([]);
    } catch (err) {
      console.error('Gagal menyimpan pemecahan titik:', err);
      showToast('Gagal menyimpan pemecahan titik: ' + err.message, 'error');
    } finally {
      setIsSavingSplit(false);
    }
  };

  // 6. Render Marker Leaflet untuk 81 Titik Stand Promo + Label Produk & Tanggal Langsung di Peta
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const currentPointIds = new Set(titikList.map(t => t.id));
    Object.keys(markersRef.current).forEach(id => {
      if (!currentPointIds.has(id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
      }
    });

    titikList.forEach(titik => {
      const activePromoOnDate = bookedTitikOnSelectedDateMap[titik.id];
      const upcomingEntries = assignedUpcomingByTitik[titik.id] || [];
      const isBookedOnDate = !!activePromoOnDate;
      const hasUpcomingPlacement = upcomingEntries.length > 0;
      const isSelected = selectedTitik?.id === titik.id;
      const nomor = titik.nomor || parseInt(titik.id.replace(/\D/g, ''), 10) || 0;

      const isZoneMatched = filterZona === 'SEMUA' 
        ? true 
        : filterZona === 'BELUM_DIATUR' 
          ? (!titik.zona || !titik.zona.trim()) 
          : (titik.zona && titik.zona.trim().toLowerCase() === filterZona.toLowerCase());

      const opacityClass = isZoneMatched ? 'opacity-100' : 'opacity-20 pointer-events-none';

      const ringDragStyle = isDragMode 
        ? 'ring-4 ring-amber-400 scale-110 shadow-amber-500/50 cursor-grab active:cursor-grabbing' 
        : placingPromo
          ? 'ring-2 ring-cyan-400 hover:scale-125 cursor-crosshair'
          : isSelected
            ? 'ring-4 ring-sky-400 scale-125 cursor-pointer'
            : 'cursor-pointer hover:scale-125';

      const pinBgClass = isBookedOnDate
        ? 'bg-rose-600 text-white shadow-rose-600/40 ring-2 ring-rose-300'
        : hasUpcomingPlacement
          ? 'bg-cyan-600 text-white shadow-cyan-700/40 ring-2 ring-cyan-300'
          : 'bg-[#0288D1] text-white shadow-sky-700/40 hover:bg-emerald-600';

      // Label Produk & Tanggal langsung muncul di peta (seperti area biru di koridor)
      let labelHtml = '';
      if (showStandLabels && hasUpcomingPlacement && isZoneMatched) {
        const direction = titik.labelDirection || getDefaultLabelDirection(nomor);
        const isVertical = direction === 'up' || direction === 'down';

        const rowsHtml = upcomingEntries
          .map((entry) => {
            const labelTitle = escapeHtml(entry.displayName || entry.produk);
            const qtyBadge = entry.isSplit ? ` [${entry.qty} Titik]` : '';
            const dateText = escapeHtml(entry.dateSummary);
            const bgColor = entry.isActiveOnSelectedDate
              ? 'rgba(225, 29, 72, 0.94)'
              : 'rgba(8, 145, 178, 0.94)';
            const borderColor = entry.isActiveOnSelectedDate
              ? 'rgba(255, 228, 230, 0.95)'
              : 'rgba(207, 250, 254, 0.95)';

            if (isVertical) {
              return `
                <div style="background:${bgColor};color:#ffffff;border:1.5px solid ${borderColor};border-radius:6px;padding:4px 3px;box-shadow:0 2px 6px rgba(15,23,42,0.28);writing-mode:vertical-rl;${direction === 'up' ? 'transform:rotate(180deg);' : ''}white-space:nowrap;line-height:1.15;font-size:9px;letter-spacing:0.01em;">
                  <span style="font-weight:900;">${labelTitle}${qtyBadge}</span>
                  <span style="opacity:0.92;font-weight:600;"> &bull; ${dateText}</span>
                </div>
              `;
            }

            return `
              <div style="background:${bgColor};color:#ffffff;border:1.5px solid ${borderColor};border-radius:6px;padding:2px 6px;box-shadow:0 2px 6px rgba(15,23,42,0.28);white-space:nowrap;line-height:1.2;font-size:9.5px;letter-spacing:0.01em;">
                <span style="font-weight:900;">${labelTitle}${qtyBadge}</span>
                <span style="opacity:0.92;font-weight:600;"> &bull; ${dateText}</span>
              </div>
            `;
          })
          .join('');

        let posStyle = '';
        if (direction === 'up') {
          posStyle = 'position:absolute;bottom:27px;left:50%;transform:translateX(-50%);display:flex;flex-direction:row;align-items:flex-end;gap:2px;';
        } else if (direction === 'down') {
          posStyle = 'position:absolute;top:27px;left:50%;transform:translateX(-50%);display:flex;flex-direction:row;align-items:flex-start;gap:2px;';
        } else if (direction === 'left') {
          posStyle = 'position:absolute;right:27px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:flex-end;gap:2px;';
        } else {
          posStyle = 'position:absolute;left:27px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;align-items:flex-start;gap:2px;';
        }

        labelHtml = `<div style="${posStyle}z-index:20;pointer-events:auto;">${rowsHtml}</div>`;
      }

      const iconHtml = `
        <div class="relative flex items-center justify-center ${opacityClass}" style="width:24px;height:24px;">
          ${labelHtml}
          <div class="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shadow-md border-2 border-white transition-transform duration-150 ${ringDragStyle} ${pinBgClass}">
            ${nomor}
          </div>
        </div>
      `;

      const customIcon = L.divIcon({
        className: 'custom-promo-pin',
        html: iconHtml,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      let marker = markersRef.current[titik.id];

      if (!marker) {
        marker = L.marker([titik.lat, titik.lng], {
          icon: customIcon,
          draggable: isDragMode,
          title: titik.nama,
          zIndexOffset: isSelected ? 600 : isBookedOnDate ? 300 : hasUpcomingPlacement ? 200 : 100
        }).addTo(map);

        marker.on('dragend', (e) => {
          const newPos = e.target.getLatLng();
          const updatedLat = Number(newPos.lat.toFixed(7));
          const updatedLng = Number(newPos.lng.toFixed(7));
          
          setSelectedTitik(prev => prev && prev.id === titik.id ? { ...prev, lat: updatedLat, lng: updatedLng, mapVersion: PROMO_MAP_VERSION } : prev);
          setEditTitikForm(prev => ({ ...prev, lat: updatedLat, lng: updatedLng }));
          setTitikList(prev => prev.map(t => t.id === titik.id ? { ...t, lat: updatedLat, lng: updatedLng, mapVersion: PROMO_MAP_VERSION } : t));
          saveTitikToFirestore(titik.id, { lat: updatedLat, lng: updatedLng, mapVersion: PROMO_MAP_VERSION });
        });

        markersRef.current[titik.id] = marker;
      } else {
        marker.setLatLng([titik.lat, titik.lng]);
        marker.setIcon(customIcon);
        marker.setZIndexOffset(isSelected ? 600 : isBookedOnDate ? 300 : hasUpcomingPlacement ? 200 : 100);
        if (marker.dragging) {
          if (isDragMode) {
            marker.dragging.enable();
          } else {
            marker.dragging.disable();
          }
        }
      }

      // Selalu perbarui click handler dengan data titik terbaru & cek Mode Penempatan
      marker.off('click');
      marker.on('click', () => {
        if (placingPromo) {
          handleAssignPromoToTitik(placingPromo.rawPromo, titik, placingQty);
          return;
        }
        setSelectedTitik(titik);
        setSelectedAssignPromoId('');
        setSelectedAssignQty(1);
        setIsBookingFormOpen(false);
        setEditingBookingId(null);
        setEditTitikForm({
          nama: titik.nama || `Stand ${String(titik.nomor).padStart(2, '0')}`,
          zona: titik.zona || '',
          keterangan: titik.keterangan || '',
          labelDirection: titik.labelDirection || '',
          lat: titik.lat,
          lng: titik.lng
        });
      });

      const totalPhotoCount = Math.max(
        0,
        (titik.photos?.length || 0) - (titik.removedDefaultPhotoCount || 0) + (titik.customPhotoCount || 0)
      );
      const photoHint = totalPhotoCount > 0
        ? `<br/><span style="color:#0369a1;font-size:10px;font-weight:700;">📷 ${totalPhotoCount} Foto Lokasi</span>`
        : '';

      const upcomingListHtml = upcomingEntries
        .map(
          (entry) =>
            `<div style="margin-top:3px;padding-top:3px;border-top:1px solid #e2e8f0;">
              <span style="color:${entry.isActiveOnSelectedDate ? '#e11d48' : '#0891b2'};font-weight:800;">📦 ${escapeHtml(entry.produk)}${entry.isSplit ? ` (${entry.qty} Titik)` : ''}</span>
              ${entry.brand && entry.brand !== entry.produk ? `<span style="color:#475569;font-weight:700;"> (${escapeHtml(entry.brand)})</span>` : ''}<br/>
              <span style="color:#0284c7;font-weight:600;">📅 ${escapeHtml(entry.dateSummary)}</span>
              ${entry.isSplit ? `<br/><span style="color:#7c3aed;font-size:10px;font-weight:700;">🧩 Pecahan (${entry.qty}/${entry.totalRequestedQty} titik): ${escapeHtml(entry.splitSummary)}</span>` : ''}
            </div>`
        )
        .join('');

      const tooltipContent = placingPromo
        ? `<div style="font-size: 11px; line-height: 1.4; padding: 4px; min-width: 150px;">
             <b style="font-size: 12px; color: #0e7490;">${escapeHtml(titik.nama)} (${titik.kode})</b><br/>
             <span style="color: #0891b2; font-weight: 800;">📍 Klik untuk pasang ${placingQty} titik: ${escapeHtml(placingPromo.displayName)}</span><br/>
             <span style="color: #0369a1; font-size: 10px; font-weight: 700;">📅 Sisa tgl: ${escapeHtml(placingPromo.remainingDateSummary)}</span>
             ${upcomingListHtml}
           </div>`
        : hasUpcomingPlacement
          ? `<div style="font-size: 11px; line-height: 1.4; padding: 4px; min-width: 160px;">
               <b style="font-size: 12px; color: #064e3b;">${escapeHtml(titik.nama)} (${titik.kode})</b>
               ${upcomingListHtml}${photoHint}
             </div>`
          : `<div style="font-size: 11px; line-height: 1.4; padding: 4px;">
               <b style="font-size: 12px; color: #064e3b;">${escapeHtml(titik.nama)} (${titik.kode})</b><br/>
               <span style="color: #0288D1; font-weight: 800;">🔵 Kosong (Belum Ditempati)</span>${photoHint}
             </div>`;

      marker.bindTooltip(tooltipContent, { offset: [0, -10], direction: 'top' });
    });

  }, [titikList, bookedTitikOnSelectedDateMap, assignedUpcomingByTitik, isDragMode, filterZona, selectedDate, selectedTitik, showStandLabels, placingPromo, placingQty]);

  // 6b. Ambil Foto Kustom Lokasi On-Demand saat titik dipilih
  useEffect(() => {
    let cancelled = false;
    const loadStandPhotos = async () => {
      if (!selectedTitik?.id) {
        setCustomPhotos([]);
        setRemovedDefaultPhotos([]);
        setAiTentPhoto(null);
        return;
      }
      setIsLoadingPhotos(true);
      try {
        const snap = await getDoc(doc(db, 'titikPromoPhotos', selectedTitik.id));
        if (!cancelled) {
          if (snap.exists()) {
            const data = snap.data();
            setCustomPhotos(Array.isArray(data.customPhotos) ? data.customPhotos : []);
            setRemovedDefaultPhotos(Array.isArray(data.removedDefaultPhotos) ? data.removedDefaultPhotos : []);
            setAiTentPhoto(data.aiTentPhoto || null);
          } else {
            setCustomPhotos([]);
            setRemovedDefaultPhotos([]);
            setAiTentPhoto(null);
          }
        }
      } catch (err) {
        console.warn('Gagal memuat foto lokasi stand:', err);
        if (!cancelled) {
          setCustomPhotos([]);
          setRemovedDefaultPhotos([]);
          setAiTentPhoto(null);
        }
      } finally {
        if (!cancelled) setIsLoadingPhotos(false);
      }
    };
    loadStandPhotos();
    return () => {
      cancelled = true;
    };
  }, [selectedTitik?.id]);

  // Daftar foto gabungan (Foto bawaan My Maps yang belum dihapus + Foto upload admin)
  const displayedStandPhotos = useMemo(() => {
    if (!selectedTitik) return [];
    const defaults = (selectedTitik.photos || [])
      .filter((url) => !removedDefaultPhotos.includes(url))
      .map((url, idx) => ({
        id: url,
        src: url,
        label: `${selectedTitik.nama} - Foto ${idx + 1}`,
        isDefault: true
      }));
    const customs = (customPhotos || [])
      .map((item, idx) => {
        const isStr = typeof item === 'string';
        const src = isStr ? item : (item?.dataUrl || item?.src || item?.url || '');
        const id = isStr ? `legacy-${idx}-${src.slice(0, 24)}` : (item?.id || `custom-${idx}`);
        return {
          id,
          src,
          rawIndex: idx,
          label: `${selectedTitik.nama} - Foto Upload ${idx + 1}`,
          isDefault: false
        };
      })
      .filter((p) => Boolean(p.src));
    return [...defaults, ...customs];
  }, [selectedTitik, customPhotos, removedDefaultPhotos]);

  // Helper kompresi gambar ringan (maks 900px, JPEG q=0.72) agar aman di Firestore
  const compressStandPhoto = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let { width, height } = img;
          const MAX_DIM = 900;
          if (width > MAX_DIM || height > MAX_DIM) {
            if (width >= height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          if (dataUrl.length > 180000) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.56);
          }
          resolve(dataUrl);
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  // Upload 1 atau beberapa foto lokasi ke titik stand terpilih
  const handleUploadStandPhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!selectedTitik || files.length === 0) return;

    const MAX_CUSTOM = 5;
    if (customPhotos.length >= MAX_CUSTOM) {
      showToast(`Maksimal ${MAX_CUSTOM} foto tambahan per titik. Hapus foto lama jika ingin mengganti.`, 'error');
      e.target.value = '';
      return;
    }

    const allowedSlots = MAX_CUSTOM - customPhotos.length;
    const filesToProcess = files.slice(0, allowedSlots);

    setIsUploadingPhoto(true);
    try {
      const newItems = [];
      for (const file of filesToProcess) {
        if (!file.type.startsWith('image/')) continue;
        if (file.size > 15 * 1024 * 1024) {
          showToast(`File ${file.name} terlalu besar (maks 15MB).`, 'error');
          continue;
        }
        const dataUrl = await compressStandPhoto(file);
        newItems.push({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          uploadedAt: new Date().toISOString()
        });
      }

      if (newItems.length === 0) {
        showToast('Tidak ada file gambar valid yang diupload.', 'error');
        return;
      }

      const updatedCustom = [...customPhotos, ...newItems];
      await setDoc(
        doc(db, 'titikPromoPhotos', selectedTitik.id),
        {
          customPhotos: updatedCustom,
          removedDefaultPhotos,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );

      // Update penghitung ringan di masterTitikPromo agar tooltip peta akurat
      await setDoc(
        doc(db, 'masterTitikPromo', selectedTitik.id),
        {
          customPhotoCount: updatedCustom.length,
          removedDefaultPhotoCount: removedDefaultPhotos.length
        },
        { merge: true }
      );

      setCustomPhotos(updatedCustom);
      setTitikList(prev =>
        prev.map(t =>
          t.id === selectedTitik.id ? { ...t, customPhotoCount: updatedCustom.length } : t
        )
      );
      showToast(`${newItems.length} foto lokasi berhasil ditambahkan ke ${selectedTitik.nama}!`);
    } catch (err) {
      console.error('Gagal mengupload foto lokasi:', err);
      showToast('Gagal menyimpan foto lokasi: ' + err.message, 'error');
    } finally {
      setIsUploadingPhoto(false);
      if (e.target) e.target.value = '';
    }
  };

  // Hapus foto lokasi (baik foto upload maupun foto bawaan)
  const handleDeleteStandPhoto = async (photoItem) => {
    if (!selectedTitik) return;
    if (!window.confirm('Hapus foto lokasi ini dari titik stand?')) return;

    setIsUploadingPhoto(true);
    try {
      let updatedCustom = customPhotos;
      let updatedRemoved = removedDefaultPhotos;

      if (photoItem.isDefault) {
        updatedRemoved = removedDefaultPhotos.includes(photoItem.id)
          ? removedDefaultPhotos
          : [...removedDefaultPhotos, photoItem.id];
      } else {
        updatedCustom = customPhotos.filter((p, idx) => {
          if (typeof p === 'string') {
            return p !== photoItem.src && idx !== photoItem.rawIndex;
          }
          return p?.id !== photoItem.id;
        });
      }

      await setDoc(
        doc(db, 'titikPromoPhotos', selectedTitik.id),
        {
          customPhotos: updatedCustom,
          removedDefaultPhotos: updatedRemoved,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'masterTitikPromo', selectedTitik.id),
        {
          customPhotoCount: updatedCustom.length,
          removedDefaultPhotoCount: updatedRemoved.length
        },
        { merge: true }
      );

      setCustomPhotos(updatedCustom);
      setRemovedDefaultPhotos(updatedRemoved);
      setTitikList(prev =>
        prev.map(t =>
          t.id === selectedTitik.id
            ? {
                ...t,
                customPhotoCount: updatedCustom.length,
                removedDefaultPhotoCount: updatedRemoved.length
              }
            : t
        )
      );
      showToast('Foto lokasi berhasil dihapus.');
    } catch (err) {
      console.error('Gagal menghapus foto lokasi:', err);
      showToast('Gagal menghapus foto lokasi.', 'error');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Upload Foto Simulasi Tenda AI khusus untuk tampilan AR Stand ini
  const handleUploadAiTentPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!selectedTitik || !file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Hanya file gambar (JPG/PNG/WEBP) yang diperbolehkan.', 'error');
      return;
    }
    setIsUploadingPhoto(true);
    try {
      const dataUrl = await compressStandPhoto(file);
      await setDoc(
        doc(db, 'titikPromoPhotos', selectedTitik.id),
        {
          aiTentPhoto: dataUrl,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      setAiTentPhoto(dataUrl);
      showToast(`Foto Simulasi Tenda AI untuk ${selectedTitik.nama} berhasil disimpan!`);
    } catch (err) {
      console.error('Gagal menyimpan foto simulasi tenda AI:', err);
      showToast('Gagal menyimpan foto simulasi tenda AI.', 'error');
    } finally {
      setIsUploadingPhoto(false);
      if (e.target) e.target.value = '';
    }
  };

  // Salin Link AR publik untuk dikirim ke penyewa via WhatsApp
  const handleCopyArLink = (titikObj) => {
    if (!titikObj) return;
    const arUrl = `${window.location.origin}/ar-promo?stand=${encodeURIComponent(titikObj.id)}&date=${encodeURIComponent(selectedDate)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(arUrl);
      showToast(`Link AR ${titikObj.nama} disalin! Siap kirim ke WA penyewa.`);
    } else {
      window.prompt('Salin Link AR berikut untuk dikirim ke penyewa:', arUrl);
    }
  };

  // Simpan perubahan koordinat/data master titik
  const saveTitikToFirestore = async (titikId, partialData) => {
    try {
      const docRef = doc(db, 'masterTitikPromo', titikId);
      await setDoc(docRef, { ...partialData, mapVersion: PROMO_MAP_VERSION }, { merge: true });
      showToast('Posisi titik tersimpan!');
    } catch (err) {
      console.error("Gagal menyimpan titik:", err);
      showToast('Perubahan tersimpan lokal!', 'info');
    }
  };

  // Reset seluruh koordinat 81 stand ke koordinat resmi Google My Maps
  const handleResetToMyMaps = async () => {
    if (!window.confirm('Kembalikan posisi seluruh 81 titik stand ke koordinat resmi Google My Maps? (Data booking & zona tidak akan terhapus)')) {
      return;
    }
    setIsResettingMyMaps(true);
    try {
      const batch = writeBatch(db);
      defaultTitikPromoList.forEach((def) => {
        const docRef = doc(db, 'masterTitikPromo', def.id);
        batch.set(
          docRef,
          {
            lat: def.lat,
            lng: def.lng,
            nama: def.nama,
            mapVersion: PROMO_MAP_VERSION
          },
          { merge: true }
        );
      });
      await batch.commit();
      setTitikList(prev =>
        defaultTitikPromoList.map(def => {
          const existing = prev.find(p => p.id === def.id);
          return {
            ...def,
            zona: existing?.zona || def.zona,
            keterangan: existing?.keterangan || def.keterangan
          };
        })
      );
      showToast('Seluruh 81 titik stand berhasil dikembalikan ke koordinat Google My Maps!');
    } catch (err) {
      console.error('Gagal reset ke Google My Maps:', err);
      showToast('Gagal sinkronisasi ke Firestore, tampilan lokal tetap memakai Google My Maps.', 'error');
    } finally {
      setIsResettingMyMaps(false);
    }
  };

  const handleSaveEditTitikForm = async (e) => {
    e.preventDefault();
    if (!selectedTitik) return;

    setIsSavingTitik(true);
    try {
      const payload = {
        nama: editTitikForm.nama,
        zona: editTitikForm.zona.trim(),
        keterangan: editTitikForm.keterangan.trim(),
        labelDirection: editTitikForm.labelDirection || '',
        lat: Number(editTitikForm.lat),
        lng: Number(editTitikForm.lng),
        mapVersion: PROMO_MAP_VERSION
      };

      await saveTitikToFirestore(selectedTitik.id, payload);
      setTitikList(prev => prev.map(t => t.id === selectedTitik.id ? { ...t, ...payload } : t));
      setSelectedTitik(prev => ({ ...prev, ...payload }));
      showToast('Data titik berhasil diperbarui!');
    } finally {
      setIsSavingTitik(false);
    }
  };

  // Buka Form Booking Baru
  const handleOpenNewBooking = (targetDate = null) => {
    const defaultStart = targetDate || selectedDate || getTodayStr();
    setEditingBookingId(null);
    setBookingFormData({
      namaPerusahaan: '',
      namaProduk: '',
      dateMode: 'range',
      startDate: defaultStart,
      endDate: defaultStart,
      hasBanner: false,
      jumlahBanner: '1',
      catatan: ''
    });
    setIsBookingFormOpen(true);
  };

  // Buka Form Edit Booking
  const handleOpenEditBooking = (scheduleItem) => {
    const dates = scheduleItem.dates;
    const start = dates[0] || getTodayStr();
    const end = dates[dates.length - 1] || start;

    setEditingBookingId(scheduleItem.id);
    setBookingFormData({
      namaPerusahaan: scheduleItem.namaPerusahaan || '',
      namaProduk: scheduleItem.namaProduk || '',
      dateMode: dates.length > 1 ? 'range' : 'single',
      startDate: start,
      endDate: end,
      hasBanner: Boolean(scheduleItem.hasBanner),
      jumlahBanner: String(scheduleItem.jumlahBanner || 1),
      catatan: scheduleItem.rawPromo?.catatan || ''
    });
    setIsBookingFormOpen(true);
  };

  // Simpan Booking Baru / Edit
  const handleSaveBooking = async (e) => {
    e.preventDefault();
    if (!selectedTitik) return;

    if (!bookingFormData.namaPerusahaan.trim()) {
      showToast('Nama Brand / Perusahaan wajib diisi!', 'error');
      return;
    }
    if (!bookingFormData.namaProduk.trim()) {
      showToast('Nama Produk wajib diisi!', 'error');
      return;
    }
    if (activeFormDates.length === 0) {
      showToast('Pilih minimal 1 tanggal booking!', 'error');
      return;
    }

    if (conflictCheck.hasConflict) {
      showToast(
        `Bentrok! Titik sudah terisi pada tanggal ${conflictCheck.conflictingDate} oleh ${conflictCheck.conflictingBrand}.`,
        'error'
      );
      return;
    }

    setIsSavingBooking(true);
    try {
      const bannerCountStr = bookingFormData.hasBanner ? String(bookingFormData.jumlahBanner || 1) : '0';
      const formattedDatesText = formatDatesSummary(activeFormDates);

      const payload = {
        namaPerusahaan: bookingFormData.namaPerusahaan.trim(),
        namaProduk: bookingFormData.namaProduk.trim(),
        titikIds: [selectedTitik.id],
        titikId: selectedTitik.id,
        selectedDates: activeFormDates.map(d => ({
          date: d,
          titik: '1',
          banner: bannerCountStr
        })),
        dates: activeFormDates,
        tanggalPromo: formattedDatesText,
        jumlahTitik: '1',
        jumlahBanner: bannerCountStr,
        hasBanner: Boolean(bookingFormData.hasBanner),
        status: 'Terverifikasi',
        isPreBooking: true,
        catatan: bookingFormData.catatan.trim() || '',
        updatedAt: new Date().toISOString()
      };

      if (editingBookingId) {
        await updateDoc(doc(db, 'promoList', editingBookingId), payload);
        showToast(`Booking Titik ${selectedTitik.nomor} berhasil diperbarui!`);
      } else {
        payload.createdAt = new Date().toISOString();
        await addDoc(collection(db, 'promoList'), payload);
        showToast(`Berhasil booking Titik ${selectedTitik.nomor} untuk ${payload.namaPerusahaan}!`);
      }

      setIsBookingFormOpen(false);
      setEditingBookingId(null);
    } catch (err) {
      console.error("Gagal menyimpan booking promo:", err);
      showToast('Gagal menyimpan booking: ' + (err.message || 'Error server'), 'error');
    } finally {
      setIsSavingBooking(false);
    }
  };

  // Lepas Penempatan di Titik Ini (AMAN: TIDAK PERNAH menghapus data/bukti transfer promo dari database promoList)
  const handleDeleteBooking = async (scheduleItem) => {
    if (!scheduleItem || !selectedTitik) return;
    await handleUnassignPromoFromTitik(scheduleItem.rawPromo || scheduleItem, selectedTitik.id);
  };

  // Kunci Titik Permanen untuk Promo yang Sedang Menempati Titik Ini
  const handleLockTitikForPromo = async (promo) => {
    if (!promo || !selectedTitik) return;
    try {
      const currentIds = Array.isArray(promo.titikIds) ? promo.titikIds : [];
      const updatedIds = currentIds.includes(selectedTitik.id) ? currentIds : [...currentIds, selectedTitik.id];

      await updateDoc(doc(db, 'promoList', promo.id), {
        titikIds: updatedIds,
        titikId: selectedTitik.id,
        updatedAt: new Date().toISOString()
      });
      showToast(`Titik ${selectedTitik.nomor} berhasil dikunci permanen untuk ${promo.namaPerusahaan}!`);
    } catch (err) {
      console.error("Gagal mengunci titik:", err);
      showToast('Gagal mengunci titik.', 'error');
    }
  };

  // Buka Modal Pindah Titik
  const handleOpenRelocateModal = (promo) => {
    setRelocateModalData({ promo, currentTitikId: selectedTitik.id });
    setTargetNewTitikId('');
  };

  // Simpan Perpindahan Titik (pertahankan qty pecahan pada titik yang dipindah)
  const handleSaveRelocation = async () => {
    if (!relocateModalData || !targetNewTitikId) return;
    setIsSavingRelocation(true);
    try {
      const promo = relocateModalData.promo;
      const currentAllocs = getPromoTitikAllocations(promo);
      const updatedAllocs = currentAllocs.length > 0
        ? currentAllocs.map(a =>
            a.titikId === relocateModalData.currentTitikId
              ? { ...a, titikId: targetNewTitikId }
              : a
          )
        : [{ titikId: targetNewTitikId, qty: 1 }];

      const payload = buildTitikAllocationPayload(updatedAllocs);

      await updateDoc(doc(db, 'promoList', promo.id), {
        ...payload,
        updatedAt: new Date().toISOString()
      });

      showToast(`Berhasil memindahkan ${promo.namaPerusahaan} ke ${targetNewTitikId}!`);
      setRelocateModalData(null);
    } catch (err) {
      console.error("Gagal memindahkan titik:", err);
      showToast('Gagal memindahkan titik: ' + err.message, 'error');
    } finally {
      setIsSavingRelocation(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-md flex flex-col animate-in fade-in duration-200">
      
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[99999] text-white font-bold px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 border ${
          toast.type === 'error' ? 'bg-rose-700 border-rose-500' : 'bg-emerald-800 border-emerald-600'
        }`}>
          {toast.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} className="text-emerald-300" />}
          <span className="text-xs sm:text-sm">{toast.msg}</span>
        </div>
      )}

      {/* Top Header Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center font-black">
            <MapPin size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-emerald-950">Peta {titikList.length} Titik Stand Promo TMR</h2>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                Google My Maps
              </span>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                1 Titik 1 Promo &bull; Anti-Bentrok
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">Titik stand 1&ndash;{titikList.length} mengikuti lokasi peta Google My Maps. Klik pin untuk cek jadwal &amp; foto lokasi.</p>
          </div>
        </div>

        {/* Filter Tanggal, Zona & Stat Badges */}
        <div className="flex flex-wrap items-center gap-2">
          
          {/* Kalender Selector Tanggal */}
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl shadow-inner">
            <CalendarIcon size={15} className="text-emerald-700 shrink-0" />
            <input 
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(normalizeDateToYMD(e.target.value))}
              className="bg-transparent text-xs font-bold text-slate-800 outline-none cursor-pointer"
              title="Pilih tanggal untuk mengecek ketersediaan titik"
            />
          </div>

          {/* Filter Zona Fleksibel */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-xl shadow-inner">
            <span className="text-[10px] font-extrabold uppercase text-slate-400">Zona:</span>
            <select
              value={filterZona}
              onChange={(e) => setFilterZona(e.target.value)}
              className="bg-transparent text-xs font-bold text-emerald-950 outline-none cursor-pointer"
            >
              <option value="SEMUA">Semua Zona ({titikList.length})</option>
              {uniqueZones.map(z => (
                <option key={z} value={z}>Zona: {z}</option>
              ))}
              <option value="BELUM_DIATUR">Belum Diatur</option>
            </select>
          </div>

          {/* Stat Pills */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold px-2 py-1 rounded-xl bg-sky-100 text-sky-800 border border-sky-200 flex items-center gap-1" title="Stand yang kosong pada tanggal dipilih">
              <span className="w-2 h-2 rounded-full bg-[#0288D1]"></span>
              Kosong: <b>{stats.available}</b>
            </span>
            <span className="text-[11px] font-bold px-2 py-1 rounded-xl bg-cyan-100 text-cyan-900 border border-cyan-200 flex items-center gap-1" title="Stand yang sudah punya penempatan jadwal mendatang">
              <span className="w-2 h-2 rounded-full bg-cyan-600"></span>
              Terjadwal: <b>{stats.scheduled}</b>
            </span>
            <span className="text-[11px] font-bold px-2 py-1 rounded-xl bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1" title="Stand yang aktif terisi pada tanggal dipilih">
              <span className="w-2 h-2 rounded-full bg-rose-600"></span>
              Terisi: <b>{stats.booked}</b>
            </span>
          </div>

          {/* Tombol Antrean Promo Belum Ditempatkan */}
          <button
            type="button"
            onClick={() => setShowUnassignedPanel(prev => !prev)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all border shadow-sm ${
              showUnassignedPanel || placingPromo
                ? 'bg-cyan-600 text-white border-cyan-700'
                : stats.unassignedPromos > 0
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'
            }`}
            title="Lihat & tempatkan promo yang belum dipasang di titik stand"
          >
            <ListChecks size={14} />
            <span>Belum Ditempatkan: <b>{stats.unassignedPromos}</b></span>
          </button>

          {/* Toggle Label Produk & Tanggal di Peta */}
          <button
            type="button"
            onClick={() => setShowStandLabels(prev => !prev)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border ${
              showStandLabels
                ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                : 'bg-white hover:bg-slate-50 text-slate-500 border-slate-200'
            }`}
            title="Tampilkan / sembunyikan label nama produk & tanggal langsung di peta"
          >
            <Tag size={13} />
            <span>Label Produk</span>
          </button>

          {/* Switch Basemap Jalan / Satelit */}
          <button
            type="button"
            onClick={() => setMapLayer(prev => prev === 'street' ? 'satellite' : 'street')}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border ${
              mapLayer === 'satellite'
                ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
            title="Ganti tampilan Peta Jalan / Satelit"
          >
            <Layers size={13} />
            {mapLayer === 'satellite' ? 'Satelit' : 'Peta'}
          </button>

          {/* Toggle Tanda-tanda Landmark */}
          <button
            type="button"
            onClick={() => setShowLandmarks(prev => !prev)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border ${
              showLandmarks
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-white hover:bg-slate-50 text-slate-500 border-slate-200'
            }`}
            title="Tampilkan / sembunyikan tanda patokan (Kantor Pengelola, Sepeda Listrik, Toilet, dll)"
          >
            <span>📍 Tanda ({promoMapLandmarks.length})</span>
          </button>

          {/* Mode Geser Pin Toggle */}
          <button 
            type="button"
            onClick={() => setIsDragMode(!isDragMode)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all border ${
              isDragMode 
                ? 'bg-amber-500 text-white border-amber-600 shadow-sm' 
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
            title="Klik untuk mengaktifkan geser pin di peta"
          >
            <Move size={13} />
            {isDragMode ? 'Geser Pin Aktif' : 'Atur Posisi'}
          </button>

          {/* Tombol Cepat Kembali ke Pusat Peta Stand */}
          <button 
            type="button"
            onClick={() => {
              if (mapInstanceRef.current && titikList.length > 0) {
                const bounds = L.latLngBounds(titikList.map(t => [t.lat, t.lng]));
                mapInstanceRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 17, animate: true });
              }
            }}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:text-emerald-700 bg-white hover:bg-slate-50 border border-slate-200 transition-all shadow-sm"
            title="Pusatkan kembali ke seluruh titik stand Ragunan"
          >
            🎯 Pusat Peta
          </button>

          {/* Tombol Uji Coba WebAR Lokasi Stand */}
          <a
            href={`/ar-promo?stand=${encodeURIComponent(selectedTitik?.id || 'TP-001')}&date=${encodeURIComponent(selectedDate)}`}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1.5 rounded-xl text-xs font-black text-white bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-700 hover:to-cyan-700 border border-violet-400 transition-all shadow-sm flex items-center gap-1"
            title="Buka tampilan WebAR Kamera (bisa dicoba dengan Mode Simulasi dari luar Ragunan)"
          >
            <Sparkles size={13} /> Uji AR
          </a>

          {/* Link Buka Google My Maps Asli */}
          <a
            href={MY_MAPS_SOURCE_URL}
            target="_blank"
            rel="noreferrer"
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-all flex items-center gap-1"
            title="Buka peta referensi di Google My Maps"
          >
            <ExternalLink size={12} /> My Maps
          </a>

          {/* Close Map Modal */}
          {onClose && (
            <button 
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all ml-1"
              title="Tutup Peta"
            >
              <X size={20} />
            </button>
          )}
        </div>
      </header>

      {/* Main Map Body & Drawer */}
      <div className="flex-1 relative overflow-hidden flex">
        
        {/* Floating Banner Mode Penempatan Promo ke Peta */}
        {placingPromo && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[510] bg-cyan-700 text-white px-4 py-2.5 rounded-2xl shadow-2xl flex flex-wrap items-center gap-2.5 border-2 border-cyan-300 font-bold text-xs animate-in fade-in slide-in-from-top-2 max-w-[94vw]">
            <MapPin size={16} className="animate-bounce shrink-0 text-cyan-200" />
            <div className="leading-snug">
              <span>Klik pin stand untuk </span>
              <span className="underline decoration-cyan-200 font-black">{placingPromo.displayName}</span>
              <span className="text-cyan-100"> &bull; Sisa: <b>{placingPromo.remainingDateSummary}</b></span>
            </div>

            {/* Pemilih Jumlah Titik yang Dipasang di Pin yang Diklik (untuk promo > 1 titik) */}
            {placingPromo.remainingQty > 1 && (
              <div className="flex items-center gap-1.5 bg-cyan-900/70 border border-cyan-400/60 px-2 py-1 rounded-xl shrink-0">
                <span className="text-[10px] text-cyan-100 uppercase font-extrabold">Pasang:</span>
                <button
                  type="button"
                  onClick={() => setPlacingQty(q => Math.max(1, q - 1))}
                  className="w-5 h-5 rounded-md bg-white/15 hover:bg-white/25 text-white font-black flex items-center justify-center"
                >
                  -
                </button>
                <span className="min-w-[20px] text-center text-xs font-black text-white">{placingQty}</span>
                <button
                  type="button"
                  onClick={() => setPlacingQty(q => Math.min(placingPromo.remainingQty, q + 1))}
                  className="w-5 h-5 rounded-md bg-white/15 hover:bg-white/25 text-white font-black flex items-center justify-center"
                >
                  +
                </button>
                <span className="text-[10px] text-cyan-100 font-bold">titik</span>
              </div>
            )}

            {placingPromo.requestedQty > 1 && (
              <button
                type="button"
                onClick={() => {
                  const raw = placingPromo.rawPromo;
                  setPlacingPromoId(null);
                  handleOpenSplitModal(raw);
                }}
                className="px-2.5 py-1 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-[11px] font-black shadow-sm flex items-center gap-1 shrink-0"
                title="Buka form pemecahan titik sekaligus"
              >
                <Split size={12} /> Pecah di Form
              </button>
            )}

            <button
              type="button"
              onClick={() => setPlacingPromoId(null)}
              className="px-2.5 py-1 bg-white text-cyan-950 hover:bg-cyan-50 rounded-lg text-xs font-black shadow-sm shrink-0"
            >
              Selesai
            </button>
          </div>
        )}

        {/* Floating Banner Mode Geser Pin */}
        {isDragMode && !placingPromo && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[500] bg-amber-500 text-white px-4 py-2 rounded-2xl shadow-xl flex flex-wrap items-center gap-3 border border-amber-400 font-bold text-xs animate-in fade-in slide-in-from-top-2">
            <Move size={15} className="animate-pulse shrink-0" />
            <span>Mode Atur Posisi Aktif: Drag pin ke lokasi baru, tersimpan otomatis.</span>
            <button
              type="button"
              disabled={isResettingMyMaps}
              onClick={handleResetToMyMaps}
              className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-sm"
              title="Reset seluruh koordinat ke posisi asli Google My Maps"
            >
              {isResettingMyMaps ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />}
              Reset My Maps
            </button>
            <button 
              type="button" 
              onClick={() => setIsDragMode(false)}
              className="px-2 py-0.5 bg-white text-amber-950 hover:bg-amber-50 rounded-lg text-xs font-black shadow-sm"
            >
              Selesai
            </button>
          </div>
        )}

        {/* Leaflet Map Canvas */}
        <div ref={mapContainerRef} className="w-full h-full z-0"></div>

        {/* Left Floating Drawer: Antrean Promo Belum Ditempatkan */}
        {showUnassignedPanel && (
          <div className="absolute top-3 left-3 bottom-3 w-80 sm:w-96 bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border border-slate-200/90 z-20 flex flex-col overflow-hidden animate-in slide-in-from-left-4 duration-200">
            <div className="p-4 border-b border-slate-100 bg-cyan-50/70 flex items-start justify-between gap-2 shrink-0">
              <div>
                <h3 className="text-sm font-black text-cyan-950 flex items-center gap-1.5">
                  <ListChecks size={16} className="text-cyan-700" />
                  Promo Belum Ditempatkan ({unassignedUpcomingPromos.length})
                </h3>
                <p className="text-[11px] text-slate-600 font-medium mt-0.5">
                  Defaultnya promo belum masuk ke stand. Klik <b>Pilih di Peta</b> lalu klik nomor stand yang diinginkan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUnassignedPanel(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-xl transition-all"
                title="Tutup Daftar"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100 space-y-2 shrink-0 bg-white">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={unassignedSearch}
                  onChange={(e) => setUnassignedSearch(e.target.value)}
                  placeholder="Cari produk, brand, atau tanggal..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-cyan-500 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setUnassignedFilterMode('upcoming')}
                  className={`py-1 px-2 rounded-lg text-[11px] font-bold transition-all border ${
                    unassignedFilterMode === 'upcoming'
                      ? 'bg-cyan-600 text-white border-cyan-700'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Semua Mendatang ({unassignedUpcomingPromos.length})
                </button>
                <button
                  type="button"
                  onClick={() => setUnassignedFilterMode('selectedDate')}
                  className={`py-1 px-2 rounded-lg text-[11px] font-bold transition-all border ${
                    unassignedFilterMode === 'selectedDate'
                      ? 'bg-cyan-600 text-white border-cyan-700'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Tgl {formatShortDate(selectedDate)}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {filteredUnassignedPromos.length > 0 ? (
                filteredUnassignedPromos.map((item) => {
                  const isCurrentlyPlacing = placingPromoId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-2xl border transition-all space-y-2 ${
                        isCurrentlyPlacing
                          ? 'bg-cyan-50 border-cyan-500 ring-2 ring-cyan-200 shadow-md'
                          : 'bg-white border-slate-200 hover:border-cyan-300 shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 leading-snug">{item.produk}</p>
                          <p className="text-[11px] font-bold text-emerald-800 truncate">{item.brand}</p>
                        </div>
                        <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                          {item.isVariablePerDate ? `Beda/Hari (Maks ${item.requestedQty})` : `${item.allocatedQty}/${item.requestedQty} Titik`}
                        </span>
                      </div>

                      <div className="text-[11px] font-bold text-cyan-900 bg-cyan-50/80 border border-cyan-100 px-2.5 py-1.5 rounded-xl flex items-start gap-1.5 leading-snug">
                        <CalendarIcon size={12} className="text-cyan-600 shrink-0 mt-0.5" />
                        <span>{item.isVariablePerDate ? item.perDateScheduleSummary : item.dateSummary}</span>
                      </div>

                      {item.allocationSummary && (
                        <div className="text-[10px] font-bold text-emerald-700 bg-emerald-50/70 border border-emerald-100 px-2 py-1 rounded-lg">
                          Sudah terpasang: {item.allocationSummary}
                        </div>
                      )}

                      {item.allocationSummary && (
                        <div className="text-[10px] font-bold text-amber-800 bg-amber-50/80 border border-amber-200 px-2 py-1 rounded-lg">
                          Sisa belum dipasang: {item.remainingDateSummary}
                        </div>
                      )}

                      <div className={`grid gap-1.5 ${item.requestedQty > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        {item.requestedQty > 1 && (
                          <button
                            type="button"
                            disabled={isAssigningTitik}
                            onClick={() => {
                              setPlacingPromoId(null);
                              handleOpenSplitModal(item.rawPromo);
                            }}
                            className="py-1.5 px-2.5 rounded-xl text-xs font-black bg-violet-600 hover:bg-violet-700 text-white shadow-sm flex items-center justify-center gap-1 transition-all"
                            title="Pecah pengajuan beberapa titik ke berbagai nomor stand (misal Stand 9 = 3 titik, Stand 43 = 1 titik)"
                          >
                            <Split size={13} />
                            Pecah Titik
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isAssigningTitik}
                          onClick={() => {
                            if (isCurrentlyPlacing) {
                              setPlacingPromoId(null);
                            } else {
                              setIsDragMode(false);
                              setSelectedTitik(null);
                              setPlacingPromoId(item.id);
                              setPlacingQty(1);
                            }
                          }}
                          className={`py-1.5 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-all ${
                            isCurrentlyPlacing
                              ? 'bg-slate-800 hover:bg-slate-900 text-white'
                              : 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-sm'
                          }`}
                        >
                          <MapPin size={13} />
                          {isCurrentlyPlacing
                            ? 'Batal Pilih'
                            : item.requestedQty > 1
                              ? `Klik Peta (${item.remainingQty})`
                              : `Pilih Titik di Peta`}
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 px-4 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                  <CheckCircle2 size={24} className="text-emerald-500 mx-auto mb-2" />
                  <p className="font-bold text-slate-700">Semua promo sudah ditempatkan!</p>
                  <p className="text-[11px] mt-1">Tidak ada promo mendatang yang menunggu penempatan titik.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Floating Detail Drawer (Ketika pin titik diklik) */}
        {selectedTitik && (
          <div className="absolute top-3 right-3 bottom-3 w-full max-w-sm sm:max-w-md bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border border-slate-200/90 z-20 flex flex-col overflow-hidden animate-in slide-in-from-right-4 duration-250">
            
            {/* Drawer Header: Titik Number & Zona */}
            <div className="p-4 border-b border-slate-100 flex items-start justify-between bg-emerald-50/60 shrink-0">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-mono font-black text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-md border border-emerald-200">
                    {selectedTitik.kode}
                  </span>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                    activePromoOnSelectedTitik 
                      ? 'bg-rose-100 text-rose-700 border border-rose-200' 
                      : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                  }`}>
                    {activePromoOnSelectedTitik ? 'TERISI PROMO' : 'TERSEDIA (KOSONG)'}
                  </span>
                </div>
                <h3 className="text-base font-black text-emerald-950 leading-tight">
                  {selectedTitik.nama || `Titik Promo ${selectedTitik.nomor}`}
                </h3>
                <span className="inline-block mt-0.5 text-[11px] font-semibold text-slate-500">
                  {selectedTitik.zona ? `Zona: ${selectedTitik.zona}` : 'Zona: Fleksibel'}
                </span>
              </div>
              <button 
                onClick={() => {
                  setSelectedTitik(null);
                  setIsBookingFormOpen(false);
                  setEditingBookingId(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-xl transition-all"
                title="Tutup Panel"
              >
                <X size={18} />
              </button>
            </div>

            {/* Drawer Body Scroll */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
              
              {/* JIKA FORM BOOKING DIBUKA: TAMPILKAN FORM INPUT PRE-BOOKING */}
              {isBookingFormOpen ? (
                <div className="bg-white border-2 border-emerald-500/80 rounded-2xl p-4 shadow-md space-y-3 animate-in fade-in zoom-in-95 duration-200">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                      <Plus size={15} className="text-emerald-600" />
                      {editingBookingId ? `Edit Booking Titik ${selectedTitik.nomor}` : `Booking Titik ${selectedTitik.nomor}`}
                    </h4>
                    <button 
                      type="button"
                      onClick={() => setIsBookingFormOpen(false)}
                      className="text-slate-400 hover:text-rose-600 text-xs font-bold"
                    >
                      Batal
                    </button>
                  </div>

                  <form onSubmit={handleSaveBooking} className="space-y-3">
                    {/* Input Nama Brand / Perusahaan */}
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                        Nama Brand / Perusahaan <span className="text-rose-500">*</span>
                      </label>
                      <input 
                        type="text" 
                        required
                        value={bookingFormData.namaPerusahaan}
                        onChange={(e) => setBookingFormData({...bookingFormData, namaPerusahaan: e.target.value})}
                        placeholder="Contoh: Sari Roti / Oreo / Unilever"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-emerald-600 outline-none transition-all"
                      />
                    </div>

                    {/* Input Nama Produk */}
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                        Nama Produk <span className="text-rose-500">*</span>
                      </label>
                      <input 
                        type="text" 
                        required
                        value={bookingFormData.namaProduk}
                        onChange={(e) => setBookingFormData({...bookingFormData, namaProduk: e.target.value})}
                        placeholder="Contoh: Roti Tawar / Wafer Coklat / Sabun"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-emerald-600 outline-none transition-all"
                      />
                    </div>

                    {/* Pilihan Rentang Tanggal */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1">
                          <CalendarIcon size={12} className="text-emerald-600" /> Tanggal Pelaksanaan
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setBookingFormData({...bookingFormData, dateMode: 'range'})}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                              bookingFormData.dateMode === 'range' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            Rentang Tanggal
                          </button>
                          <button
                            type="button"
                            onClick={() => setBookingFormData({...bookingFormData, dateMode: 'single'})}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                              bookingFormData.dateMode === 'single' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            1 Hari
                          </button>
                        </div>
                      </div>

                      {bookingFormData.dateMode === 'range' ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="block text-[9px] font-bold text-slate-400 mb-0.5">Dari Tanggal</span>
                            <input 
                              type="date"
                              required
                              value={bookingFormData.startDate}
                              onChange={(e) => setBookingFormData({...bookingFormData, startDate: e.target.value})}
                              className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none"
                            />
                          </div>
                          <div>
                            <span className="block text-[9px] font-bold text-slate-400 mb-0.5">Sampai Tanggal</span>
                            <input 
                              type="date"
                              required
                              value={bookingFormData.endDate}
                              min={bookingFormData.startDate}
                              onChange={(e) => setBookingFormData({...bookingFormData, endDate: e.target.value})}
                              className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none"
                            />
                          </div>
                        </div>
                      ) : (
                        <div>
                          <input 
                            type="date"
                            required
                            value={bookingFormData.startDate}
                            onChange={(e) => setBookingFormData({...bookingFormData, startDate: e.target.value, endDate: e.target.value})}
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 outline-none"
                          />
                        </div>
                      )}

                      {/* Preview Rentang Tanggal Terpilih */}
                      {activeFormDates.length > 0 && (
                        <div className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100 flex items-center justify-between">
                          <span>Total: {activeFormDates.length} Hari</span>
                          <span className="text-[10px] text-emerald-700 truncate max-w-[170px]">
                            {formatDatesSummary(activeFormDates)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Pilihan Pakai Banner atau Tidak */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                      <span className="block text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1">
                        <Flag size={12} className="text-amber-600" /> Pemasangan Banner
                      </span>
                      
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setBookingFormData({...bookingFormData, hasBanner: true})}
                          className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                            bookingFormData.hasBanner 
                              ? 'bg-amber-500 text-white border-amber-600 shadow-sm' 
                              : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          <Flag size={13} /> Pakai Banner
                        </button>

                        <button
                          type="button"
                          onClick={() => setBookingFormData({...bookingFormData, hasBanner: false})}
                          className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                            !bookingFormData.hasBanner 
                              ? 'bg-slate-800 text-white border-slate-900 shadow-sm' 
                              : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          🚫 Tanpa Banner
                        </button>
                      </div>

                      {bookingFormData.hasBanner && (
                        <div className="flex items-center gap-2 pt-1">
                          <span className="text-[10px] font-extrabold text-slate-500 uppercase">Jumlah Banner:</span>
                          <input 
                            type="number"
                            min="1"
                            max="20"
                            value={bookingFormData.jumlahBanner}
                            onChange={(e) => setBookingFormData({...bookingFormData, jumlahBanner: e.target.value})}
                            className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold text-center outline-none"
                          />
                          <span className="text-xs font-bold text-slate-600">Buah</span>
                        </div>
                      )}
                    </div>

                    {/* Indikator Anti-Bentrok Realtime */}
                    {conflictCheck.hasConflict ? (
                      <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 text-xs font-bold flex items-start gap-2 animate-pulse">
                        <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-black text-rose-950">⚠️ BENTROK TERDETEKSI!</p>
                          <p className="text-[11px] text-rose-800 mt-0.5 leading-snug">
                            Titik ini sudah terisi pada tanggal <b>{conflictCheck.conflictingDate}</b> oleh <b>{conflictCheck.conflictingBrand}</b> ({conflictCheck.conflictingProduk}).
                          </p>
                          <p className="text-[10px] text-rose-600 font-semibold mt-1">
                            Satu titik tidak bisa diisi 2 promo di hari yang sama. Silakan ganti tanggal atau pilih titik lain.
                          </p>
                        </div>
                      </div>
                    ) : (
                      activeFormDates.length > 0 && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-[11px] font-bold flex items-center gap-2">
                          <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                          <span>✅ Tanggal Tersedia: Bebas bentrok di Titik {selectedTitik.nomor}.</span>
                        </div>
                      )
                    )}

                    {/* Tombol Simpan */}
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsBookingFormOpen(false)}
                        className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingBooking || conflictCheck.hasConflict}
                        className={`flex-[2] py-2 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all ${
                          conflictCheck.hasConflict 
                            ? 'bg-slate-400 cursor-not-allowed opacity-70' 
                            : 'bg-emerald-600 hover:bg-emerald-700 active:scale-95'
                        }`}
                      >
                        {isSavingBooking ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                        Simpan Booking Titik
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <>
                  {/* SEKSI 1: STATUS PADA TANGGAL TERPILIH (HANYA 1 PROMO TUNGGAL, TANGGAL, PRODUK, BANNER) */}
                  <div className={`p-4 rounded-2xl border ${
                    activePromoOnSelectedTitik
                      ? 'bg-rose-50/90 border-rose-200 shadow-sm'
                      : 'bg-emerald-50/90 border-emerald-200 shadow-sm'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                        Status Tanggal: {formatShortDate(selectedDate)}
                      </span>
                      <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase ${
                        activePromoOnSelectedTitik ? 'bg-rose-200 text-rose-800' : 'bg-emerald-200 text-emerald-800'
                      }`}>
                        {activePromoOnSelectedTitik ? 'Terisi Promo (1 Mitra)' : 'Tersedia (Kosong)'}
                      </span>
                    </div>

                    {activePromoOnSelectedTitik ? (
                      <div className="space-y-2">
                        {/* Nama Brand & Nama Produk */}
                        <div className="bg-white/90 p-3 rounded-xl border border-rose-100 space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-500">
                            <span>🏷️ Brand:</span>
                            <span className="text-slate-900 font-black">{activePromoOnSelectedTitik.namaPerusahaan}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-sm font-black text-rose-950">
                            <span>📦 Produk:</span>
                            <span className="text-rose-700 font-black">{activePromoOnSelectedTitik.namaProduk}</span>
                          </div>
                        </div>

                        {/* Tanggal & Banner */}
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="bg-white/90 p-2.5 rounded-xl border border-rose-100 flex flex-col justify-center">
                            <span className="text-[9px] font-bold text-slate-400 uppercase">Tanggal Promo</span>
                            <span className="font-extrabold text-slate-800 mt-0.5 truncate">
                              {activePromoOnSelectedTitik.tanggalPromo || formatShortDate(selectedDate)}
                            </span>
                          </div>

                          <div className="bg-white/90 p-2.5 rounded-xl border border-rose-100 flex flex-col justify-center">
                            <span className="text-[9px] font-bold text-slate-400 uppercase">Status Banner</span>
                            <span className={`font-black mt-0.5 flex items-center gap-1 ${
                              activePromoOnSelectedTitik.hasBanner || parseInt(activePromoOnSelectedTitik.jumlahBanner, 10) > 0 ? 'text-amber-700' : 'text-slate-500'
                            }`}>
                              {activePromoOnSelectedTitik.hasBanner || parseInt(activePromoOnSelectedTitik.jumlahBanner, 10) > 0
                                ? `🚩 Pakai (${activePromoOnSelectedTitik.jumlahBanner || 1} Buah)` 
                                : '🚫 Tanpa Banner'}
                            </span>
                          </div>
                        </div>

                        {/* Tombol Aksi: Pindah Titik, Kunci Titik, Edit, Hapus */}
                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-rose-100">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenSplitModal(activePromoOnSelectedTitik)}
                              className="px-2.5 py-1.5 bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-300 rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1"
                              title="Pecah atau atur jumlah titik promo ini di beberapa stand"
                            >
                              <Split size={12} /> Pecah Titik
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenRelocateModal(activePromoOnSelectedTitik)}
                              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1"
                              title="Pindahkan promo ini ke titik nomor lain"
                            >
                              <ArrowRightLeft size={13} /> Pindah
                            </button>

                            {/* Tombol Lepas dari Titik (Aman, tidak menghapus data promo) */}
                            <button
                              type="button"
                              disabled={isAssigningTitik}
                              onClick={() => handleUnassignPromoFromTitik(activePromoOnSelectedTitik, selectedTitik.id)}
                              className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1"
                              title="Lepaskan promo dari titik ini (kembali ke daftar Belum Ditempatkan, data promo tidak dihapus)"
                            >
                              <Unlink size={12} /> Lepas Titik
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditBooking({
                                id: activePromoOnSelectedTitik.id,
                                namaPerusahaan: activePromoOnSelectedTitik.namaPerusahaan,
                                namaProduk: activePromoOnSelectedTitik.namaProduk,
                                dates: extractPromoDates(activePromoOnSelectedTitik),
                                hasBanner: activePromoOnSelectedTitik.hasBanner,
                                jumlahBanner: activePromoOnSelectedTitik.jumlahBanner,
                                rawPromo: activePromoOnSelectedTitik
                              })}
                              className="p-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-sm transition-all"
                              title="Edit Detail Promo"
                            >
                              <Edit3 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                          <CheckCircle2 size={15} className="text-emerald-600" /> Siap Ditempati
                        </p>
                        <p className="text-[11px] font-semibold text-emerald-700 mt-0.5 mb-3 leading-relaxed">
                          Titik ini masih kosong pada tanggal <b>{formatShortDate(selectedDate)}</b>. Siap dialokasikan untuk brand baru.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleOpenNewBooking(selectedDate)}
                          className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all"
                        >
                          <Plus size={14} /> Booking Titik Ini di Tanggal Ini
                        </button>
                      </div>
                    )}
                  </div>

                  {/* PANEL LINK LOKASI RINGAN UNTUK PIC PROMO (HANYA STAND INI + KIRI KANAN) */}
                  <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 flex items-center gap-1">
                        <MapPin size={12} className="text-emerald-600" /> Link Lokasi PIC (Ringan)
                      </span>
                      <p className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                        Hanya tampilkan {selectedTitik.nama} + tetangga kiri &amp; kanannya.
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const picUrl = `${window.location.origin}/lokasi-promo?titik=${encodeURIComponent(selectedTitik.id)}&date=${encodeURIComponent(selectedDate)}`;
                          navigator.clipboard?.writeText(picUrl)
                            .then(() => showToast(`Link Lokasi PIC (${selectedTitik.nama}) tersalin!`))
                            .catch(() => window.prompt('Salin link lokasi PIC berikut:', picUrl));
                        }}
                        className="px-2 py-1.5 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-xs transition-all"
                      >
                        <Copy size={10} /> Salin Link
                      </button>
                      <a
                        href={`/lokasi-promo?titik=${encodeURIComponent(selectedTitik.id)}&date=${encodeURIComponent(selectedDate)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-xs transition-all"
                      >
                        <ExternalLink size={10} /> Buka
                      </a>
                    </div>
                  </div>

                  {/* PANEL WEBAR LOKASI & FOTO SIMULASI TENDA AI */}
                  <div className="bg-violet-50/80 border border-violet-200 rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-violet-900 flex items-center gap-1.5">
                        <Sparkles size={13} className="text-violet-600" /> WebAR &amp; Simulasi Tenda AI
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyArLink(selectedTitik)}
                          className="px-2 py-1 bg-white hover:bg-violet-100 text-violet-800 border border-violet-300 rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-xs transition-all"
                          title="Salin link WebAR titik ini untuk dikirim ke WhatsApp penyewa"
                        >
                          <Copy size={10} /> Salin Link AR
                        </button>
                        <a
                          href={`/ar-promo?stand=${encodeURIComponent(selectedTitik.id)}&date=${encodeURIComponent(selectedDate)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-xs transition-all"
                          title="Buka preview kamera AR untuk titik stand ini"
                        >
                          <ExternalLink size={10} /> Buka AR
                        </a>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <input
                        ref={aiPhotoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleUploadAiTentPhoto}
                        className="hidden"
                      />
                      {aiTentPhoto || selectedTitik.id === 'TP-001' || selectedTitik.id === 'TP-002' ? (
                        <div className="flex items-center gap-2 w-full">
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxPhoto({
                                src: aiTentPhoto || '/stand-photos-ai/stand-01-ai.jpg',
                                label: `${selectedTitik.nama} — Simulasi Tenda AI`
                              })
                            }
                            className="w-16 h-12 rounded-lg overflow-hidden border border-violet-300 shrink-0 bg-white"
                            title="Klik untuk lihat Foto Simulasi Tenda AI"
                          >
                            <img
                              src={aiTentPhoto || '/stand-photos-ai/stand-01-ai.jpg'}
                              alt="Simulasi Tenda AI"
                              className="w-full h-full object-cover"
                            />
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold text-violet-950 truncate">Foto Simulasi Tenda AI siap di AR</p>
                            <button
                              type="button"
                              disabled={isUploadingPhoto}
                              onClick={() => aiPhotoInputRef.current?.click()}
                              className="text-[10px] font-black text-violet-700 hover:underline mt-0.5"
                            >
                              Ganti Foto Tenda AI
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isUploadingPhoto}
                          onClick={() => aiPhotoInputRef.current?.click()}
                          className="w-full py-2 px-3 bg-white hover:bg-violet-100/70 border border-dashed border-violet-300 rounded-xl text-[11px] font-bold text-violet-800 flex items-center justify-center gap-1.5 transition-all"
                        >
                          <Upload size={12} /> Upload Foto Simulasi Tenda AI (untuk Overlay AR)
                        </button>
                      )}
                    </div>
                  </div>

                  {/* FOTO LOKASI STAND (BAWAAN MY MAPS + UPLOAD ADMIN) */}
                  <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-sky-900 flex items-center gap-1.5">
                        <Camera size={13} className="text-sky-600" /> Foto Lokasi Lapangan ({displayedStandPhotos.length})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          ref={photoInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={handleUploadStandPhotos}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={isUploadingPhoto}
                          onClick={() => photoInputRef.current?.click()}
                          className="px-2.5 py-1 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-400 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shadow-sm transition-all"
                          title="Upload foto lokasi untuk titik stand ini (dari PC atau kamera/galeri HP)"
                        >
                          {isUploadingPhoto ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
                          {isUploadingPhoto ? 'Menyimpan...' : '+ Tambah Foto'}
                        </button>
                      </div>
                    </div>

                    {isLoadingPhotos ? (
                      <div className="flex items-center justify-center py-4 text-sky-700 text-xs gap-2">
                        <Loader2 size={14} className="animate-spin" /> Memuat foto lokasi...
                      </div>
                    ) : displayedStandPhotos.length > 0 ? (
                      <div className={`grid gap-2 ${displayedStandPhotos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                        {displayedStandPhotos.map((photo, idx) => (
                          <div
                            key={photo.id || idx}
                            className="relative group rounded-xl overflow-hidden border border-sky-200 bg-white shadow-sm"
                          >
                            <button
                              type="button"
                              onClick={() => setLightboxPhoto(photo)}
                              className="block w-full text-left relative"
                              title="Klik untuk memperbesar foto"
                            >
                              <img
                                src={photo.src}
                                alt={photo.label}
                                loading="lazy"
                                className="w-full h-32 object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                              <span className="absolute bottom-1.5 left-1.5 bg-slate-900/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <ZoomIn size={10} /> Perbesar
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={isUploadingPhoto}
                              onClick={() => handleDeleteStandPhoto(photo)}
                              className="absolute top-1.5 right-1.5 p-1 bg-rose-600/90 hover:bg-rose-700 text-white rounded-lg shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                              title="Hapus foto ini"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isUploadingPhoto}
                        onClick={() => photoInputRef.current?.click()}
                        className="w-full py-3.5 px-3 border-2 border-dashed border-sky-300 hover:border-sky-500 hover:bg-sky-100/60 rounded-xl text-center transition-all"
                      >
                        <p className="text-xs font-bold text-sky-900 flex items-center justify-center gap-1.5">
                          <Camera size={14} className="text-sky-600" /> Belum ada foto lokasi untuk {selectedTitik.nama}
                        </p>
                        <p className="text-[10px] text-sky-700 mt-0.5">
                          Klik di sini atau tombol <b>+ Tambah Foto</b> untuk unggah foto lapangan (maks 5 foto).
                        </p>
                      </button>
                    )}
                  </div>

                  {/* SEKSI 2: DAFTAR JADWAL AKTIF & MENDATANG DI TITIK INI */}
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                        <CalendarIcon size={14} className="text-emerald-700" /> Agenda Jadwal Aktif &amp; Mendatang
                      </h4>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                        {titikSchedules.length} Jadwal
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 font-medium">
                      Menampilkan jadwal hari ini &amp; mendatang (jadwal yang sudah lewat otomatis disembunyikan):
                    </p>

                    {/* Tempatkan Promo Belum Ditempatkan ke Stand Ini (1 Klik + Support Pecahan Jumlah Titik) */}
                    {unassignedUpcomingPromos.length > 0 && (() => {
                      const chosenAssignPromo = unassignedUpcomingPromos.find(p => p.id === selectedAssignPromoId);
                      return (
                        <div className="bg-cyan-50/80 border border-cyan-200 rounded-2xl p-3 space-y-2">
                          <span className="block text-[10px] font-black uppercase tracking-wider text-cyan-900 flex items-center gap-1.5">
                            <MapPin size={12} className="text-cyan-600" /> Tempatkan Promo Terdaftar ke {selectedTitik.nama}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={selectedAssignPromoId}
                              onChange={(e) => {
                                const id = e.target.value;
                                setSelectedAssignPromoId(id);
                                const found = unassignedUpcomingPromos.find(p => p.id === id);
                                setSelectedAssignQty(found ? Math.min(1, found.remainingQty) : 1);
                              }}
                              className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-cyan-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-cyan-600"
                            >
                              <option value="">-- Pilih promo belum ditempatkan ({unassignedUpcomingPromos.length}) --</option>
                              {unassignedUpcomingPromos.map(p => (
                                <option key={p.id} value={p.id}>
                                  {p.displayName} • {p.isVariablePerDate ? `Sisa: ${p.remainingDateSummary}` : `Sisa ${p.remainingQty}/${p.requestedQty} titik (${p.remainingDateSummary})`}
                                </option>
                              ))}
                            </select>
                            {chosenAssignPromo && chosenAssignPromo.remainingQty > 1 && (
                              <input
                                type="number"
                                min="1"
                                max={chosenAssignPromo.remainingQty}
                                value={selectedAssignQty}
                                onChange={(e) => {
                                  const v = Math.max(1, Math.min(chosenAssignPromo.remainingQty, parseInt(e.target.value, 10) || 1));
                                  setSelectedAssignQty(v);
                                }}
                                title={`Jumlah titik yang dipasang di ${selectedTitik.nama} (maks ${chosenAssignPromo.remainingQty})`}
                                className="w-14 px-2 py-1.5 bg-white border border-cyan-300 rounded-xl text-xs font-black text-center text-cyan-900 outline-none focus:border-cyan-600 shrink-0"
                              />
                            )}
                            <button
                              type="button"
                              disabled={!selectedAssignPromoId || isAssigningTitik}
                              onClick={() => {
                                if (chosenAssignPromo) {
                                  handleAssignPromoToTitik(chosenAssignPromo.rawPromo, selectedTitik, selectedAssignQty);
                                }
                              }}
                              className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-black shrink-0 shadow-sm transition-all"
                            >
                              {isAssigningTitik ? '...' : 'Pasang'}
                            </button>
                          </div>
                          {chosenAssignPromo && (
                            <div className="text-[10px] text-cyan-900 bg-white/80 border border-cyan-100 rounded-xl px-2.5 py-1.5 space-y-1">
                              <div className="font-bold">
                                🏢 {chosenAssignPromo.brand} &bull; 📦 {chosenAssignPromo.produk}
                              </div>
                              <div className="text-cyan-800 font-semibold">
                                📅 Sisa jadwal: <b>{chosenAssignPromo.remainingDateSummary}</b>
                              </div>
                              {chosenAssignPromo.requestedQty > 1 && (
                                <div className="flex items-center justify-between pt-0.5">
                                  <span>Pasang {selectedAssignQty} titik di sini, atau atur per tanggal:</span>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSplitModal(chosenAssignPromo.rawPromo)}
                                    className="text-violet-700 hover:text-violet-900 font-black underline flex items-center gap-0.5 shrink-0"
                                  >
                                    <Split size={11} /> Pecah Titik
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Tombol Tambah Jadwal Baru */}
                    <button
                      type="button"
                      onClick={() => handleOpenNewBooking()}
                      className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm"
                    >
                      <Plus size={14} /> + Tambah Jadwal / Booking Titik Ini
                    </button>

                    {/* List Jadwal Titik */}
                    {titikSchedules.length > 0 ? (
                      <div className="space-y-2">
                        {titikSchedules.map((item, idx) => (
                          <div 
                            key={item.id || idx}
                            className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-3 shadow-sm transition-all flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              {/* Tanggal Badge */}
                              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md mb-1.5">
                                <CalendarIcon size={11} className="text-emerald-600" />
                                <span>{item.tanggalPromo}</span>
                              </div>

                              {/* Brand & Produk */}
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-xs font-black text-slate-900 truncate">
                                  {item.namaPerusahaan}
                                </span>
                                <span className="text-[11px] font-bold text-emerald-800 truncate">
                                  &bull; {item.namaProduk}
                                </span>
                              </div>

                              {/* Status Banner & Info Pecahan Titik */}
                              <div className="mt-1 flex flex-wrap items-center gap-1">
                                {item.isSplit && (
                                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200" title={item.splitSummary}>
                                    🧩 {item.qty} dari {item.totalRequestedQty} Titik
                                  </span>
                                )}
                                {item.hasBanner ? (
                                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                    🚩 Pakai Banner ({item.jumlahBanner})
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-50 text-slate-500 border border-slate-200">
                                    🚫 Tanpa Banner
                                  </span>
                                )}
                              </div>
                              {item.isSplit && item.splitSummary && (
                                <p className="text-[10px] font-semibold text-violet-700 mt-1 leading-snug">
                                  Pecahan: {item.splitSummary}
                                </p>
                              )}
                            </div>

                            {/* Tombol Aksi */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenSplitModal(item.rawPromo)}
                                className="p-1.5 text-slate-400 hover:text-violet-700 hover:bg-violet-50 rounded-lg transition-all"
                                title="Pecah / Atur Komposisi Titik Promo Ini"
                              >
                                <Split size={14} />
                              </button>
                              <button
                                type="button"
                                disabled={isAssigningTitik}
                                onClick={() => handleUnassignPromoFromTitik(item.rawPromo, selectedTitik.id)}
                                className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-all"
                                title="Lepas dari Titik Ini (Kembali ke Belum Ditempatkan)"
                              >
                                <Unlink size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenRelocateModal(item.rawPromo)}
                                className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-all"
                                title="Pindahkan ke Titik Lain"
                              >
                                <ArrowRightLeft size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEditBooking(item)}
                                className="p-1.5 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-all"
                                title="Edit Jadwal"
                              >
                                <Edit3 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center text-slate-500 text-xs">
                        Belum ada jadwal promo hari ini atau mendatang di titik ini. Titik ini kosong dan siap di-booking.
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* SEKSI 3: Form Kelola Koordinat & Zona Titik (Ringkas / Accordion) */}
              <details className="group pt-2 border-t border-slate-100">
                <summary className="text-xs font-bold text-slate-500 cursor-pointer flex items-center justify-between hover:text-emerald-700 select-none py-1">
                  <span className="flex items-center gap-1.5">
                    <Info size={14} /> Atur Nama & Zona Titik (Fleksibel)
                  </span>
                  <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▼</span>
                </summary>

                <form onSubmit={handleSaveEditTitikForm} className="space-y-3 mt-3 pt-2">
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Nama Titik
                    </label>
                    <input 
                      type="text" 
                      value={editTitikForm.nama}
                      onChange={(e) => setEditTitikForm({...editTitikForm, nama: e.target.value})}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-emerald-600 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Zona (Fleksibel)
                    </label>
                    <input 
                      type="text" 
                      value={editTitikForm.zona}
                      onChange={(e) => setEditTitikForm({...editTitikForm, zona: e.target.value})}
                      placeholder="Contoh: Zona A, Plaza Barat, dll"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-emerald-600 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Keterangan / Patokan Lapangan
                    </label>
                    <input 
                      type="text" 
                      value={editTitikForm.keterangan}
                      onChange={(e) => setEditTitikForm({...editTitikForm, keterangan: e.target.value})}
                      placeholder="Dekat pos security / pohon beringin"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:border-emerald-600 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Arah Label Produk di Peta
                    </label>
                    <select
                      value={editTitikForm.labelDirection || ''}
                      onChange={(e) => setEditTitikForm({...editTitikForm, labelDirection: e.target.value})}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white focus:border-emerald-600 outline-none"
                    >
                      <option value="">Otomatis (Sesuai Arah Koridor)</option>
                      <option value="up">Atas (Vertikal ke Atas)</option>
                      <option value="down">Bawah (Vertikal ke Bawah)</option>
                      <option value="right">Kanan (Horizontal ke Kanan)</option>
                      <option value="left">Kiri (Horizontal ke Kiri)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <div>Lat: <b>{editTitikForm.lat}</b></div>
                    <div>Lng: <b>{editTitikForm.lng}</b></div>
                  </div>

                  <button 
                    type="submit"
                    disabled={isSavingTitik}
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm"
                  >
                    {isSavingTitik ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    Simpan Perubahan Titik
                  </button>
                </form>
              </details>

            </div>
          </div>
        )}

        {/* MODAL PINDAH TITIK (RELOKASI PROMO KE NOMOR TITIK LAIN) */}
        {relocateModalData && (
          <div className="fixed inset-0 z-[600] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl p-6 shadow-2xl border border-slate-100 max-w-md w-full space-y-4 animate-in zoom-in-95 duration-200">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-emerald-950 flex items-center gap-2">
                    <ArrowRightLeft size={18} className="text-emerald-600" />
                    Pindahkan Lokasi Titik Promo
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    Pindahkan promo ini ke titik yang masih kosong pada tanggal <b>{formatShortDate(selectedDate)}</b>.
                  </p>
                </div>
                <button 
                  type="button" 
                  onClick={() => setRelocateModalData(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Info Promo yang Dipindah */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-bold text-slate-500">Brand:</span>
                  <span className="font-black text-slate-900">{relocateModalData.promo.namaPerusahaan}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold text-slate-500">Produk:</span>
                  <span className="font-black text-emerald-800">{relocateModalData.promo.namaProduk}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold text-slate-500">Posisi Saat Ini:</span>
                  <span className="font-black text-rose-700">{relocateModalData.currentTitikId}</span>
                </div>
              </div>

              {/* Selector Titik Tujuan */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-700">
                  Pilih Titik Tujuan Baru:
                </label>
                <select
                  value={targetNewTitikId}
                  onChange={(e) => setTargetNewTitikId(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border-2 border-emerald-500 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="">-- Pilih Nomor Titik Kosong --</option>
                  {titikList.map(t => {
                    const occupiedPromo = bookedTitikOnSelectedDateMap[t.id];
                    const isOccupied = !!occupiedPromo && occupiedPromo.id !== relocateModalData.promo.id;
                    const isCurrent = t.id === relocateModalData.currentTitikId;

                    return (
                      <option 
                        key={t.id} 
                        value={t.id}
                        disabled={isOccupied}
                      >
                        {t.kode} - {t.nama} {isCurrent ? '(Titik Saat Ini)' : isOccupied ? `(Terisi: ${occupiedPromo.namaPerusahaan})` : '🟢 Tersedia'}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRelocateModalData(null)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!targetNewTitikId || isSavingRelocation || targetNewTitikId === relocateModalData.currentTitikId}
                  onClick={handleSaveRelocation}
                  className="flex-[2] py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
                >
                  {isSavingRelocation ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  Simpan Perpindahan Titik
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL PEMECAHAN TITIK PROMO (MENDUKUNG SPLIT JUMLAH TITIK & VARIASI TITIK PER TANGGAL) */}
        {splitModalPromo && (() => {
          const allocatedPerDate = {};
          splitModalPromo.dates.forEach(d => {
            allocatedPerDate[d] = 0;
          });
          splitRows.forEach(r => {
            if (!r.titikId) return;
            const q = Math.max(0, parseInt(r.qty, 10) || 0);
            (r.dates || []).forEach(d => {
              if (allocatedPerDate[d] !== undefined) allocatedPerDate[d] += q;
            });
          });

          const overLimitDates = splitModalPromo.dates.filter(
            d => (allocatedPerDate[d] || 0) > (splitModalPromo.requestedMap[d] || 1)
          );
          const pendingDates = splitModalPromo.dates.filter(
            d => (allocatedPerDate[d] || 0) < (splitModalPromo.requestedMap[d] || 1)
          );
          const isOverLimit = overLimitDates.length > 0;
          const totalReqSlots = splitModalPromo.dates.reduce((s, d) => s + (splitModalPromo.requestedMap[d] || 1), 0);
          const totalAllocSlots = splitModalPromo.dates.reduce(
            (s, d) => s + Math.min(splitModalPromo.requestedMap[d] || 1, allocatedPerDate[d] || 0),
            0
          );
          const hasAnyConflict = splitRows.some(
            r => r.titikId && r.dates?.length > 0 && !!findConflictAtTitik(splitModalPromo.rawPromo, r.titikId, r.dates)
          );

          const toggleDateInRow = (rowId, dStr) => {
            setSplitRows(prev =>
              prev.map(r => {
                if (r.rowId !== rowId) return r;
                const curr = Array.isArray(r.dates) ? r.dates : [];
                const next = curr.includes(dStr)
                  ? curr.filter(x => x !== dStr)
                  : [...curr, dStr].sort();
                return { ...r, dates: next };
              })
            );
          };

          const shortDayLabel = (dStr) => {
            const parts = String(dStr).split('-');
            if (parts.length !== 3) return dStr;
            const shortM = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
            return `${parseInt(parts[2], 10)} ${shortM[parseInt(parts[1], 10) - 1] || ''}`;
          };

          return (
            <div className="fixed inset-0 z-[650] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
              <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-100 max-w-xl w-full max-h-[90vh] flex flex-col space-y-4 animate-in zoom-in-95 duration-200">
                <div className="flex items-start justify-between border-b border-slate-100 pb-3 shrink-0">
                  <div>
                    <h3 className="text-base font-black text-violet-950 flex items-center gap-2">
                      <Split size={18} className="text-violet-600" />
                      Pemecahan Titik Promo {splitModalPromo.isVariablePerDate ? '(Per Tanggal)' : ''}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      Bagi titik ke beberapa stand &amp; pilih tanggal aktif tiap stand (mendukung jumlah titik berbeda per hari).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSplitModalPromo(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Info Promo & Progress Kuota Per Tanggal */}
                <div className="bg-violet-50/70 border border-violet-200 rounded-2xl p-3.5 space-y-2.5 text-xs shrink-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-black text-slate-900 text-sm">{splitModalPromo.produk}</p>
                      <p className="text-[11px] font-bold text-emerald-800">{splitModalPromo.brand}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-violet-600 text-white font-black text-[11px] shrink-0">
                      {splitModalPromo.isVariablePerDate
                        ? `Maks ${splitModalPromo.requestedQty} Titik/Hari`
                        : `Kuota: ${splitModalPromo.requestedQty} Titik`}
                    </span>
                  </div>

                  <div className="text-[11px] font-bold text-cyan-900 bg-white/90 border border-violet-100 px-2.5 py-1.5 rounded-xl flex items-start gap-1.5">
                    <CalendarIcon size={12} className="text-cyan-600 shrink-0 mt-0.5" />
                    <span>{splitModalPromo.perDateScheduleSummary}</span>
                  </div>

                  {/* Ringkasan Kuota Tiap Tanggal */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-violet-900">
                      Status Kuota Per Tanggal ({totalAllocSlots}/{totalReqSlots} slot-hari terbagi):
                    </span>
                    <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                      {splitModalPromo.dates.map(dStr => {
                        const req = splitModalPromo.requestedMap[dStr] || 1;
                        const alloc = allocatedPerDate[dStr] || 0;
                        const stateCls =
                          alloc > req
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : alloc === req
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-amber-50 text-amber-900 border-amber-300';
                        return (
                          <span
                            key={dStr}
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-lg border ${stateCls}`}
                          >
                            {shortDayLabel(dStr)}: {alloc}/{req} {alloc === req ? '✓' : alloc > req ? '⚠️' : ''}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Daftar Baris Pecahan Stand */}
                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                  {splitRows.map((row, idx) => {
                    const rowDates = Array.isArray(row.dates) ? row.dates : [];
                    const rowConflict = row.titikId && rowDates.length > 0
                      ? findConflictAtTitik(splitModalPromo.rawPromo, row.titikId, rowDates)
                      : null;

                    return (
                      <div
                        key={row.rowId}
                        className={`p-3 rounded-2xl border space-y-2 ${
                          rowConflict
                            ? 'bg-rose-50/70 border-rose-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-violet-100 text-violet-800 text-[11px] font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>

                          <select
                            value={row.titikId}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSplitRows(prev =>
                                prev.map(r => (r.rowId === row.rowId ? { ...r, titikId: val } : r))
                              );
                            }}
                            className="flex-1 min-w-0 px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-violet-600"
                          >
                            <option value="">-- Pilih Nomor Stand --</option>
                            {titikList.map(t => {
                              const conf = rowDates.length > 0
                                ? findConflictAtTitik(splitModalPromo.rawPromo, t.id, rowDates)
                                : null;
                              return (
                                <option key={t.id} value={t.id} disabled={!!conf}>
                                  {t.nama} ({t.kode}){t.zona ? ` • ${t.zona}` : ''}{conf ? ` — ⚠️ Bentrok (${conf.conflict.displayName})` : ''}
                                </option>
                              );
                            })}
                          </select>

                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="number"
                              min="1"
                              max={splitModalPromo.requestedQty}
                              value={row.qty}
                              onChange={(e) => {
                                const v = Math.max(1, parseInt(e.target.value, 10) || 1);
                                setSplitRows(prev =>
                                  prev.map(r => (r.rowId === row.rowId ? { ...r, qty: v } : r))
                                );
                              }}
                              className="w-14 px-2 py-2 bg-white border border-slate-300 rounded-xl text-xs font-black text-center text-violet-900 outline-none focus:border-violet-600"
                              title="Jumlah titik di stand ini"
                            />
                            <span className="text-[11px] font-bold text-slate-500">titik</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setSplitRows(prev => prev.filter(r => r.rowId !== row.rowId))}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg shrink-0"
                            title="Hapus baris pecahan"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        {/* Pemilih Tanggal Aktif untuk Stand Ini */}
                        {splitModalPromo.dates.length > 1 && (
                          <div className="pl-8 space-y-1">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-bold text-slate-500">
                                Tanggal di stand ini ({rowDates.length}/{splitModalPromo.dates.length} hari):
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSplitRows(prev =>
                                      prev.map(r => (r.rowId === row.rowId ? { ...r, dates: [...splitModalPromo.dates] } : r))
                                    )
                                  }
                                  className="text-violet-700 hover:underline font-bold"
                                >
                                  Semua Tgl
                                </button>
                                {pendingDates.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSplitRows(prev =>
                                        prev.map(r => (r.rowId === row.rowId ? { ...r, dates: [...pendingDates] } : r))
                                      )
                                    }
                                    className="text-amber-700 hover:underline font-bold"
                                  >
                                    Tgl Sisa ({pendingDates.length})
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {splitModalPromo.dates.map(dStr => {
                                const isChecked = rowDates.includes(dStr);
                                return (
                                  <button
                                    key={dStr}
                                    type="button"
                                    onClick={() => toggleDateInRow(row.rowId, dStr)}
                                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all ${
                                      isChecked
                                        ? 'bg-violet-600 text-white border-violet-700 shadow-xs'
                                        : 'bg-white text-slate-500 border-slate-200 hover:border-violet-300'
                                    }`}
                                  >
                                    {shortDayLabel(dStr)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {rowConflict && (
                          <p className="text-[11px] font-bold text-rose-700 pl-8">
                            ⚠️ Bentrok pada {formatShortDate(rowConflict.date)} dengan {rowConflict.conflict.displayName}.
                          </p>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      const defaultDates = pendingDates.length > 0 ? [...pendingDates] : [...splitModalPromo.dates];
                      const minPendingQty = pendingDates.length > 0
                        ? pendingDates.reduce(
                            (m, d) => Math.min(m, (splitModalPromo.requestedMap[d] || 1) - (allocatedPerDate[d] || 0)),
                            Infinity
                          )
                        : 1;
                      setSplitRows(prev => [
                        ...prev,
                        {
                          rowId: `row-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                          titikId: '',
                          qty: Math.max(1, minPendingQty === Infinity ? 1 : minPendingQty),
                          dates: defaultDates
                        }
                      ]);
                    }}
                    className="w-full py-2 border-2 border-dashed border-violet-300 hover:border-violet-500 hover:bg-violet-50 text-violet-800 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 transition-all"
                  >
                    <Plus size={14} /> Tambah Stand Pecahan
                  </button>
                </div>

                {isOverLimit && (
                  <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2 shrink-0">
                    <AlertTriangle size={15} className="text-rose-600 shrink-0" />
                    <span>
                      Kelebihan kuota pada tanggal: <b>{formatDatesSummary(overLimitDates)}</b>. Kurangi jumlah titik atau lepas centang tanggal tersebut.
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSplitModalPromo(null)}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isSavingSplit || isOverLimit || hasAnyConflict}
                    onClick={handleSaveSplitAllocations}
                    className="flex-[2] py-2.5 bg-violet-600 hover:bg-violet-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
                  >
                    {isSavingSplit ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                    Simpan Pemecahan Titik ({totalAllocSlots}/{totalReqSlots} slot-hari)
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* LIGHTBOX PREVIEW FOTO LOKASI FULL-SCREEN */}
        {lightboxPhoto && (
          <div
            onClick={() => setLightboxPhoto(null)}
            className="fixed inset-0 z-[700] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200"
            >
              <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
                <span className="text-xs sm:text-sm font-black flex items-center gap-2">
                  <Camera size={15} className="text-sky-400" /> {lightboxPhoto.label}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-rose-600 text-white transition-all"
                  title="Tutup Preview"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="bg-slate-950 flex items-center justify-center max-h-[80vh]">
                <img
                  src={lightboxPhoto.src}
                  alt={lightboxPhoto.label}
                  className="max-h-[80vh] w-auto object-contain"
                />
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
