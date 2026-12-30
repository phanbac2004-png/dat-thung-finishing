/** Thêm tài khoản (user = null) hoặc sửa tài khoản có sẵn. */
import { useState } from 'react';
import {
  Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem,
  Stack, Switch, TextField,
} from '@mui/material';
import { usersApi } from '../../api/services.js';
import { useNotify } from '../../components/Notifier.jsx';
import { ROLE_LABELS, ROLES } from '../../constants.js';

export default function UserDialog({ user, isSelf, onClose, onSaved }) {
  const notify = useNotify();
  const isNew = !user;
  const [form, setForm] = useState({
    username: user?.username ?? '',
    password: '',
    fullName: user?.fullName ?? '',
    role: user?.role ?? ROLES.WORKER,
    isActive: user?.isActive ?? true,
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (isNew && (!form.username.trim() || form.password.length < 6)) {
      setError('Nhập tên đăng nhập và mật khẩu (tối thiểu 6 ký tự).');
      return;
    }
    if (!form.fullName.trim()) {
      setError('Vui lòng nhập họ tên.');
      return;
    }
    setSaving(true);
    try {
      if (isNew) {
        await usersApi.create({
          username: form.username.trim(), password: form.password, fullName: form.fullName.trim(), role: form.role,
        });
        notify(`Đã tạo tài khoản ${form.username.trim()}`);
      } else {
        await usersApi.update(user.id, { fullName: form.fullName.trim(), role: form.role, isActive: form.isActive });
        notify(`Đã cập nhật tài khoản ${user.username}`);
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>{isNew ? 'Thêm tài khoản' : `Sửa tài khoản ${user.username}`}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            {isNew && (
              <>
                <TextField
                  label="Tên đăng nhập"
                  value={form.username}
                  onChange={set('username')}
                  required
                  autoFocus
                  helperText="Chữ không dấu, số, dấu . _ - (3–50 ký tự)"
                  slotProps={{ htmlInput: { autoCapitalize: 'none', maxLength: 50 } }}
                />
                <TextField
                  label="Mật khẩu"
                  value={form.password}
                  onChange={set('password')}
                  required
                  helperText="Tối thiểu 6 ký tự — gửi cho người dùng sau khi tạo"
                  slotProps={{ htmlInput: { maxLength: 100, autoComplete: 'new-password' } }}
                />
              </>
            )}
            <TextField label="Họ tên" value={form.fullName} onChange={set('fullName')} required slotProps={{ htmlInput: { maxLength: 100 } }} />
            <TextField
              select
              label="Vai trò"
              value={form.role}
              onChange={set('role')}
              disabled={isSelf}
              helperText={isSelf ? 'Không thể tự đổi vai trò của mình' : undefined}
            >
              {Object.entries(ROLE_LABELS).map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
            </TextField>
            {!isNew && (
              <FormControlLabel
                control={<Switch checked={form.isActive} onChange={set('isActive')} disabled={isSelf} />}
                label={form.isActive ? 'Đang hoạt động' : 'Đã khóa (không đăng nhập được)'}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={saving}>Hủy</Button>
          <Button type="submit" variant="contained" disabled={saving} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}>
            {isNew ? 'Tạo tài khoản' : 'Lưu'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
