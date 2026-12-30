/**
 * Stock báo "Hết hàng" cho 1 yêu cầu: bắt buộc ghi lý do. Yêu cầu chuyển sang trạng thái
 * Hết hàng (màu đỏ) và trả về công nhân đã đặt, kèm lý do này.
 */
import { useState } from 'react';
import {
  Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography,
} from '@mui/material';
import RemoveShoppingCartIcon from '@mui/icons-material/RemoveShoppingCart';
import { requestsApi } from '../../api/services.js';
import { useNotify } from '../../components/Notifier.jsx';
import { OUT_OF_STOCK } from '../../constants.js';
import { formatNumber } from '../../utils/format.js';

const REASON_MAX = 500;

export default function OutOfStockDialog({ request, onClose, onDone }) {
  const notify = useNotify();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    const text = reason.trim();
    if (!text) { setError('Vui lòng ghi lý do hết hàng.'); return; }
    setBusy(true);
    try {
      const { request: updated } = await requestsApi.update(request.id, { status: OUT_OF_STOCK, stockNote: text });
      notify(`Đã báo hết hàng cho yêu cầu #${updated.id} — trả về công nhân`, 'warning');
      onDone(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Báo hết hàng — yêu cầu #{request.id}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          JO <strong>{request.jo}</strong> · Line {request.line} · {request.cartonSpec} × {formatNumber(request.quantity)} {request.unit || 'thùng'}
        </Typography>
        <Alert severity="warning" sx={{ mb: 2 }}>
          Yêu cầu sẽ chuyển sang <strong>Hết hàng</strong> và trả về công nhân đã đặt (hiện màu đỏ) kèm lý do bên dưới.
        </Alert>
        <TextField
          autoFocus
          required
          fullWidth
          multiline
          minRows={3}
          label="Lý do hết hàng"
          placeholder="VD: Kho hết code 9230001500.A0025, dự kiến về ngày 20/11"
          value={reason}
          onChange={(e) => { setReason(e.target.value); setError(''); }}
          error={Boolean(error)}
          helperText={error || `${reason.length}/${REASON_MAX}`}
          slotProps={{ htmlInput: { maxLength: REASON_MAX } }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Hủy</Button>
        <Button
          color="error"
          variant="contained"
          onClick={handleConfirm}
          disabled={busy}
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <RemoveShoppingCartIcon />}
        >
          Xác nhận hết hàng
        </Button>
      </DialogActions>
    </Dialog>
  );
}
