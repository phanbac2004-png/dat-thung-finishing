/** Hộp xác nhận xóa 1 yêu cầu đặt thùng — dùng chung cho Công nhân và Stock thùng. */
import { useState } from 'react';
import {
  Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { requestsApi } from '../api/services.js';
import { useNotify } from './Notifier.jsx';
import { formatNumber } from '../utils/format.js';

export default function DeleteRequestDialog({ request, onClose, onDeleted }) {
  const notify = useNotify();
  const [busy, setBusy] = useState(false);

  if (!request) return null;

  const handleDelete = async () => {
    setBusy(true);
    try {
      await requestsApi.remove(request.id);
      notify(`Đã xóa yêu cầu #${request.id}`);
      onDeleted(request);
    } catch (err) {
      notify(err.message, 'error');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Xóa yêu cầu #{request.id}?</DialogTitle>
      <DialogContent>
        <DialogContentText component="div">
          JO <strong>{request.jo}</strong> · Line {request.line}
          <br />
          {request.cartonSpec} × {formatNumber(request.quantity)}
          <br /><br />
          Yêu cầu sẽ bị xóa khỏi danh sách của Công nhân và Stock thùng.
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Không xóa</Button>
        <Button
          color="error"
          variant="contained"
          onClick={handleDelete}
          disabled={busy}
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon />}
        >
          Xóa yêu cầu
        </Button>
      </DialogActions>
    </Dialog>
  );
}
