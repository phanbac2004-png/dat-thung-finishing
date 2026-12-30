import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../../components/AppShell.jsx';
import UsersPage from './UsersPage.jsx';
import PlanPage from './PlanPage.jsx';
import CartonSetPage from './CartonSetPage.jsx';

// Thanh tab của Admin (gồm cả Đặt thùng, Stock thùng, Tài khoản, Plan, Bộ thùng) nằm ở AppShell.
export default function AdminPage() {
  return (
    <AppShell>
      <Routes>
        <Route path="tai-khoan" element={<UsersPage />} />
        <Route path="plan" element={<PlanPage />} />
        <Route path="bo-thung" element={<CartonSetPage />} />
        <Route path="*" element={<Navigate to="/admin/tai-khoan" replace />} />
      </Routes>
    </AppShell>
  );
}
