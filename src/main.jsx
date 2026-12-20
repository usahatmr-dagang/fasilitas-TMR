import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const App = lazy(() => import('./App.jsx'));
const PublicUpload = lazy(() => import('./PublicUpload.jsx'));
const PublicAvailability = lazy(() => import('./PublicAvailability.jsx'));
const PublicPromoAR = lazy(() => import('./PublicPromoAR.jsx'));
const PublicKruVerify = lazy(() => import('./PublicKruVerify.jsx'));
const PublicLokasiPromo = lazy(() => import('./PublicLokasiPromo.jsx'));

const currentPath = window.location.pathname.toLowerCase();
const isUploadRoute = currentPath.startsWith('/upload');
const isAvailabilityRoute = currentPath.startsWith('/ketersediaan');
const isPromoARRoute = currentPath.startsWith('/ar-promo');
const isLokasiPromoRoute =
  currentPath.startsWith('/lokasi-promo') || currentPath.includes('/lokasi-promo');
const isKruVerifyRoute =
  currentPath.startsWith('/cek-kru') ||
  currentPath.startsWith('/scan-kru') ||
  currentPath.includes('/cek-kru') ||
  currentPath.includes('/scan-kru');

const LoadingFallback = () => (
  <div className="h-screen w-full flex flex-col items-center justify-center bg-[#F4F7F4] text-emerald-900 gap-3">
    <div className="w-10 h-10 border-4 border-emerald-600/20 border-t-emerald-600 rounded-full animate-spin"></div>
    <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">Memuat Sistem TMR...</span>
  </div>
);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={<LoadingFallback />}>
      {isUploadRoute ? (
        <PublicUpload />
      ) : isAvailabilityRoute ? (
        <PublicAvailability />
      ) : isPromoARRoute ? (
        <PublicPromoAR />
      ) : isLokasiPromoRoute ? (
        <PublicLokasiPromo />
      ) : isKruVerifyRoute ? (
        <PublicKruVerify />
      ) : (
        <App />
      )}
    </Suspense>
  </StrictMode>,
)
