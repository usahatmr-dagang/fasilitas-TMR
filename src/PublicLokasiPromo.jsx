import React, { useState, useEffect, useRef, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Navigation,
  Crosshair,
  Layers,
  ExternalLink,
  Camera,
  Calendar,
  Info,
  Loader2,
  X,
  Compass
} from 'lucide-react';
import { db } from './firebase';
import { collection, getDocs } from 'firebase/firestore';
import {
  defaultTitikPromoList,
  mergeTitikWithFirestore,
  PROMO_MAP_CENTER
} from './data/defaultTitikPromo';
import {
  extractPromoDates,
  formatPromoDisplayName,
  getPromoTitikAllocations,
  getAllocationEffectiveDates
} from './utils/promoDateHelper';

const GOOGLE_SATELLITE_URL = 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}';
const GOOGLE_STREET_URL = 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';

const getTodayYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export default function PublicLokasiPromo() {
  const params = new URLSearchParams(window.location.search);
  const targetTitikId = (params.get('titik') || 'TP-001').trim();
  const targetDate = (params.get('date') || getTodayYMD()).trim();

  const [titikList, setTitikList] = useState(defaultTitikPromoList);
  const [loadingPoints, setLoadingPoints] = useState(true);
  const [localPromos, setLocalPromos] = useState([]);
  const [standPhotos, setStandPhotos] = useState([]);
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [mapLayer, setMapLayer] = useState('satellite');
  const [userGps, setUserGps] = useState(null);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const userMarkerRef = useRef(null);

  // 1. Ambil koordinat terbaru dari masterTitikPromo (sekali load, bukan realtime agar ringan)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDocs(collection(db, 'masterTitikPromo'));
        if (!cancelled && !snap.empty) {
          const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          setTitikList(mergeTitikWithFirestore(remote));
        }
      } catch (err) {
        console.warn('Fallback ke koordinat default:', err);
      } finally {
        if (!cancelled) setLoadingPoints(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Pilih HANYA Stand Target + Maksimal 4 Stand Tetangga Terdekat (Kiri & Kanan dalam 80m)
  const { targetTitik, neighborTitiks } = useMemo(() => {
    const found =
      titikList.find((t) => t.id === targetTitikId) ||
      titikList.find((t) => String(t.nomor) === targetTitikId.replace(/\D/g, '')) ||
      titikList[0];

    if (!found) return { targetTitik: null, neighborTitiks: [] };

    const neighbors = titikList
      .filter((t) => t.id !== found.id)
      .map((t) => ({
        ...t,
        distanceM: Math.round(calcDistanceMeters(found.lat, found.lng, t.lat, t.lng))
      }))
      .filter((t) => t.distanceM <= 85)
      .sort((a, b) => a.distanceM - b.distanceM)
      .slice(0, 4);

    return { targetTitik: found, neighborTitiks: neighbors };
  }, [titikList, targetTitikId]);

  const visibleTitikIdsKey = useMemo(() => {
    if (!targetTitik) return '';
    return [targetTitik.id, ...neighborTitiks.map((n) => n.id)].join(',');
  }, [targetTitik, neighborTitiks]);

  // 3. Ambil data brand HANYA untuk Stand Target + Kiri/Kanannya (super ringan!) & foto Stand Target
  useEffect(() => {
    if (!targetTitik || !visibleTitikIdsKey) return;
    let cancelled = false;

    fetch(`/api/promo-ar?titikIds=${encodeURIComponent(visibleTitikIdsKey)}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json?.success && Array.isArray(json.data)) {
          setLocalPromos(json.data);
        }
      })
      .catch(() => {});

    fetch(`/api/promo-ar?photoTitikId=${encodeURIComponent(targetTitik.id)}`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        const removed = new Set(json?.removedDefaultPhotos || []);
        const defaults = (targetTitik.photos || []).filter((p) => !removed.has(p));
        const custom = Array.isArray(json?.customPhotos)
          ? json.customPhotos
              .map((item) => (typeof item === 'string' ? item : (item?.dataUrl || item?.src || item?.url || '')))
              .filter(Boolean)
          : [];
        // Foto lapangan terbaru di depan
        setStandPhotos([...custom.reverse(), ...defaults]);
      })
      .catch(() => {
        if (!cancelled) setStandPhotos(targetTitik.photos || []);
      });

    return () => {
      cancelled = true;
    };
  }, [targetTitik?.id, visibleTitikIdsKey]);

  // Peta brand aktif pada tanggal target untuk tiap titik yang tampil
  const brandByTitikId = useMemo(() => {
    const map = {};
    const validIds = new Set(visibleTitikIdsKey.split(',').filter(Boolean));
    localPromos.forEach((promo) => {
      const allocs = getPromoTitikAllocations(promo, validIds);
      const allDates = extractPromoDates(promo);
      allocs.forEach((a) => {
        const effDates = getAllocationEffectiveDates(a, allDates);
        if (effDates.includes(targetDate) || effDates.some((d) => d >= targetDate)) {
          const isExactDate = effDates.includes(targetDate);
          if (!map[a.titikId] || isExactDate) {
            map[a.titikId] = {
              name: formatPromoDisplayName(promo.namaPerusahaan, promo.namaProduk),
              produk: promo.namaProduk || promo.namaPerusahaan || 'Promo',
              isExactDate
            };
          }
        }
      });
    });
    return map;
  }, [localPromos, visibleTitikIdsKey, targetDate]);

  // 4. Lacak posisi PIC Promo (opsional untuk jarak real-time)
  useEffect(() => {
    if (!navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0)
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // 5. Render Peta Ringan (hanya 1 target + 2-4 tetangga kiri/kanan)
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [targetTitik?.lat || PROMO_MAP_CENTER[0], targetTitik?.lng || PROMO_MAP_CENTER[1]],
      zoom: 19,
      maxZoom: 21,
      minZoom: 16,
      zoomControl: false
    });

    tileLayerRef.current = L.tileLayer(GOOGLE_SATELLITE_URL, {
      maxZoom: 21,
      maxNativeZoom: 20,
      attribution: '&copy; Google'
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!tileLayerRef.current) return;
    tileLayerRef.current.setUrl(mapLayer === 'satellite' ? GOOGLE_SATELLITE_URL : GOOGLE_STREET_URL);
  }, [mapLayer]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !markersLayerRef.current || !targetTitik) return;

    markersLayerRef.current.clearLayers();
    map.setView([targetTitik.lat, targetTitik.lng], 19, { animate: false });

    // Pin Tetangga Kiri & Kanan
    neighborTitiks.forEach((n) => {
      const b = brandByTitikId[n.id];
      const subLabel = b ? escapeHtml(b.produk) : 'Tetangga';
      const nIcon = L.divIcon({
        className: 'tmr-pic-neighbor',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
            <div style="background:#1e293b;color:#fff;font-size:10px;font-weight:900;padding:2px 7px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.4);white-space:nowrap;">
              Stand ${n.nomor}${b ? ` • ${subLabel}` : ''}
            </div>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });
      L.marker([n.lat, n.lng], { icon: nIcon, zIndexOffset: 300 }).addTo(markersLayerRef.current);
    });

    // Pin Target Stand (Menonjol)
    const targetBrand = brandByTitikId[targetTitik.id];
    const tIcon = L.divIcon({
      className: 'tmr-pic-target',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
          <div style="background:#059669;color:#ffffff;font-weight:900;font-size:12px;padding:5px 11px;border-radius:999px;border:2.5px solid #ffffff;box-shadow:0 5px 14px rgba(0,0,0,0.45);white-space:nowrap;">
            🎯 ${escapeHtml(targetTitik.nama)}${targetBrand ? ` • ${escapeHtml(targetBrand.produk)}` : ''}
          </div>
          <div style="width:3px;height:10px;background:#059669;"></div>
          <div style="width:12px;height:12px;border-radius:999px;background:#10b981;border:2.5px solid #ffffff;"></div>
        </div>
      `,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
    L.marker([targetTitik.lat, targetTitik.lng], { icon: tIcon, zIndexOffset: 900 }).addTo(markersLayerRef.current);
  }, [targetTitik, neighborTitiks, brandByTitikId]);

  // Update titik biru PIC Promo
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userGps) return;
    const icon = L.divIcon({
      className: 'tmr-pic-user',
      html: `<div style="width:15px;height:15px;border-radius:999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.35);"></div>`,
      iconSize: [15, 15],
      iconAnchor: [7, 7]
    });
    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker([userGps.lat, userGps.lng], { icon, zIndexOffset: 800 }).addTo(map);
    } else {
      userMarkerRef.current.setLatLng([userGps.lat, userGps.lng]);
    }
  }, [userGps]);

  const distanceToTarget = useMemo(() => {
    if (!userGps || !targetTitik) return null;
    return Math.round(calcDistanceMeters(userGps.lat, userGps.lng, targetTitik.lat, targetTitik.lng));
  }, [userGps, targetTitik]);

  const gmapsNavUrl = targetTitik
    ? `https://www.google.com/maps/dir/?api=1&destination=${targetTitik.lat},${targetTitik.lng}&travelmode=walking`
    : '#';

  const targetBrand = targetTitik ? brandByTitikId[targetTitik.id] : null;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans text-slate-900">
      {/* Lightbox Foto */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[1500] bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white"
          >
            <X size={24} />
          </button>
          <img src={lightboxUrl} alt="Foto Lokasi Stand" className="max-w-full max-h-[85vh] rounded-2xl object-contain" />
        </div>
      )}

      {/* Header Ringkas */}
      <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-white p-1 shrink-0 flex items-center justify-center">
            <img src="/logo-ragunan.png" alt="Logo TMR" className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
              Taman Margasatwa Ragunan
            </div>
            <h1 className="text-sm font-black truncate">
              Panduan Lokasi {targetTitik?.nama || targetTitikId}
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMapLayer((l) => (l === 'satellite' ? 'street' : 'satellite'))}
          className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
        >
          <Layers size={13} /> {mapLayer === 'satellite' ? 'Satelit' : 'Peta'}
        </button>
      </div>

      {/* Peta Terfokus (Ringan: hanya Stand Target + Tetangga Kiri/Kanan) */}
      <div className="relative h-[46vh] min-h-[280px] bg-slate-200 shrink-0">
        <div ref={mapContainerRef} className="w-full h-full z-0" />

        {loadingPoints && (
          <div className="absolute inset-0 z-[500] bg-white/75 flex items-center justify-center gap-2 text-xs font-bold text-emerald-900">
            <Loader2 size={18} className="animate-spin" /> Memuat posisi stand...
          </div>
        )}

        {/* Pill Jarak Live */}
        {distanceToTarget !== null && (
          <div className="pointer-events-none absolute top-3 left-3 z-[450] bg-slate-900/90 text-white px-3 py-1.5 rounded-full text-xs font-black shadow-md flex items-center gap-1.5">
            <Navigation size={13} className="text-emerald-400" />
            {distanceToTarget <= 8
              ? 'Anda sudah tiba di area Stand!'
              : `${distanceToTarget} meter ke ${targetTitik?.nama}`}
          </div>
        )}

        {/* Tombol Pusatkan */}
        <div className="absolute right-3 bottom-3 z-[450] flex flex-col gap-2">
          {userGps && (
            <button
              type="button"
              onClick={() => mapRef.current?.setView([userGps.lat, userGps.lng], 19, { animate: true })}
              className="w-10 h-10 rounded-xl bg-white text-blue-600 shadow-md flex items-center justify-center"
              title="Posisi Saya"
            >
              <Crosshair size={18} />
            </button>
          )}
          {targetTitik && (
            <button
              type="button"
              onClick={() => mapRef.current?.setView([targetTitik.lat, targetTitik.lng], 19, { animate: true })}
              className="w-10 h-10 rounded-xl bg-emerald-600 text-white shadow-md flex items-center justify-center"
              title="Posisi Stand"
            >
              <MapPin size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Panel Informasi PIC Promo */}
      <div className="flex-1 p-4 max-w-lg w-full mx-auto space-y-3.5">
        {targetTitik && (
          <>
            {/* Kartu Utama Stand */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-xs font-black">
                    {targetTitik.nama} ({targetTitik.kode})
                  </span>
                  {targetBrand && (
                    <h2 className="text-base font-black text-slate-900 mt-1.5 leading-snug">
                      {targetBrand.name}
                    </h2>
                  )}
                  <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mt-1">
                    <Calendar size={12} /> Tanggal acuan: <b className="text-slate-700">{targetDate}</b>
                  </div>
                </div>
                {targetTitik.calibratedAt && (
                  <span className="px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black shrink-0">
                    ✓ GPS Lapangan
                  </span>
                )}
              </div>

              {(targetTitik.patokan || targetTitik.keterangan) && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs font-bold text-amber-950 flex items-start gap-2">
                  <Info size={15} className="text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-amber-700 font-black">
                      Patokan Lapangan
                    </div>
                    <div>{targetTitik.patokan || targetTitik.keterangan}</div>
                  </div>
                </div>
              )}

              {/* Tombol Navigasi Utama */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href={gmapsNavUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm"
                >
                  <ExternalLink size={15} /> Arahkan Google Maps
                </a>
                <a
                  href={`/ar-promo?stand=${encodeURIComponent(targetTitik.id)}&date=${encodeURIComponent(targetDate)}`}
                  className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm"
                >
                  <Compass size={15} className="text-emerald-400" /> Lihat Mode Kamera AR
                </a>
              </div>
            </div>

            {/* Foto Lokasi Stand */}
            {standPhotos.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2.5">
                <div className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
                  <Camera size={14} className="text-emerald-600" /> Foto Lokasi {targetTitik.nama} (Klik untuk Perbesar)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {standPhotos.slice(0, 4).map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLightboxUrl(url)}
                      className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                    >
                      <img src={url} alt={`Foto ${targetTitik.nama}`} className="w-full h-full object-cover" loading="lazy" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Daftar Stand Tetangga Kiri & Kanan */}
            {neighborTitiks.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2.5">
                <div className="text-xs font-black text-slate-800 uppercase">
                  Stand Tetangga Terdekat (Kiri &amp; Kanan)
                </div>
                <div className="space-y-1.5">
                  {neighborTitiks.map((n) => {
                    const nb = brandByTitikId[n.id];
                    return (
                      <div
                        key={n.id}
                        onClick={() => mapRef.current?.setView([n.lat, n.lng], 19, { animate: true })}
                        className="cursor-pointer flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-black text-slate-900">{n.nama}</span>
                          <span className="text-slate-400 font-bold ml-1.5">({n.distanceM}m)</span>
                          <div className="text-[11px] font-bold text-emerald-700 truncate">
                            {nb ? nb.name : 'Kosong / Belum ditempati'}
                          </div>
                        </div>
                        <MapPin size={14} className="text-slate-400 shrink-0" />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
