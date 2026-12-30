/**
 * Chặn route theo vai trò ở giao diện (cho trải nghiệm đúng). Quyền THẬT được kiểm tra
 * ở Backend — dù có vào được URL, API vẫn trả 403 nếu sai vai trò.
 */
import { Navigate, useLocation } from 'react-router-dom';
import { HOME_PATH, ROLES } from '../constants.js';
import { FullPageLoader } from '../components/FullPageLoader.jsx';
import { useAuth } from './AuthContext.jsx';

export function RequireRole({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // Admin có tất cả chức năng: vào được mọi trang.
  if (user.role !== role && user.role !== ROLES.ADMIN) return <Navigate to={HOME_PATH[user.role] || '/login'} replace />;
  return children;
}
