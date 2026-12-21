import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Camera,
  Compass,
  MapPin,
  Navigation,
  Sparkles,
  Eye,
  EyeOff,
  Sliders,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Target,
  Calendar as CalendarIcon,
  Layers,
  X,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Info,
  Volume2
} from 'lucide-react';
import { db } from './firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  defaultTitikPromoList,
  promoMapLandmarks,
  mergeTitikWithFirestore,
  PROMO_MAP_CENTER
} from './data/defaultTitikPromo';
import {
  normalizeDateToYMD,
  formatShortDate,
  extractPromoDates,
  formatDatesSummary,
  formatPromoDisplayName,
  getPromoTitikAllocations,
  getAllocationEffectiveDates,
  getPromoMaxRequestedTitikQty
} from './utils/promoDateHelper';

// Foto simulasi tenda AI bawaan (contoh uji coba langsung)
const BUILTIN_AI_TENT_PHOTOS = {
  'TP-001': '/stand-photos-ai/stand-01-ai.jpg',
  'TP-002': '/stand-photos-ai/stand-01-ai.jpg'
};

const getTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Hitung jarak Haversine dalam meter antara 2 titik GPS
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

// Hitung arah kompas (bearing 0..360°, 0 = Utara, 90 = Timur) dari titik 1 ke titik 2
const calcBearingDeg = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
};

// Selisih sudut terpendek dalam rentang -180..+180
const shortestAngleDiff = (targetDeg, currentDeg) => {
  let diff = ((targetDeg - currentDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
};

// Geser posisi GPS sejauh distMeters pada arah bearingDeg (untuk Mode Simulasi Jalan Virtual)
const moveLatLng = (lat, lng, bearingDeg, distMeters) => {
  const R = 6371000;
  const rad = (bearingDeg * Math.PI) / 180;
  const dLat = (distMeters * Math.cos(rad)) / R;
  const dLng = (distMeters * Math.sin(rad)) / (R * Math.cos((lat * Math.PI) / 180));
  return {
    lat: lat + (dLat * 180) / Math.PI,
    lng: lng + (dLng * 180) / Math.PI
  };
};

// Ikon Tenda 3D SVG yang tajam untuk overlay AR di atas video kamera
const TentSvgIcon = ({ color = '#0288D1', accent = '#e0f2fe', count = 1, size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className="drop-shadow-lg">
    {/* Bayangan tanah */}
    <ellipse cx="32" cy="54" rx="24" ry="5" fill="rgba(0,0,0,0.35)" />
    {/* Tiang tenda */}
    <rect x="11" y="29" width="3" height="23" rx="1.5" fill="#f8fafc" />
    <rect x="50" y="29" width="3" height="23" rx="1.5" fill="#f8fafc" />
    <rect x="30.5" y="31" width="3" height="20" rx="1.5" fill="rgba(255,255,255,0.45)" />
    {/* Ruang bawah tenda */}
    <path d="M14 31H50V50H14V31Z" fill="rgba(15,23,42,0.28)" />
    {/* Meja display kecil */}
    <rect x="21" y="42" width="22" height="8" rx="1.5" fill="#ffffff" fillOpacity="0.92" />
    <rect x="21" y="42" width="22" height="3" rx="1" fill={color} />
    {/* Atap piramida tenda sarnafil */}
    <path d="M32 8L6 26H58L32 8Z" fill="#ffffff" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M32 8L20 26H44L32 8Z" fill={accent} fillOpacity="0.65" />
    {/* Lis banner tenda */}
    <rect x="7" y="25" width="50" height="7" rx="2" fill={color} stroke="#ffffff" strokeWidth="1.5" />
    {count > 1 && (
      <g>
        <circle cx="53" cy="14" r="9" fill="#f59e0b" stroke="#ffffff" strokeWidth="2" />
        <text x="53" y="18" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="900">
          {count}x
        </text>
      </g>
    )}
  </svg>
);

export default function PublicPromoAR() {
  // Baca parameter URL (?stand=TP-009 atau ?stand=9, ?date=2026-12-25)
  const initialParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const rawStand = (params.get('stand') || '').trim();
    const rawDate = (params.get('date') || '').trim();
    const rawSim = params.get('sim');

    let standId = 'TP-001';
    if (rawStand) {
      if (/^TP-\d+$/i.test(rawStand)) {
        standId = rawStand.toUpperCase();
      } else if (/^\d+$/.test(rawStand)) {
        standId = `TP-${String(parseInt(rawStand, 10)).padStart(3, '0')}`;
      }
    }
    return {
      standId,
      date: rawDate ? normalizeDateToYMD(rawDate) : getTodayStr(),
      forceSim: rawSim === '1'
    };
  }, []);

  const [titikList, setTitikList] = useState(defaultTitikPromoList);
  const [placements, setPlacements] = useState([]);
  const [selectedDate, setSelectedDate] = useState(initialParams.date);
  const [targetStandId, setTargetStandId] = useState(initialParams.standId);
  const [inspectedStandId, setInspectedStandId] = useState(null);

  // Kamera Live Video State
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraStatus, setCameraStatus] = useState('idle'); // 'idle' | 'active' | 'denied' | 'unsupported'
  const [cameraError, setCameraError] = useState('');

  // GPS & Kompas vs Mode Simulasi Luar Ragunan
  const [isSimMode, setIsSimMode] = useState(true);
  const [gpsStatus, setGpsStatus] = useState('checking'); // 'checking' | 'near' | 'far' | 'error'
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [realPos, setRealPos] = useState(null);
  const [simPos, setSimPos] = useState(() => {
    const target = defaultTitikPromoList.find(t => t.id === initialParams.standId) || defaultTitikPromoList[0];
    // Berdiri virtual 15 meter di selatan stand tujuan menghadap ke utara (stand terlihat langsung di depan!)
    return moveLatLng(target.lat, target.lng, 180, 15);
  });

  // Orientasi Kompas (0..360°)
  const [heading, setHeading] = useState(0);
  const [hasLiveCompass, setHasLiveCompass] = useState(false);
  const [compassPermissionNeeded, setCompassPermissionNeeded] = useState(false);
  const headingRef = useRef(0);
  const dragStartRef = useRef(null);

  // Foto & Ghost Overlay AI Tenda
  const [photoCache, setPhotoCache] = useState({});
  const [loadingPhotoFor, setLoadingPhotoFor] = useState(null);
  const [photoTab, setPhotoTab] = useState('ai'); // 'ai' | 'real'
  const [ghostOverlayActive, setGhostOverlayActive] = useState(false);
  const [ghostOpacity, setGhostOpacity] = useState(0.45);
  const [showNeighbors, setShowNeighbors] = useState(true);
  const [showHelpBanner, setShowHelpBanner] = useState(true);
  const [autoArrivedStandId, setAutoArrivedStandId] = useState(null);

  // 1. Load 81 titik stand dari Firestore masterTitikPromo (public read) + fallback defaultTitikPromoList
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'masterTitikPromo'),
      (snap) => {
        if (!snap.empty) {
          const remote = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          setTitikList(mergeTitikWithFirestore(remote));
        } else {
          setTitikList(defaultTitikPromoList);
        }
      },
      () => {
        setTitikList(defaultTitikPromoList);
      }
    );
    return () => unsub();
  }, []);

  // 2. Load daftar penempatan promo publik aman dari /api/promo-ar
  useEffect(() => {
    let cancelled = false;
    const loadPlacements = async () => {
      try {
        const res = await fetch('/api/promo-ar');
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && json?.success && Array.isArray(json.data)) {
          setPlacements(json.data);
        }
      } catch (err) {
        console.warn('Info penempatan promo AR belum dimuat:', err);
      }
    };
    loadPlacements();
    return () => {
      cancelled = true;
    };
  }, []);

  // Mapping titikId -> promo mendatang & promo aktif di selectedDate
  const standPromoMap = useMemo(() => {
    const todayYMD = getTodayStr();
    const validIds = new Set(titikList.map(t => t.id));
    const map = {};

    placements.forEach((promo) => {
      const allocs = getPromoTitikAllocations(promo, validIds);
      if (allocs.length === 0) return;

      const upcomingDates = extractPromoDates(promo).filter(d => d >= todayYMD);
      if (upcomingDates.length === 0) return;

      const displayName = formatPromoDisplayName(promo.namaPerusahaan, promo.namaProduk);
      const totalRequestedQty = getPromoMaxRequestedTitikQty(promo, upcomingDates);

      allocs.forEach((alloc) => {
        const effDates = getAllocationEffectiveDates(alloc, upcomingDates);
        if (effDates.length === 0) return;

        const entry = {
          id: promo.id,
          brand: promo.namaPerusahaan || '',
          produk: promo.namaProduk || '',
          displayName,
          qty: alloc.qty,
          totalRequestedQty,
          dates: effDates,
          dateSummary: formatDatesSummary(effDates),
          isActiveOnSelectedDate: effDates.includes(selectedDate)
        };

        if (!map[alloc.titikId]) map[alloc.titikId] = [];
        map[alloc.titikId].push(entry);
      });
    });

    Object.values(map).forEach((arr) => {
      arr.sort((a, b) => (a.dates[0] || '').localeCompare(b.dates[0] || ''));
    });

    return map;
  }, [placements, titikList, selectedDate]);

  const targetStand = useMemo(
    () => titikList.find(t => t.id === targetStandId) || titikList[0],
    [titikList, targetStandId]
  );

  const inspectedStand = useMemo(
    () => (inspectedStandId ? titikList.find(t => t.id === inspectedStandId) : null),
    [titikList, inspectedStandId]
  );

  // Posisi aktif user (GPS asli jika mode GPS & tersedia, selain itu Simulasi TMR)
  const userPos = !isSimMode && realPos ? realPos : simPos;

  // 3. Mulai Kamera Live Video (belakang / environment)
  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('unsupported');
      setCameraError('Browser tidak mendukung kamera langsung. Menggunakan latar AR simulasi.');
      return;
    }
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraStatus('active');
      setCameraError('');
    } catch (err) {
      setCameraStatus('denied');
      setCameraError('Kamera tidak diizinkan / tidak tersedia di perangkat ini. Anda tetap bisa mencoba simulasi AR.');
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  // 4. Pantau GPS Asli (otomatis pilih GPS jika berada di area Ragunan < 900m, atau Simulasi jika jauh)
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setIsSimMode(true);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setGpsAccuracy(Math.round(accuracy || 0));
        setRealPos(prev => {
          if (!prev) return { lat: latitude, lng: longitude };
          // Exponential smoothing agar posisi AR tidak melompat-lompat
          const alpha = 0.28;
          return {
            lat: prev.lat + alpha * (latitude - prev.lat),
            lng: prev.lng + alpha * (longitude - prev.lng)
          };
        });

        const distToTMR = calcDistanceMeters(latitude, longitude, PROMO_MAP_CENTER[0], PROMO_MAP_CENTER[1]);
        if (distToTMR <= 900) {
          setGpsStatus('near');
          if (!initialParams.forceSim) {
            setIsSimMode(false);
          }
        } else {
          setGpsStatus('far');
        }
      },
      () => {
        setGpsStatus('error');
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [initialParams.forceSim]);

  // 5. Sensor Kompas HP (Android + iOS)
  const enableCompassSensor = async () => {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const resp = await DeviceOrientationEvent.requestPermission();
        if (resp !== 'granted') return;
      } catch {
        return;
      }
    }
    setCompassPermissionNeeded(false);
    setHasLiveCompass(true);
  };

  useEffect(() => {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      setCompassPermissionNeeded(true);
      return;
    }

    const handleOrientation = (e) => {
      let compassDeg = null;
      if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
        compassDeg = e.webkitCompassHeading;
      } else if (typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
        compassDeg = (360 - e.alpha) % 360;
      }
      if (compassDeg !== null) {
        setHasLiveCompass(true);
        const diff = shortestAngleDiff(compassDeg, headingRef.current);
        const smoothed = (headingRef.current + diff * 0.22 + 360) % 360;
        headingRef.current = smoothed;
        setHeading(smoothed);
      }
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, []);

  // Sinkronkan posisi simulasi ketika target stand diubah saat Mode Simulasi
  const teleportNearStand = (stand, distMeters = 15) => {
    if (!stand) return;
    const newPos = moveLatLng(stand.lat, stand.lng, 180, distMeters);
    setSimPos(newPos);
    const b = calcBearingDeg(newPos.lat, newPos.lng, stand.lat, stand.lng);
    headingRef.current = b;
    setHeading(b);
  };

  // Fetch foto kustom & foto simulasi tenda AI secara on-demand untuk stand yang sedang ditinjau / dituju
  const loadStandPhotosOnDemand = async (standId) => {
    if (!standId || photoCache[standId]) return;
    setLoadingPhotoFor(standId);
    try {
      const res = await fetch(`/api/promo-ar?photoTitikId=${encodeURIComponent(standId)}`);
      if (res.ok) {
        const json = await res.json();
        setPhotoCache(prev => ({ ...prev, [standId]: json }));
      }
    } catch {
      // Fallback ke foto statis bawaan
    } finally {
      setLoadingPhotoFor(null);
    }
  };

  useEffect(() => {
    if (targetStandId) loadStandPhotosOnDemand(targetStandId);
  }, [targetStandId]);

  useEffect(() => {
    if (inspectedStandId) loadStandPhotosOnDemand(inspectedStandId);
  }, [inspectedStandId]);

  // Daftar foto (Simulasi Tenda AI + Foto Lapangan Asli) untuk stand tertentu
  const getPhotosForStand = (stand) => {
    if (!stand) return { aiPhoto: null, realPhotos: [] };
    const cached = photoCache[stand.id];
    const aiPhoto = cached?.aiTentPhoto || BUILTIN_AI_TENT_PHOTOS[stand.id] || null;
    const removed = Array.isArray(cached?.removedDefaultPhotos) ? cached.removedDefaultPhotos : [];
    const defaultPhotos = (stand.photos || []).filter(p => !removed.includes(p));
    const customPhotos = (cached?.customPhotos || [])
      .map((c) => (typeof c === 'string' ? c : (c?.dataUrl || c?.src || c?.url || '')))
      .filter(Boolean);
    return {
      aiPhoto,
      realPhotos: [...defaultPhotos, ...customPhotos]
    };
  };

  // Hitung jarak & sudut proyeksi AR untuk seluruh stand sekitar
  const arStands = useMemo(() => {
    if (!userPos) return [];
    const FOV = 68; // Field of view kamera horizontal ~68°

    return titikList
      .map((stand) => {
        const distance = calcDistanceMeters(userPos.lat, userPos.lng, stand.lat, stand.lng);
        const bearing = calcBearingDeg(userPos.lat, userPos.lng, stand.lat, stand.lng);
        const relAngle = shortestAngleDiff(bearing, heading);
        const isTarget = stand.id === targetStandId;
        const promos = standPromoMap[stand.id] || [];
        const activePromo = promos.find(p => p.isActiveOnSelectedDate) || promos[0] || null;

        // Posisi horizontal di viewport (50% = tengah layar)
        const xPercent = 50 + (relAngle / (FOV / 2)) * 50;
        // Perspektif kedalaman vertikal: makin jauh makin mendekati garis cakrawala (~38%), makin dekat makin ke bawah (~60%)
        const clampedDist = Math.min(60, Math.max(3, distance));
        const yPercent = 60 - ((clampedDist - 3) / 57) * 24;
        const scale = Math.max(0.62, Math.min(1.18, 1.18 - (clampedDist / 65) * 0.52));
        const inView = Math.abs(relAngle) <= FOV / 2 + 12;

        return {
          stand,
          distance,
          bearing,
          relAngle,
          isTarget,
          promos,
          activePromo,
          xPercent,
          yPercent,
          scale,
          inView
        };
      })
      .filter((item) => item.isTarget || (showNeighbors && item.distance <= 55))
      .sort((a, b) => b.distance - a.distance); // Render yang jauh dulu agar stand terdekat di depan
  }, [titikList, userPos, heading, targetStandId, standPromoMap, showNeighbors]);

  const targetAR = useMemo(
    () => arStands.find(a => a.isTarget) || null,
    [arStands]
  );

  // Proximity Auto-Trigger: begitu masuk radius <= 11 meter dari stand tujuan, tampilkan kartu foto otomatis 1x
  useEffect(() => {
    if (targetAR && targetAR.distance <= 11 && autoArrivedStandId !== targetAR.stand.id) {
      setAutoArrivedStandId(targetAR.stand.id);
      setInspectedStandId(targetAR.stand.id);
      const { aiPhoto } = getPhotosForStand(targetAR.stand);
      setPhotoTab(aiPhoto ? 'ai' : 'real');
    }
  }, [targetAR?.distance, targetAR?.stand?.id, autoArrivedStandId, photoCache]);

  // Drag layar horizontal untuk memutar arah pandang (sangat enak untuk tes di PC & HP)
  const handlePointerDown = (e) => {
    dragStartRef.current = { x: e.clientX, startHeading: headingRef.current };
  };
  const handlePointerMove = (e) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const next = (dragStartRef.current.startHeading - dx * 0.35 + 360) % 360;
    headingRef.current = next;
    setHeading(next);
  };
  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  // Active photo untuk Ghost Overlay di atas kamera live
  const overlayStand = inspectedStand || targetStand;
  const overlayPhotoSet = getPhotosForStand(overlayStand);
  const activeOverlayImg =
    photoTab === 'ai' && overlayPhotoSet.aiPhoto
      ? overlayPhotoSet.aiPhoto
      : overlayPhotoSet.realPhotos[0] || overlayPhotoSet.aiPhoto || null;

  return (
    <div className="fixed inset-0 bg-slate-950 text-white overflow-hidden select-none flex flex-col">
      {/* LAYER 1: LIVE VIDEO KAMERA (atau latar simulasi jika kamera tidak aktif) */}
      <div
        className="absolute inset-0 z-0 cursor-grab active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'}`}
        />

        {/* Fallback Latar AR Grid jika dibuka di PC tanpa webcam */}
        {cameraStatus !== 'active' && (
          <div className="absolute inset-0 bg-gradient-to-b from-slate-900 via-emerald-950/90 to-slate-950 flex flex-col items-center justify-center">
            <div
              className="absolute inset-0 opacity-25"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(56,189,248,0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.25) 1px, transparent 1px)',
                backgroundSize: '44px 44px'
              }}
            />
            {/* Garis cakrawala */}
            <div className="absolute left-0 right-0 top-[42%] h-px bg-cyan-400/35" />
          </div>
        )}

        {/* LAYER 2: GHOST OVERLAY FOTO TENDA AI / LOKASI DI ATAS KAMERA LIVE */}
        {ghostOverlayActive && activeOverlayImg && (
          <div className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center">
            <img
              src={activeOverlayImg}
              alt="Overlay Tenda AR"
              style={{ opacity: ghostOpacity }}
              className="w-full h-full object-cover transition-opacity duration-100"
            />
            <div className="absolute inset-4 border-2 border-dashed border-cyan-300/60 rounded-3xl pointer-events-none" />
          </div>
        )}

        {/* LAYER 3: FLOATING AR MARKER TENDA & NOMOR STAND */}
        <div className="absolute inset-0 z-20 pointer-events-none overflow-hidden">
          {arStands.map((item) => {
            if (!item.inView) return null;
            const isOccupied = !!item.activePromo;
            const isActiveOnDate = Boolean(item.activePromo?.isActiveOnSelectedDate);
            const tentColor = item.isTarget
              ? '#06b6d4'
              : isActiveOnDate
                ? '#e11d48'
                : isOccupied
                  ? '#0891b2'
                  : '#0284c7';
            const accentColor = item.isTarget
              ? '#cffafe'
              : isActiveOnDate
                ? '#ffe4e6'
                : '#e0f2fe';

            return (
              <button
                key={item.stand.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectedStandId(item.stand.id);
                  const photos = getPhotosForStand(item.stand);
                  setPhotoTab(photos.aiPhoto ? 'ai' : 'real');
                }}
                style={{
                  left: `${item.xPercent}%`,
                  top: `${item.yPercent}%`,
                  transform: `translate(-50%, -50%) scale(${item.scale})`,
                  zIndex: item.isTarget ? 45 : Math.max(10, Math.round(40 - item.distance / 2))
                }}
                className="absolute pointer-events-auto group flex flex-col items-center transition-all duration-100"
              >
                {/* Kartu Info Melayang di Atas Tenda */}
                <div
                  className={`px-2.5 py-1.5 rounded-2xl backdrop-blur-md border shadow-xl text-left mb-1 max-w-[190px] ${
                    item.isTarget
                      ? 'bg-cyan-950/90 border-cyan-300 ring-2 ring-cyan-400/60'
                      : isActiveOnDate
                        ? 'bg-rose-950/85 border-rose-300/80'
                        : isOccupied
                          ? 'bg-slate-900/85 border-cyan-400/70'
                          : 'bg-slate-900/75 border-sky-300/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-black tracking-wide text-white flex items-center gap-1">
                      {item.isTarget && <Target size={11} className="text-cyan-300 animate-pulse" />}
                      {item.stand.nama}
                    </span>
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-white/15 text-cyan-200">
                      {item.distance < 1000 ? `${Math.round(item.distance)}m` : `${(item.distance / 1000).toFixed(1)}km`}
                    </span>
                  </div>

                  {item.activePromo ? (
                    <div className="mt-0.5 space-y-0.5">
                      <p className="text-[10px] font-black text-amber-300 leading-tight truncate">
                        {item.activePromo.displayName}
                        {item.activePromo.qty > 1 ? ` (${item.activePromo.qty} Tenda)` : ''}
                      </p>
                      <p className="text-[9px] font-semibold text-slate-200 truncate">
                        📅 {item.activePromo.dateSummary}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[10px] font-bold text-emerald-300 mt-0.5">
                      ● Tersedia (Kosong)
                    </p>
                  )}
                </div>

                {/* Visual Tenda 3D SVG + Nomor Stand */}
                <div className="relative flex flex-col items-center">
                  <TentSvgIcon
                    color={tentColor}
                    accent={accentColor}
                    count={item.activePromo?.qty || 1}
                    size={item.isTarget ? 54 : 42}
                  />
                  <span
                    className={`-mt-2 px-2 py-0.5 rounded-full text-[10px] font-black border border-white shadow-md ${
                      item.isTarget ? 'bg-cyan-500 text-slate-950' : isActiveOnDate ? 'bg-rose-600 text-white' : 'bg-sky-600 text-white'
                    }`}
                  >
                    #{item.stand.nomor}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* PANAH PENUNJUK ARAH JIKA STAND TUJUAN DI LUAR LAYAR KAMERA */}
        {targetAR && !targetAR.inView && (
          <div
            className={`absolute top-1/2 -translate-y-1/2 z-30 pointer-events-none ${
              targetAR.relAngle < 0 ? 'left-3' : 'right-3'
            }`}
          >
            <div className="bg-cyan-600/95 backdrop-blur-md border-2 border-cyan-200 px-3 py-2 rounded-2xl shadow-2xl flex items-center gap-2 animate-pulse">
              {targetAR.relAngle < 0 && <ChevronLeft size={20} className="text-white" />}
              <div className="text-xs font-black leading-tight">
                <div>{targetAR.stand.nama}</div>
                <div className="text-[10px] text-cyan-100">
                  {targetAR.relAngle < 0 ? 'Putar Kiri' : 'Putar Kanan'} ({Math.round(Math.abs(targetAR.relAngle))}°) &bull; {Math.round(targetAR.distance)}m
                </div>
              </div>
              {targetAR.relAngle >= 0 && <ChevronRight size={20} className="text-white" />}
            </div>
          </div>
        )}
      </div>

      {/* LAYER 4: TOP HUD BAR */}
      <header className="relative z-40 p-3 bg-gradient-to-b from-slate-950/90 via-slate-950/65 to-transparent space-y-2 pointer-events-auto">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-cyan-300">
              <Sparkles size={17} />
            </div>
            <div>
              <h1 className="text-xs sm:text-sm font-black tracking-tight flex items-center gap-1.5">
                AR Lokasi Stand Promo TMR
                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-cyan-500/25 border border-cyan-400/50 text-cyan-200">
                  Beta Uji Coba
                </span>
              </h1>
              <p className="text-[10px] text-slate-300 font-medium">
                {isSimMode
                  ? 'Mode Simulasi Lapangan TMR (bisa dites dari luar Ragunan)'
                  : `GPS Live Aktif${gpsAccuracy ? ` (±${gpsAccuracy}m)` : ''}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Switch GPS Asli vs Mode Simulasi */}
            <button
              type="button"
              onClick={() => {
                if (isSimMode && gpsStatus === 'far') {
                  alert('GPS Anda saat ini terdeteksi jauh dari area Taman Margasatwa Ragunan (> 900m). Mode Simulasi tetap disarankan untuk uji coba di luar Ragunan.');
                  setIsSimMode(false);
                } else {
                  setIsSimMode(prev => !prev);
                }
              }}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-black border transition-all ${
                isSimMode
                  ? 'bg-amber-500/90 text-slate-950 border-amber-300'
                  : 'bg-emerald-600/90 text-white border-emerald-300'
              }`}
            >
              {isSimMode ? '🎮 Simulasi TMR' : '📡 GPS Asli'}
            </button>

            <button
              type="button"
              onClick={() => setShowNeighbors(prev => !prev)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border ${
                showNeighbors
                  ? 'bg-white/15 text-white border-white/30'
                  : 'bg-slate-900/70 text-slate-400 border-slate-700'
              }`}
              title="Tampilkan / sembunyikan stand sebelahnya"
            >
              {showNeighbors ? '👀 Stand Sebelah: ON' : 'Stand Sebelah: OFF'}
            </button>

            {cameraStatus !== 'active' && (
              <button
                type="button"
                onClick={startCamera}
                className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-sky-600 hover:bg-sky-500 text-white border border-sky-300 flex items-center gap-1"
              >
                <Camera size={12} /> Nyalakan Kamera
              </button>
            )}

            {compassPermissionNeeded && (
              <button
                type="button"
                onClick={enableCompassSensor}
                className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-violet-600 text-white border border-violet-300 flex items-center gap-1"
              >
                <Compass size={12} /> Izin Kompas iPhone
              </button>
            )}
          </div>
        </div>

        {/* Selector Stand Tujuan + Tanggal + Mini Radar */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            <select
              value={targetStandId}
              onChange={(e) => {
                const nextId = e.target.value;
                setTargetStandId(nextId);
                setInspectedStandId(null);
                setAutoArrivedStandId(null);
                const found = titikList.find(t => t.id === nextId);
                if (isSimMode && found) {
                  teleportNearStand(found, 15);
                }
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900/85 border border-cyan-400/50 text-xs font-black text-white outline-none max-w-[230px]"
            >
              {titikList.map((t) => {
                const p = (standPromoMap[t.id] || [])[0];
                return (
                  <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                    {t.nama} ({t.kode}){p ? ` — ${p.displayName}` : ' — Kosong'}
                  </option>
                );
              })}
            </select>

            <div className="flex items-center gap-1.5 bg-slate-900/85 border border-slate-600 px-2.5 py-1.5 rounded-xl">
              <CalendarIcon size={12} className="text-cyan-300" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(normalizeDateToYMD(e.target.value))}
                className="bg-transparent text-xs font-bold text-white outline-none"
              />
            </div>

            {targetStand && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${targetStand.lat},${targetStand.lng}&travelmode=walking`}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 border border-emerald-300/60"
              >
                <Navigation size={11} /> Google Maps
              </a>
            )}
          </div>

          {/* MINI RADAR SUDUT KANAN ATAS */}
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-slate-950/85 border-2 border-cyan-400/50 relative shrink-0 overflow-hidden shadow-xl">
            <svg viewBox="-50 -50 100 100" className="w-full h-full">
              <circle cx="0" cy="0" r="46" fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="1" />
              <circle cx="0" cy="0" r="26" fill="none" stroke="rgba(56,189,248,0.18)" strokeWidth="1" />
              {/* Kerucut arah kamera (FOV) */}
              <path d="M0 0 L-24 -42 A48 48 0 0 1 24 -42 Z" fill="rgba(6,182,212,0.22)" />
              {/* Titik stand sekitar pada radar (relatif terhadap arah pandang) */}
              {arStands.map((item) => {
                const rad = (item.relAngle * Math.PI) / 180;
                const rNorm = Math.min(42, (item.distance / 55) * 42);
                const rx = Math.sin(rad) * rNorm;
                const ry = -Math.cos(rad) * rNorm;
                const dotColor = item.isTarget
                  ? '#22d3ee'
                  : item.activePromo
                    ? '#f43f5e'
                    : '#38bdf8';
                return (
                  <circle
                    key={item.stand.id}
                    cx={rx}
                    cy={ry}
                    r={item.isTarget ? 4.5 : 2.5}
                    fill={dotColor}
                    stroke="#ffffff"
                    strokeWidth={item.isTarget ? 1.2 : 0.4}
                  />
                );
              })}
              {/* Posisi User di tengah radar */}
              <circle cx="0" cy="0" r="3.5" fill="#10b981" stroke="#ffffff" strokeWidth="1.2" />
            </svg>
            <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-black text-cyan-200 bg-slate-950/70 px-1 rounded">
              {Math.round(heading)}°
            </span>
          </div>
        </div>

        {/* Info singkat mode simulasi */}
        {showHelpBanner && isSimMode && (
          <div className="bg-amber-500/20 border border-amber-300/50 backdrop-blur-md rounded-2xl px-3 py-2 text-[11px] text-amber-100 flex items-center justify-between gap-2">
            <span>
              <b>Tips Uji Coba dari Rumah:</b> Geser layar kiri/kanan untuk melihat stand sekitar, klik <b>Dekati Stand</b> untuk memunculkan otomatis <b>Foto Simulasi Tenda AI</b> &amp; tes <b>Overlay Transparan</b> di kamera!
            </span>
            <button
              type="button"
              onClick={() => setShowHelpBanner(false)}
              className="p-1 hover:bg-white/10 rounded-lg shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        )}
      </header>

      {/* SPACER */}
      <div className="flex-1 pointer-events-none" />

      {/* LAYER 5: KONTROL GHOST OVERLAY TRANSPARAN (JIKA AKTIF) */}
      {ghostOverlayActive && (
        <div className="relative z-40 mx-3 mb-2 bg-slate-950/90 backdrop-blur-md border border-cyan-400/60 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 pointer-events-auto shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-bold text-cyan-200">
            <Sliders size={14} />
            <span>Transparansi Overlay ({Math.round(ghostOpacity * 100)}%):</span>
            <input
              type="range"
              min="0.15"
              max="0.85"
              step="0.05"
              value={ghostOpacity}
              onChange={(e) => setGhostOpacity(parseFloat(e.target.value))}
              className="w-28 sm:w-40 accent-cyan-400 cursor-pointer"
            />
          </div>
          <button
            type="button"
            onClick={() => setGhostOverlayActive(false)}
            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-[11px] font-black flex items-center gap-1"
          >
            <EyeOff size={12} /> Tutup Overlay
          </button>
        </div>
      )}

      {/* LAYER 6: KARTU DETAIL STAND & FOTO SIMULASI TENDA AI (MUNCUL SAAT DIKLIK ATAU SUDAH DEKAT < 11m) */}
      {inspectedStand && (() => {
        const { aiPhoto, realPhotos } = getPhotosForStand(inspectedStand);
        const standPromos = standPromoMap[inspectedStand.id] || [];
        const currentPhotoUrl = photoTab === 'ai' && aiPhoto ? aiPhoto : realPhotos[0] || aiPhoto || null;

        return (
          <div className="relative z-40 mx-3 mb-2 bg-slate-900/95 backdrop-blur-xl border border-cyan-400/50 rounded-3xl p-3.5 shadow-2xl pointer-events-auto max-h-[54vh] overflow-y-auto animate-in slide-in-from-bottom-4 duration-200">
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-cyan-500/25 border border-cyan-400/50 text-cyan-200">
                    {inspectedStand.kode}
                  </span>
                  <h2 className="text-sm font-black text-white">{inspectedStand.nama}</h2>
                  {targetAR && targetAR.stand.id === inspectedStand.id && targetAR.distance <= 12 && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400 text-emerald-200 flex items-center gap-1">
                      <CheckCircle2 size={10} /> Tiba di Area Titik!
                    </span>
                  )}
                </div>
                {standPromos.length > 0 ? (
                  <div className="mt-1 space-y-0.5">
                    {standPromos.map((p, idx) => (
                      <p key={idx} className="text-[11px] font-bold text-amber-300 leading-snug">
                        ⛺ {p.displayName} {p.qty > 1 ? `(${p.qty} Tenda)` : ''} &bull; <span className="text-cyan-200">{p.dateSummary}</span>
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] font-semibold text-emerald-300 mt-0.5">
                    Titik ini masih tersedia (kosong) untuk jadwal mendatang.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setInspectedStandId(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200"
              >
                <X size={16} />
              </button>
            </div>

            {/* Tab Foto Simulasi Tenda AI vs Foto Asli Lapangan */}
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPhotoTab('ai')}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-black flex items-center gap-1 border ${
                    photoTab === 'ai'
                      ? 'bg-violet-600 text-white border-violet-300'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  <Sparkles size={11} /> Simulasi Tenda AI {aiPhoto ? '✓' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoTab('real')}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border ${
                    photoTab === 'real'
                      ? 'bg-sky-600 text-white border-sky-300'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  📷 Foto Lapangan ({realPhotos.length})
                </button>
              </div>

              {currentPhotoUrl && (
                <button
                  type="button"
                  onClick={() => setGhostOverlayActive(prev => !prev)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-black flex items-center gap-1 border shadow-sm ${
                    ghostOverlayActive
                      ? 'bg-rose-600 text-white border-rose-300'
                      : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 border-cyan-200'
                  }`}
                >
                  <Eye size={12} /> {ghostOverlayActive ? 'Matikan Overlay' : 'Tempel Transparan di Kamera'}
                </button>
              )}
            </div>

            {/* Preview Gambar */}
            {loadingPhotoFor === inspectedStand.id ? (
              <div className="py-6 text-center text-xs text-cyan-200">Memuat foto lokasi...</div>
            ) : currentPhotoUrl ? (
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-slate-950 relative">
                <img
                  src={currentPhotoUrl}
                  alt={inspectedStand.nama}
                  className="w-full max-h-48 object-cover"
                />
                {photoTab === 'ai' && aiPhoto && (
                  <span className="absolute top-2 left-2 bg-violet-700/90 text-white text-[10px] font-black px-2 py-0.5 rounded-lg border border-violet-300/60 flex items-center gap-1">
                    <Sparkles size={10} /> Simulasi Tenda AI
                  </span>
                )}
              </div>
            ) : (
              <div className="py-5 px-3 rounded-2xl bg-slate-800/70 border border-slate-700 text-center text-xs text-slate-300">
                Belum ada {photoTab === 'ai' ? 'Foto Simulasi Tenda AI' : 'foto lapangan'} untuk {inspectedStand.nama}. Admin dapat mengunggahnya dari menu <b>Peta 81 Titik Promo</b>.
              </div>
            )}
          </div>
        );
      })()}

      {/* LAYER 7: BOTTOM CONTROLS (SIMULASI JALAN / KALIBRASI KOMPAS) */}
      <footer className="relative z-40 p-3 bg-gradient-to-t from-slate-950 via-slate-950/90 to-transparent pointer-events-auto space-y-2">
        {isSimMode ? (
          <div className="bg-slate-900/90 border border-white/15 rounded-2xl p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSimPos(p => moveLatLng(p.lat, p.lng, heading, 4))}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1"
                >
                  <ArrowUp size={13} /> Maju 4m
                </button>
                <button
                  type="button"
                  onClick={() => setSimPos(p => moveLatLng(p.lat, p.lng, (heading + 180) % 360, 4))}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-bold flex items-center gap-1"
                >
                  <ArrowDown size={13} /> Mundur
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (targetStand) {
                      teleportNearStand(targetStand, 7);
                      setInspectedStandId(targetStand.id);
                      const photos = getPhotosForStand(targetStand);
                      setPhotoTab(photos.aiPhoto ? 'ai' : 'real');
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-[11px] font-black flex items-center gap-1"
                >
                  <Target size={13} /> Dekati Stand (7m)
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (targetStand) {
                    setInspectedStandId(targetStand.id);
                    const photos = getPhotosForStand(targetStand);
                    setPhotoTab(photos.aiPhoto ? 'ai' : 'real');
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-black flex items-center gap-1"
              >
                <Sparkles size={12} /> Lihat Foto Tenda
              </button>
            </div>

            {/* Slider Putar Arah Kamera 360° */}
            <div className="flex items-center gap-2 text-[11px]">
              <Compass size={14} className="text-cyan-300 shrink-0" />
              <span className="font-bold text-slate-300 shrink-0">Arah Kamera:</span>
              <input
                type="range"
                min="0"
                max="359"
                value={Math.round(heading)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  headingRef.current = val;
                  setHeading(val);
                }}
                className="flex-1 accent-cyan-400 cursor-pointer"
              />
              <span className="font-mono font-black text-cyan-200 w-9 text-right">{Math.round(heading)}°</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-white/15 rounded-2xl p-2.5">
            <div className="text-[11px] text-slate-200 font-semibold">
              {targetAR ? (
                <span>
                  Jarak ke <b className="text-cyan-300">{targetAR.stand.nama}</b>: <b>{Math.round(targetAR.distance)} meter</b>
                </span>
              ) : (
                <span>Menunggu sinyal GPS...</span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (targetStand) {
                    setInspectedStandId(targetStand.id);
                    const photos = getPhotosForStand(targetStand);
                    setPhotoTab(photos.aiPhoto ? 'ai' : 'real');
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-black flex items-center gap-1"
              >
                <Sparkles size={12} /> Foto Tenda
              </button>
              <button
                type="button"
                onClick={() => {
                  if (targetStand) {
                    setIsSimMode(true);
                    teleportNearStand(targetStand, 12);
                  }
                }}
                className="px-2.5 py-1.5 rounded-xl bg-amber-500/90 text-slate-950 text-[11px] font-black"
                title="Jika GPS di bawah pohon kurang stabil, kunci posisi dekat stand"
              >
                Kalibrasi
              </button>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
}
