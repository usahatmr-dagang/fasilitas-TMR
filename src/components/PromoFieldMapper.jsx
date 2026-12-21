import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  X,
  Crosshair,
  Save,
  Plus,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Camera,
  CheckCircle2,
  Loader2,
  Layers,
  Copy,
  Check,
  Navigation,
  Sparkles,
  Move
} from 'lucide-react';
import { db } from '../firebase';
import { collection, doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  defaultTitikPromoList,
  mergeTitikWithFirestore,
  PROMO_MAP_CENTER,
  PROMO_MAP_VERSION
} from '../data/defaultTitikPromo';

const GOOGLE_SATELLITE_URL = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
const GOOGLE_STREET_URL = 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';

const calcDistanceMeters = (lat1, lng1, lat2, lng2) => {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const getTodayYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Kompres foto dari kamera HP agar ringan (~60-85 KB) dan tidak boros kuota
const compressCameraPhoto = (file, maxDim = 900, quality = 0.72) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca foto'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 180000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.56);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

export default function PromoFieldMapper({ onClose }) {
  const [titikList, setTitikList] = useState(defaultTitikPromoList);
  const [selectedId, setSelectedId] = useState('TP-001');
  const [isNewPointMode, setIsNewPointMode] = useState(false);

  // Draft posisi & info titik yang sedang di-mapping
  const [draftLat, setDraftLat] = useState(defaultTitikPromoList[0].lat);
  const [draftLng, setDraftLng] = useState(defaultTitikPromoList[0].lng);
  const [draftNama, setDraftNama] = useState(defaultTitikPromoList[0].nama);
  const [draftPatokan, setDraftPatokan] = useState('');
  const [draftZona, setDraftZona] = useState('');
  const [hasUnsavedMove, setHasUnsavedMove] = useState(false);

  // Tampilan peta & opsi
  const [mapLayer, setMapLayer] = useState('satellite'); // 'satellite' | 'street'
  const [showAllPins, setShowAllPins] = useState(false); // default false agar ringan di HP
  const [showDetailsPanel, setShowDetailsPanel] = useState(false);

  // Live GPS state
  const [userGps, setUserGps] = useState(null); // { lat, lng, accuracy, ts }
  const [gpsError, setGpsError] = useState('');
  const [isStabilizing, setIsStabilizing] = useState(false);
  const [stabilizeProgress, setStabilizeProgress] = useState(0);
  const gpsSamplesRef = useRef([]);

  // Saving & photo state
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState(null);

  // Leaflet refs
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const targetMarkerRef = useRef(null);
  const neighborLayerRef = useRef(null);
  const userMarkerRef = useRef(null);
  const userCircleRef = useRef(null);
  const photoInputRef = useRef(null);

  const showToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  // 1. Sinkronisasi daftar titik real-time dari Firestore (termasuk titik tambahan baru 82+)
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'masterTitikPromo'),
      (snap) => {
        if (!snap.empty) {
          const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setTitikList(mergeTitikWithFirestore(remote));
        } else {
          setTitikList(defaultTitikPromoList);
        }
      },
      (err) => {
        console.warn('Gagal membaca masterTitikPromo:', err);
      }
    );
    return () => unsub();
  }, []);

  const selectedTitik = useMemo(
    () => titikList.find((t) => t.id === selectedId) || titikList[0],
    [titikList, selectedId]
  );

  const calibratedCount = useMemo(
    () => titikList.filter((t) => Boolean(t.calibratedAt)).length,
    [titikList]
  );

  // Muat draft ketika berpindah titik (kecuali sedang mode tambah titik baru)
  useEffect(() => {
    if (isNewPointMode || !selectedTitik) return;
    setDraftLat(selectedTitik.lat);
    setDraftLng(selectedTitik.lng);
    setDraftNama(selectedTitik.nama || `Stand ${String(selectedTitik.nomor).padStart(2, '0')}`);
    setDraftPatokan(selectedTitik.patokan || selectedTitik.keterangan || '');
    setDraftZona(selectedTitik.zona || '');
    setHasUnsavedMove(false);
  }, [selectedTitik?.id, isNewPointMode]);

  // 2. Live GPS Watcher (High Accuracy untuk HP di lapangan)
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsError('Browser HP tidak mendukung GPS.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const sample = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
          ts: Date.now()
        };
        setUserGps(sample);
        setGpsError('');
        if (gpsSamplesRef.current) {
          gpsSamplesRef.current.push(sample);
          if (gpsSamplesRef.current.length > 20) gpsSamplesRef.current.shift();
        }
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Izin lokasi ditolak. Aktifkan Lokasi/GPS di browser HP.'
            : 'Mencari sinyal GPS...'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1500,
        timeout: 15000
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // 3. Inisialisasi Peta Leaflet (ringan & responsif sentuhan HP)
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [draftLat || PROMO_MAP_CENTER[0], draftLng || PROMO_MAP_CENTER[1]],
      zoom: 19,
      maxZoom: 21,
      minZoom: 15,
      zoomControl: false
    });

    tileLayerRef.current = L.tileLayer(GOOGLE_SATELLITE_URL, {
      maxZoom: 21,
      maxNativeZoom: 20,
      attribution: '&copy; Google'
    }).addTo(map);

    neighborLayerRef.current = L.layerGroup().addTo(map);

    // Tap di peta untuk geser titik dengan cepat
    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      setDraftLat(Number(lat.toFixed(7)));
      setDraftLng(Number(lng.toFixed(7)));
      setHasUnsavedMove(true);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      targetMarkerRef.current = null;
      neighborLayerRef.current = null;
      userMarkerRef.current = null;
      userCircleRef.current = null;
    };
  }, []);

  // Switch tile layer Satelit <-> Peta Jalan
  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    tileLayerRef.current.setUrl(mapLayer === 'satellite' ? GOOGLE_SATELLITE_URL : GOOGLE_STREET_URL);
  }, [mapLayer]);

  // Update posisi pin biru (GPS HP Anda)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userGps) return;

    const userIcon = L.divIcon({
      className: 'tmr-gps-user-dot',
      html: `<div style="width:16px;height:16px;border-radius:999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.35);"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });

    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker([userGps.lat, userGps.lng], {
        icon: userIcon,
        interactive: false,
        zIndexOffset: 900
      }).addTo(map);
    } else {
      userMarkerRef.current.setLatLng([userGps.lat, userGps.lng]);
    }

    if (!userCircleRef.current) {
      userCircleRef.current = L.circle([userGps.lat, userGps.lng], {
        radius: Math.min(Math.max(userGps.accuracy || 5, 3), 40),
        color: '#3b82f6',
        weight: 1.5,
        fillColor: '#60a5fa',
        fillOpacity: 0.16,
        interactive: false
      }).addTo(map);
    } else {
      userCircleRef.current.setLatLng([userGps.lat, userGps.lng]);
      userCircleRef.current.setRadius(Math.min(Math.max(userGps.accuracy || 5, 3), 40));
    }
  }, [userGps]);

  // Update pin target (draggable) + titik tetangga sekitar (ringan!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !Number.isFinite(draftLat) || !Number.isFinite(draftLng)) return;

    const labelNum = isNewPointMode
      ? 'NEW'
      : String(selectedTitik?.nomor || '?');

    const targetIcon = L.divIcon({
      className: 'tmr-field-target-pin',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
          <div style="background:#059669;color:#ffffff;font-weight:900;font-size:12px;padding:4px 9px;border-radius:999px;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.45);white-space:nowrap;">
            📍 ${isNewPointMode ? 'TITIK BARU' : `Stand ${labelNum}`}
          </div>
          <div style="width:3px;height:10px;background:#059669;"></div>
          <div style="width:10px;height:10px;border-radius:999px;background:#10b981;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });

    if (!targetMarkerRef.current) {
      const m = L.marker([draftLat, draftLng], {
        icon: targetIcon,
        draggable: true,
        zIndexOffset: 1000
      }).addTo(map);

      m.on('dragend', () => {
        const pos = m.getLatLng();
        setDraftLat(Number(pos.lat.toFixed(7)));
        setDraftLng(Number(pos.lng.toFixed(7)));
        setHasUnsavedMove(true);
      });

      targetMarkerRef.current = m;
    } else {
      targetMarkerRef.current.setLatLng([draftLat, draftLng]);
      targetMarkerRef.current.setIcon(targetIcon);
    }

    // Render titik tetangga sekitar (maksimal radius 100m, atau semua jika toggle aktif)
    if (neighborLayerRef.current) {
      neighborLayerRef.current.clearLayers();
      titikList.forEach((t) => {
        if (!isNewPointMode && t.id === selectedTitik?.id) return;
        const dist = calcDistanceMeters(draftLat, draftLng, t.lat, t.lng);
        if (!showAllPins && dist > 100) return;

        const isDone = Boolean(t.calibratedAt);
        const bg = isDone ? '#0f766e' : '#334155';
        const icon = L.divIcon({
          className: 'tmr-neighbor-mini-pin',
          html: `<div style="width:24px;height:24px;border-radius:999px;background:${bg};color:#fff;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);">${t.nomor}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });

        const nm = L.marker([t.lat, t.lng], { icon, zIndexOffset: 200 });
        nm.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          setIsNewPointMode(false);
          setSelectedId(t.id);
          map.panTo([t.lat, t.lng], { animate: true });
        });
        nm.addTo(neighborLayerRef.current);
      });
    }
  }, [draftLat, draftLng, selectedTitik, isNewPointMode, titikList, showAllPins]);

  // Pan peta saat ganti stand
  const focusMapOn = (lat, lng, zoom = null) => {
    if (!mapRef.current || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (zoom) {
      mapRef.current.setView([lat, lng], zoom, { animate: true });
    } else {
      mapRef.current.panTo([lat, lng], { animate: true });
    }
  };

  // Aksi: Kunci pin di posisi GPS saat ini (instan)
  const handleSnapToMyGps = () => {
    if (!userGps) {
      showToast('Sinyal GPS belum didapat. Tunggu beberapa detik atau aktifkan GPS HP.', 'error');
      return;
    }
    const lat = Number(userGps.lat.toFixed(7));
    const lng = Number(userGps.lng.toFixed(7));
    setDraftLat(lat);
    setDraftLng(lng);
    setHasUnsavedMove(true);
    focusMapOn(lat, lng, 20);
    showToast(`Pin dikunci ke posisi GPS Anda (±${userGps.accuracy} m). Klik Simpan!`, 'success');
  };

  // Aksi: Stabilkan GPS 4 detik (ambil sampel paling akurat & rata-ratakan)
  const handleStabilizeGps = () => {
    if (!navigator.geolocation) {
      showToast('Browser tidak mendukung GPS.', 'error');
      return;
    }
    setIsStabilizing(true);
    setStabilizeProgress(10);
    const collected = [];
    if (userGps && Date.now() - userGps.ts < 3000) {
      collected.push(userGps);
    }

    const startTime = Date.now();
    const durationMs = 3600;
    const sampleWatcher = navigator.geolocation.watchPosition(
      (pos) => {
        collected.push({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy || 20
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );

    const progressTimer = setInterval(() => {
      const pct = Math.min(95, Math.round(((Date.now() - startTime) / durationMs) * 100));
      setStabilizeProgress(pct);
    }, 200);

    setTimeout(() => {
      navigator.geolocation.clearWatch(sampleWatcher);
      clearInterval(progressTimer);
      setIsStabilizing(false);
      setStabilizeProgress(0);

      if (collected.length === 0) {
        showToast('Gagal mengambil sampel GPS. Pastikan berada di area terbuka.', 'error');
        return;
      }

      // Ambil separuh sampel terbaik (akurasi terkecil)
      const sorted = [...collected].sort((a, b) => a.accuracy - b.accuracy);
      const best = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2)));
      const avgLat = best.reduce((s, p) => s + p.lat, 0) / best.length;
      const avgLng = best.reduce((s, p) => s + p.lng, 0) / best.length;
      const bestAcc = Math.round(best[0].accuracy);

      const finalLat = Number(avgLat.toFixed(7));
      const finalLng = Number(avgLng.toFixed(7));
      setDraftLat(finalLat);
      setDraftLng(finalLng);
      setHasUnsavedMove(true);
      focusMapOn(finalLat, finalLng, 20);
      showToast(`GPS stabil (${best.length} sampel terbaik, ±${bestAcc} m). Klik Simpan!`, 'success');
    }, durationMs);
  };

  // Aksi: Mulai mode tambah titik baru (Stand 82, 83, ...)
  const handleStartNewPoint = () => {
    const maxNomor = titikList.reduce((max, t) => Math.max(max, Number(t.nomor) || 0), 81);
    const nextNum = maxNomor + 1;
    const baseLat = userGps ? Number(userGps.lat.toFixed(7)) : draftLat;
    const baseLng = userGps ? Number(userGps.lng.toFixed(7)) : draftLng;

    setIsNewPointMode(true);
    setDraftNama(`Stand ${String(nextNum).padStart(2, '0')}`);
    setDraftPatokan('');
    setDraftZona('');
    setDraftLat(baseLat);
    setDraftLng(baseLng);
    setHasUnsavedMove(true);
    setShowDetailsPanel(true);
    focusMapOn(baseLat, baseLng, 20);
    showToast(`Mode Tambah Titik Baru: Stand ${nextNum}. Geser pin atau klik Simpan!`, 'success');
  };

  // Simpan titik (edit eksisting atau simpan titik baru)
  const handleSavePoint = async (goNext = false) => {
    setIsSaving(true);
    try {
      let targetId = selectedTitik?.id;
      let targetNomor = selectedTitik?.nomor;

      if (isNewPointMode) {
        const maxNomor = titikList.reduce((max, t) => Math.max(max, Number(t.nomor) || 0), 81);
        targetNomor = maxNomor + 1;
        targetId = `TP-${String(targetNomor).padStart(3, '0')}`;
      }

      const payload = {
        id: targetId,
        kode: targetId,
        nomor: targetNomor,
        nama: (draftNama || `Stand ${String(targetNomor).padStart(2, '0')}`).trim(),
        zona: draftZona.trim(),
        patokan: draftPatokan.trim(),
        keterangan: draftPatokan.trim(),
        lat: Number(draftLat),
        lng: Number(draftLng),
        gpsAccuracy: userGps?.accuracy ?? null,
        calibratedAt: new Date().toISOString(),
        isCustomPoint: isNewPointMode || Boolean(selectedTitik?.isCustomPoint),
        mapVersion: PROMO_MAP_VERSION
      };

      await setDoc(doc(db, 'masterTitikPromo', targetId), payload, { merge: true });
      setHasUnsavedMove(false);

      if (isNewPointMode) {
        setIsNewPointMode(false);
        setSelectedId(targetId);
        showToast(`Berhasil menambah titik baru: ${payload.nama}!`, 'success');
      } else {
        showToast(`${payload.nama} berhasil disimpan!`, 'success');
        if (goNext) {
          const idx = titikList.findIndex((t) => t.id === targetId);
          if (idx >= 0 && idx < titikList.length - 1) {
            const next = titikList[idx + 1];
            setSelectedId(next.id);
            focusMapOn(next.lat, next.lng);
          }
        }
      }
    } catch (err) {
      console.error('Gagal menyimpan titik lapangan:', err);
      showToast('Gagal menyimpan ke database. Periksa koneksi internet.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Upload foto patokan langsung dari kamera HP
  const handleCaptureFieldPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (isNewPointMode) {
      showToast('Simpan titik baru terlebih dahulu sebelum mengambil foto patokan.', 'error');
      return;
    }

    setIsUploadingPhoto(true);
    try {
      const dataUrl = await compressCameraPhoto(file, 900, 0.72);
      const photoRef = doc(db, 'titikPromoPhotos', selectedTitik.id);
      const existingSnap = await getDoc(photoRef);
      const prevPhotos = existingSnap.exists() && Array.isArray(existingSnap.data().customPhotos)
        ? existingSnap.data().customPhotos
        : [];
      // Normalisasi format lama jika sempat tersimpan sebagai string polos, lalu tambah objek standar { id, dataUrl, uploadedAt }
      const normalizedPrev = prevPhotos
        .map((item, idx) =>
          typeof item === 'string'
            ? { id: `photo-legacy-${idx}-${Date.now()}`, dataUrl: item, uploadedAt: new Date().toISOString() }
            : item
        )
        .filter((item) => item && item.dataUrl);

      const newPhotoItem = {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        dataUrl,
        uploadedAt: new Date().toISOString()
      };
      const updatedPhotos = [...normalizedPrev, newPhotoItem].slice(-5);

      await setDoc(
        photoRef,
        {
          customPhotos: updatedPhotos,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );

      await setDoc(
        doc(db, 'masterTitikPromo', selectedTitik.id),
        {
          customPhotoCount: updatedPhotos.length,
          mapVersion: PROMO_MAP_VERSION
        },
        { merge: true }
      );

      showToast(`Foto patokan ${selectedTitik.nama} tersimpan!`, 'success');
    } catch (err) {
      console.error('Gagal upload foto patokan:', err);
      showToast('Gagal menyimpan foto patokan.', 'error');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Salin link lokasi ringan untuk dikirim ke PIC Promo (hanya stand ini + kiri kanannya)
  const handleCopyPicLink = async () => {
    if (isNewPointMode || !selectedTitik) {
      showToast('Simpan titik terlebih dahulu sebelum menyalin link PIC.', 'error');
      return;
    }
    const url = `${window.location.origin}/lokasi-promo?titik=${encodeURIComponent(selectedTitik.id)}&date=${getTodayYMD()}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      showToast(`Link lokasi ${selectedTitik.nama} untuk PIC tersalin!`, 'success');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt('Salin link lokasi PIC Promo berikut:', url);
    }
  };

  const handleSelectPrevNext = (delta) => {
    setIsNewPointMode(false);
    const idx = titikList.findIndex((t) => t.id === selectedId);
    if (idx < 0) return;
    const nextIdx = Math.max(0, Math.min(titikList.length - 1, idx + delta));
    const next = titikList[nextIdx];
    setSelectedId(next.id);
    focusMapOn(next.lat, next.lng);
  };

  const accBadge = useMemo(() => {
    if (!userGps) return { text: gpsError || 'Mencari GPS...', cls: 'bg-slate-800 text-slate-200 border-slate-600' };
    const a = userGps.accuracy;
    if (a <= 5) return { text: `GPS ±${a}m (Sangat Akurat)`, cls: 'bg-emerald-600 text-white border-emerald-400' };
    if (a <= 12) return { text: `GPS ±${a}m (Cukup Baik)`, cls: 'bg-amber-500 text-slate-950 border-amber-300' };
    return { text: `GPS ±${a}m (Lemah)`, cls: 'bg-rose-600 text-white border-rose-400' };
  }, [userGps, gpsError]);

  const distanceToPin = useMemo(() => {
    if (!userGps || !Number.isFinite(draftLat) || !Number.isFinite(draftLng)) return null;
    return Math.round(calcDistanceMeters(userGps.lat, userGps.lng, draftLat, draftLng));
  }, [userGps, draftLat, draftLng]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col overflow-hidden select-none">
      {/* Input kamera tersembunyi untuk foto patokan lapangan */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleCaptureFieldPhoto}
        className="hidden"
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[1200] px-4 py-2.5 rounded-2xl shadow-xl text-xs font-black flex items-center gap-2 max-w-[90vw] ${
            toast.type === 'error' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
          }`}
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Top Compact Mobile Header */}
      <div className="bg-slate-900 text-white px-3 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0"
            title="Tutup Mapping Lapangan"
          >
            <X size={18} />
          </button>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black truncate flex items-center gap-1.5">
              <Crosshair size={15} className="text-emerald-400 shrink-0" />
              Mapping Lapangan (GPS HP)
            </div>
            <div className="text-[10px] font-bold text-slate-400">
              Terkalibrasi: <span className="text-emerald-400">{calibratedCount}</span> / {titikList.length} titik
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleStartNewPoint}
            className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1 shadow-sm"
          >
            <Plus size={14} /> Titik Baru
          </button>
          <button
            type="button"
            onClick={() => setMapLayer((l) => (l === 'satellite' ? 'street' : 'satellite'))}
            className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1"
            title="Ganti tampilan Satelit / Peta Jalan"
          >
            <Layers size={14} /> {mapLayer === 'satellite' ? 'Satelit' : 'Peta'}
          </button>
        </div>
      </div>

      {/* Bar Pemilih Stand Cepat (Prev / Select / Next) */}
      <div className="bg-slate-900/95 px-3 py-2 border-b border-slate-800 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => handleSelectPrevNext(-1)}
          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white shrink-0"
          title="Stand Sebelumnya"
        >
          <ChevronLeft size={18} />
        </button>

        {isNewPointMode ? (
          <div className="flex-1 bg-emerald-950/80 border border-emerald-500 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-xs font-black text-emerald-300 truncate">+ MODE TAMBAH: {draftNama}</span>
            <button
              type="button"
              onClick={() => setIsNewPointMode(false)}
              className="text-[10px] font-black text-rose-300 underline shrink-0"
            >
              Batal
            </button>
          </div>
        ) : (
          <select
            value={selectedId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedId(id);
              const found = titikList.find((t) => t.id === id);
              if (found) focusMapOn(found.lat, found.lng);
            }}
            className="flex-1 bg-slate-800 text-white text-xs sm:text-sm font-black px-3 py-2 rounded-xl border border-slate-700 outline-none focus:border-emerald-500"
          >
            {titikList.map((t) => (
              <option key={t.id} value={t.id}>
                {t.calibratedAt ? '✅ ' : '⚪ '}
                {t.nama} ({t.kode}) {t.isCustomPoint ? '[Baru]' : ''}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => handleSelectPrevNext(1)}
          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white shrink-0"
          title="Stand Berikutnya"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Area Peta Full-Screen Interaktif */}
      <div className="relative flex-1 min-h-0">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {/* Overlay Status GPS & Tips Geser */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-[450] flex flex-wrap items-center justify-between gap-2">
          <div className={`px-3 py-1.5 rounded-full border text-[11px] font-black shadow-md flex items-center gap-1.5 ${accBadge.cls}`}>
            <Navigation size={12} />
            <span>{accBadge.text}</span>
            {distanceToPin !== null && (
              <span className="opacity-90">&bull; Jarak ke pin: {distanceToPin}m</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAllPins((v) => !v)}
            className="pointer-events-auto px-2.5 py-1.5 rounded-full bg-slate-900/85 text-white border border-slate-700 text-[10px] font-extrabold shadow-md"
          >
            {showAllPins ? 'Tampil: Semua Titik' : 'Ringan: Titik Sekitar'}
          </button>
        </div>

        {/* Tombol Floating Fokus ke Lokasi Saya */}
        <div className="absolute right-3 bottom-3 z-[450] flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              if (userGps) focusMapOn(userGps.lat, userGps.lng, 20);
              else showToast('Menunggu sinyal GPS HP...', 'error');
            }}
            className="w-11 h-11 rounded-2xl bg-white text-blue-600 shadow-lg border border-slate-200 flex items-center justify-center active:scale-95"
            title="Pusatkan ke Posisi Saya"
          >
            <Crosshair size={20} />
          </button>
          <button
            type="button"
            onClick={() => focusMapOn(draftLat, draftLng, 20)}
            className="w-11 h-11 rounded-2xl bg-emerald-600 text-white shadow-lg border border-emerald-400 flex items-center justify-center active:scale-95"
            title="Pusatkan ke Pin Stand"
          >
            <MapPin size={20} />
          </button>
        </div>

        {/* Hint bar kecil di bawah peta */}
        <div className="pointer-events-none absolute left-3 bottom-3 z-[450] bg-slate-900/80 text-slate-200 px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1">
          <Move size={11} className="text-emerald-400" />
          Tap peta / seret pin hijau untuk geser halus
        </div>
      </div>

      {/* Bottom Control Sheet (Mobile One-Hand Friendly) */}
      <div className="bg-white border-t border-slate-200 px-3.5 py-3 space-y-2.5 shrink-0 max-h-[48vh] overflow-y-auto">
        {/* Baris 1: Tombol Kunci GPS + Stabilizer + Foto Patokan */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleSnapToMyGps}
            disabled={isStabilizing}
            className="py-2.5 px-2 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-black text-[11px] flex items-center justify-center gap-1 shadow-sm"
          >
            <Crosshair size={14} /> Posisi Saya
          </button>

          <button
            type="button"
            onClick={handleStabilizeGps}
            disabled={isStabilizing}
            className="py-2.5 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-black text-[11px] flex items-center justify-center gap-1 shadow-sm"
          >
            {isStabilizing ? (
              <>
                <Loader2 size={14} className="animate-spin" /> {stabilizeProgress}%
              </>
            ) : (
              <>
                <Sparkles size={14} /> Stabil 4 dtk
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            disabled={isUploadingPhoto || isNewPointMode}
            className="py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-black text-[11px] flex items-center justify-center gap-1 shadow-sm"
          >
            {isUploadingPhoto ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
            Foto Patokan
          </button>
        </div>

        {/* Toggle Detail Nama & Patokan (ringkas agar peta tetap lega) */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setShowDetailsPanel((v) => !v)}
            className="font-extrabold text-emerald-700 underline"
          >
            {showDetailsPanel ? 'Sembunyikan Nama & Patokan ▲' : 'Isi / Edit Nama & Patokan Lapangan ▼'}
          </button>

          {!isNewPointMode && (
            <button
              type="button"
              onClick={handleCopyPicLink}
              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-black flex items-center gap-1"
            >
              {copiedLink ? <Check size={12} /> : <Copy size={12} />}
              {copiedLink ? 'Tersalin!' : 'Link PIC'}
            </button>
          )}
        </div>

        {/* Form Nama & Patokan (opsional / otomatis terbuka saat Tambah Titik Baru) */}
        {showDetailsPanel && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
            <div>
              <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-0.5">
                Nama Titik / Stand
              </label>
              <input
                type="text"
                value={draftNama}
                onChange={(e) => {
                  setDraftNama(e.target.value);
                  setHasUnsavedMove(true);
                }}
                placeholder="Contoh: Stand 12"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-0.5">
                Catatan Patokan untuk PIC
              </label>
              <input
                type="text"
                value={draftPatokan}
                onChange={(e) => {
                  setDraftPatokan(e.target.value);
                  setHasUnsavedMove(true);
                }}
                placeholder="Contoh: Depan pos keamanan / pohon beringin"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="sm:col-span-2 text-[10px] font-mono text-slate-500 flex items-center justify-between">
              <span>Lat: {Number(draftLat).toFixed(6)}</span>
              <span>Lng: {Number(draftLng).toFixed(6)}</span>
            </div>
          </div>
        )}

        {/* Baris 2: Simpan Titik & Simpan Lanjut */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleSavePoint(false)}
            disabled={isSaving}
            className={`py-3 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all ${
              hasUnsavedMove
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900'
            }`}
          >
            {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {isNewPointMode ? 'Simpan Titik Baru' : 'Simpan Posisi'}
          </button>

          {!isNewPointMode ? (
            <button
              type="button"
              onClick={() => handleSavePoint(true)}
              disabled={isSaving}
              className="py-3 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-sm"
            >
              Simpan &amp; Lanjut <ChevronRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsNewPointMode(false)}
              className="py-3 px-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-black text-xs flex items-center justify-center"
            >
              Batal Tambah
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
