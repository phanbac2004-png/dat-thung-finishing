/** Khung trang chung: thanh tiêu đề + tab điều hướng (nếu có) + nội dung. */
import { useState } from 'react';
import {
  AppBar, Box, Chip, Container, IconButton, Stack, Tab, Tabs, Toolbar, Tooltip, Typography,
} from '@mui/material';
import LogoutIcon from '@mui/icons-material/Logout';
import KeyIcon from '@mui/icons-material/Key';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import AddBoxIcon from '@mui/icons-material/AddBox';
import ListAltIcon from '@mui/icons-material/ListAlt';
import WarehouseIcon from '@mui/icons-material/Warehouse';
import PeopleIcon from '@mui/icons-material/People';
import TableChartIcon from '@mui/icons-material/TableChart';
import ViewInArIcon from '@mui/icons-material/ViewInAr';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { ROLE_LABELS, ROLES } from '../constants.js';
import ChangePasswordDialog from './ChangePasswordDialog.jsx';

/** Admin có tất cả chức năng -> thấy tab của mọi trang, ở trang nào cũng vậy. */
const ADMIN_TABS = [
  { to: '/cong-nhan', label: 'Đặt thùng', icon: <AddBoxIcon fontSize="small" /> },
  { to: '/cong-nhan/yeu-cau', label: 'Yêu cầu của tôi', icon: <ListAltIcon fontSize="small" /> },
  { to: '/stock', label: 'Stock thùng', icon: <WarehouseIcon fontSize="small" /> },
  { to: '/admin/tai-khoan', label: 'Tài khoản', icon: <PeopleIcon fontSize="small" /> },
  { to: '/admin/plan', label: 'Plan sản xuất', icon: <TableChartIcon fontSize="small" /> },
  { to: '/admin/bo-thung', label: 'Bộ thùng', icon: <ViewInArIcon fontSize="small" /> },
];

export function AppShell({ tabs: pageTabs, maxWidth = 'lg', children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const tabs = user?.role === ROLES.ADMIN ? ADMIN_TABS : pageTabs;
  const activeTab = tabs?.find((t) => t.to === pathname)?.to ?? false;
  const [changingPassword, setChangingPassword] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="sticky" elevation={0} sx={{ bgcolor: 'primary.main' }}>
        <Toolbar sx={{ gap: 1.5, minHeight: { xs: 56, sm: 64 } }}>
          <Inventory2Icon sx={{ color: '#D9A15B' }} />
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography
              noWrap
              sx={{ fontWeight: 700, letterSpacing: 0.3, fontSize: { xs: 14, sm: 17 }, lineHeight: 1.2 }}
            >
              <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>HỆ THỐNG </Box>
              ĐẶT THÙNG FINISHING
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Box sx={{ textAlign: 'right', display: { xs: 'none', sm: 'block' }, minWidth: 0 }}>
              <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{user?.fullName}</Typography>
              <Typography noWrap sx={{ fontSize: 12, opacity: 0.75 }}>{user?.username}</Typography>
            </Box>
            <Chip
              size="small"
              label={ROLE_LABELS[user?.role]}
              sx={{ bgcolor: 'rgba(255,255,255,0.15)', color: 'inherit', display: { xs: 'none', sm: 'inline-flex' } }}
            />
            <Tooltip title="Đổi mật khẩu">
              <IconButton color="inherit" onClick={() => setChangingPassword(true)} aria-label="Đổi mật khẩu">
                <KeyIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Đăng xuất">
              <IconButton color="inherit" onClick={handleLogout} aria-label="Đăng xuất">
                <LogoutIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Toolbar>
        {tabs && (
          <Tabs
            value={activeTab}
            variant="scrollable"
            allowScrollButtonsMobile
            textColor="inherit"
            sx={{
              px: { xs: 0, sm: 2 },
              bgcolor: 'primary.dark',
              '& .MuiTabs-indicator': { bgcolor: '#D9A15B', height: 3 },
              '& .MuiTab-root': { minHeight: 48, fontSize: 15, opacity: 0.8 },
              '& .Mui-selected': { opacity: 1 },
            }}
          >
            {tabs.map((t) => (
              <Tab key={t.to} value={t.to} label={t.label} icon={t.icon} iconPosition="start" component={Link} to={t.to} />
            ))}
          </Tabs>
        )}
      </AppBar>
      <Container maxWidth={maxWidth} sx={{ py: { xs: 2, sm: 3 }, px: { xs: 1.5, sm: 3 } }}>
        {children}
      </Container>
      <ChangePasswordDialog open={changingPassword} onClose={() => setChangingPassword(false)} />
    </Box>
  );
}
