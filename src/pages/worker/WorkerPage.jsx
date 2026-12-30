import { Route, Routes, Navigate } from 'react-router-dom';
import AddBoxIcon from '@mui/icons-material/AddBox';
import ListAltIcon from '@mui/icons-material/ListAlt';
import { AppShell } from '../../components/AppShell.jsx';
import OrderForm from './OrderForm.jsx';
import MyRequests from './MyRequests.jsx';

const TABS = [
  { to: '/cong-nhan', label: 'Đặt thùng', icon: <AddBoxIcon fontSize="small" /> },
  { to: '/cong-nhan/yeu-cau', label: 'Yêu cầu của tôi', icon: <ListAltIcon fontSize="small" /> },
];

export default function WorkerPage() {
  return (
    <AppShell tabs={TABS} maxWidth="md">
      <Routes>
        <Route index element={<OrderForm />} />
        <Route path="yeu-cau" element={<MyRequests />} />
        <Route path="*" element={<Navigate to="/cong-nhan" replace />} />
      </Routes>
    </AppShell>
  );
}
