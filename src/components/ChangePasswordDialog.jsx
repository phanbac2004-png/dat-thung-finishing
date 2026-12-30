/**
 * Người dùng tự đổi mật khẩu: nhập mật khẩu hiện tại + mật khẩu mới (2 lần).
 * Đổi xong, thiết bị này vẫn đăng nhập; các thiết bị khác dùng tài khoản này bị đăng xuất.
 */
import { useState } from 'react';
import {
  Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack,
  Switch, TextField,
} from '@mui/material';
import LockResetIcon from '@mui/icons-material/LockReset';
import { authApi } from '../api/services.js';
import { useNotify } from './Notifier.jsx';

const PASSWORD_MIN = 6;
const EMPTY = { current: '', next: '', confirm: '' };

/** Kiểm tra phía trình duyệt (backend kiểm tra lại). Trả về { field, message } hoặc null. */
function validate(v) {
  if (!v.current) return { field: 'current', message: 'Vui lòng nhập mật khẩu hiện tại.' };
  if (v.next.length < PASSWORD_MIN) return { field: 'next', message: `Mật khẩu mới phải có ít nhất ${PASSWORD_MIN} ký tự.` };
  if (v.next !== v.next.trim()) return { field: 'next', message: 'Mật khẩu không được có khoảng trắng ở đầu hoặc cuối.' };
  if (v.next === v.current) return { field: 'next', message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
  if (v.confirm !== v.next) return { field: 'confirm', message: 'Nhập lại mật khẩu mới chưa khớp.' };
  return null;
}

export default function ChangePasswordDialog({ open, onClose }) {
  const notify = useNotify();
  const [values, setValues] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [fieldError, setFieldError] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const reset = () => { setValues(EMPTY); setShow(false); setFieldError(null); setError(''); };
  const handleClose = () => { if (saving) return; reset(); onClose(); };

  const set = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    setFieldError(null);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const invalid = validate(values);
    if (invalid) { setFieldError(invalid); return; }
    setSaving(true);
    try {
      await authApi.changePassword(values.current, values.next);
      notify('Đã đổi mật khẩu. Các thiết bị khác đang dùng tài khoản này sẽ phải đăng nhập lại.');
      reset();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const fieldProps = (key, label, autoComplete) => ({
    label,
    type: show ? 'text' : 'password',
    value: values[key],
    onChange: set(key),
    required: true,
    fullWidth: true,
    error: fieldError?.field === key,
    helperText: fieldError?.field === key ? fieldError.message : undefined,
    slotProps: { htmlInput: { maxLength: 100, autoComplete } },
  });

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="xs">
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>Đổi mật khẩu</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField {...fieldProps('current', 'Mật khẩu hiện tại', 'current-password')} autoFocus />
            <TextField
              {...fieldProps('next', 'Mật khẩu mới', 'new-password')}
              helperText={fieldError?.field === 'next' ? fieldError.message : `Tối thiểu ${PASSWORD_MIN} ký tự`}
            />
            <TextField {...fieldProps('confirm', 'Nhập lại mật khẩu mới', 'new-password')} />
            <FormControlLabel
              control={<Switch checked={show} onChange={(e) => setShow(e.target.checked)} />}
              label="Hiện mật khẩu"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleClose} disabled={saving}>Hủy</Button>
          <Button
            type="submit"
            variant="contained"
            disabled={saving}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <LockResetIcon />}
          >
            Đổi mật khẩu
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
