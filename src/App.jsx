import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.jsx';
import { RequireRole } from './auth/RequireRole.jsx';
import { FullPageLoader } from './components/FullPageLoader.jsx';
import { HOME_PATH, ROLES } from './constants.js';
import LoginPage from './pages/LoginPage.jsx';

// Tách bundle theo vai trò: điện thoại công nhân không phải tải code Stock/Admin
// (đặc biệt thư viện đọc Excel chỉ Admin dùng).
const WorkerPage = lazy(() => import('./pages/worker/WorkerPage.jsx'));
const StockPage = lazy(() => import('./pages/stock/StockPage.jsx'));
const AdminPage = lazy(() => import('./pages/admin/AdminPage.jsx'));

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  return <Navigate to={user ? HOME_PATH[user.role] : '/login'} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/cong-nhan/*" element={<RequireRole role={ROLES.WORKER}><WorkerPage /></RequireRole>} />
        <Route path="/stock" element={<RequireRole role={ROLES.STOCK}><StockPage /></RequireRole>} />
        <Route path="/admin/*" element={<RequireRole role={ROLES.ADMIN}><AdminPage /></RequireRole>} />
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </Suspense>
  );
}
