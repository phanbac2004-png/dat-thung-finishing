/** Admin: danh sách tài khoản, thêm mới, sửa (họ tên / vai trò / khóa), đặt lại mật khẩu. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, CircularProgress, IconButton, InputAdornment, MenuItem, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import EditIcon from '@mui/icons-material/Edit';
import KeyIcon from '@mui/icons-material/Key';
import SearchIcon from '@mui/icons-material/Search';
import { usersApi } from '../../api/services.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { ROLE_LABELS } from '../../constants.js';
import { formatDateTime } from '../../utils/format.js';
import UserDialog from './UserDialog.jsx';
import ResetPasswordDialog from './ResetPasswordDialog.jsx';

// Tablet (600–899px) không đủ chỗ cho cột "Ngày tạo" -> ẩn, chỉ hiện trên máy tính.
const HIDE_ON_TABLET = { display: { sm: 'none', md: 'table-cell' } };

function ActiveChip({ active }) {
  return <Chip size="small" label={active ? 'Hoạt động' : 'Đã khóa'} color={active ? 'success' : 'default'} variant="outlined" />;
}

function UserActions({ user, onEdit, onReset }) {
  return (
    <>
      <Tooltip title="Sửa"><IconButton onClick={() => onEdit(user)} aria-label="Sửa"><EditIcon fontSize="small" /></IconButton></Tooltip>
      <Tooltip title="Đặt lại mật khẩu"><IconButton onClick={() => onReset(user)} aria-label="Đặt lại mật khẩu"><KeyIcon fontSize="small" /></IconButton></Tooltip>
    </>
  );
}

/** Điện thoại: mỗi tài khoản 1 thẻ, nút thao tác luôn nằm trong màn hình (không phải vuốt ngang). */
function UserCards({ users, visible, error, meId, onEdit, onReset }) {
  if (!users && !error) return <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress size={28} /></Box>;
  if (users && visible.length === 0) {
    return <Card sx={{ py: 5, textAlign: 'center', color: 'text.secondary' }}>Không có tài khoản phù hợp.</Card>;
  }
  return (
    <Card>
      {visible.map((u, i) => (
        <Stack
          key={u.id}
          direction="row"
          spacing={1}
          sx={{
            alignItems: 'center',
            px: 1.5,
            py: 1.25,
            borderTop: i ? 1 : 0,
            borderColor: 'divider',
            opacity: u.isActive ? 1 : 0.6,
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            {/* component="div": bên trong có Chip (thẻ div) — div không được nằm trong thẻ p. */}
            <Typography component="div" sx={{ fontWeight: 700, wordBreak: 'break-all' }}>
              {u.username}
              {u.id === meId && <Chip size="small" label="Bạn" sx={{ ml: 1 }} />}
            </Typography>
            <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>{u.fullName}</Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 0.5, alignItems: 'center' }}>
              <Typography variant="caption" color="text.secondary">{ROLE_LABELS[u.role]}</Typography>
              <ActiveChip active={u.isActive} />
            </Stack>
          </Box>
          <Stack direction="row" sx={{ flexShrink: 0 }}>
            <UserActions user={u} onEdit={onEdit} onReset={onReset} />
          </Stack>
        </Stack>
      ))}
    </Card>
  );
}

export default function UsersPage() {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | user
  const [resetting, setResetting] = useState(null);

  const load = useCallback(async () => {
    try {
      setUsers((await usersApi.list()).users);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (users ?? []).filter((u) => (!roleFilter || u.role === roleFilter)
      && (!term || u.username.toLowerCase().includes(term) || u.fullName.toLowerCase().includes(term)));
  }, [users, search, roleFilter]);

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Typography variant="h5" sx={{ fontSize: { xs: 20, sm: 24 } }}>Quản lý tài khoản</Typography>
        <Button variant="contained" startIcon={<PersonAddIcon />} onClick={() => setEditing('new')}>Thêm tài khoản</Button>
      </Stack>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField
          size="small"
          placeholder="Tìm theo tên đăng nhập hoặc họ tên"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ flex: 1, maxWidth: { sm: 360 } }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
        />
        <TextField select size="small" label="Vai trò" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} sx={{ minWidth: 170 }}>
          <MenuItem value="">Tất cả vai trò</MenuItem>
          {Object.entries(ROLE_LABELS).map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
        </TextField>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      {users && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: -0.5 }}>
          {visible.length === users.length ? `${users.length} tài khoản` : `${visible.length} / ${users.length} tài khoản`}
        </Typography>
      )}

      {isPhone ? (
        <UserCards users={users} visible={visible} error={error} meId={me.id} onEdit={setEditing} onReset={setResetting} />
      ) : (
        <Card>
          <TableContainer>
            <Table size="small" sx={{ '& td, & th': { py: 1.25 } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Tên đăng nhập</TableCell>
                  <TableCell>Họ tên</TableCell>
                  <TableCell>Vai trò</TableCell>
                  <TableCell>Trạng thái</TableCell>
                  <TableCell sx={HIDE_ON_TABLET}>Ngày tạo</TableCell>
                  <TableCell align="right">Thao tác</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {!users && !error && (
                  <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5 }}><CircularProgress size={28} /></TableCell></TableRow>
                )}
                {users && visible.length === 0 && (
                  <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>Không có tài khoản phù hợp.</TableCell></TableRow>
                )}
                {visible.map((u) => (
                  <TableRow key={u.id} hover sx={{ opacity: u.isActive ? 1 : 0.6 }}>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {u.username}
                      {u.id === me.id && <Chip size="small" label="Bạn" sx={{ ml: 1 }} />}
                    </TableCell>
                    <TableCell>{u.fullName}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{ROLE_LABELS[u.role]}</TableCell>
                    <TableCell><ActiveChip active={u.isActive} /></TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap', ...HIDE_ON_TABLET }}>{formatDateTime(u.createdAt)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <UserActions user={u} onEdit={setEditing} onReset={setResetting} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {editing && (
        <UserDialog
          user={editing === 'new' ? null : editing}
          isSelf={editing !== 'new' && editing.id === me.id}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
      {resetting && <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />}
    </Stack>
  );
}
