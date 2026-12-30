/** Chi tiết 1 yêu cầu + chuyển trạng thái + ghi chú xử lý + xóa (chỉ Stock thùng / Admin). */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, Stack,
  TextField, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import RemoveShoppingCartIcon from '@mui/icons-material/RemoveShoppingCart';
import DeleteRequestDialog from '../../components/DeleteRequestDialog.jsx';
import { requestsApi } from '../../api/services.js';
import { useNotify } from '../../components/Notifier.jsx';
import { StatusChip } from '../../components/StatusChip.jsx';
import CartonSetInfo from '../../components/CartonSetInfo.jsx';
import { ItemTypeChip } from '../../components/ItemTypeChip.jsx';
import {
  DEFAULT_ITEM_TYPE, ITEM_TYPES, OUT_OF_STOCK, STATUS, STATUS_FLOW,
} from '../../constants.js';
import OutOfStockDialog from './OutOfStockDialog.jsx';
import { formatDateTime, formatNumber } from '../../utils/format.js';

const NOTE_MAX = 500;

function Field({ label, children }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.4 }}>{label}</Typography>
      <Typography component="div" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>{children}</Typography>
    </Box>
  );
}

export default function RequestDetailDialog({ request, onClose, onSaved, onDeleted }) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const notify = useNotify();
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reportOut, setReportOut] = useState(false);

  // Mỗi lần mở yêu cầu khác (hoặc vừa lưu xong) -> nạp lại giá trị đang có.
  useEffect(() => {
    if (request) {
      setStatus(request.status);
      setNote(request.stockNote || '');
    }
  }, [request]);

  if (!request) return null;
  const isOut = request.status === OUT_OF_STOCK;
  // Chỉ báo hết hàng cho yêu cầu đang chờ / đang xử lý.
  const canReportOut = !isOut && request.status !== 'hoan_thanh';
  const changed = status !== request.status || note.trim() !== (request.stockNote || '');

  const handleSave = async () => {
    setSaving(true);
    try {
      const body = {};
      if (status !== request.status) body.status = status;
      if (note.trim() !== (request.stockNote || '')) body.stockNote = note.trim();
      const { request: updated } = await requestsApi.update(request.id, body);
      notify(`Đã cập nhật yêu cầu #${updated.id} — ${STATUS[updated.status].label}`);
      onSaved(updated);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pr: 6 }}>
        Yêu cầu #{request.id}
        <IconButton onClick={onClose} disabled={saving} aria-label="Đóng" sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {isOut && (
            <Alert severity="error">
              <strong>Đã báo hết hàng</strong>
              {request.statusUpdatedAt && ` lúc ${formatDateTime(request.statusUpdatedAt)}`}
              {request.statusUpdatedBy && ` — ${request.statusUpdatedBy}`}. Lý do: {request.stockNote}
            </Alert>
          )}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <Field label="JO">
              {request.jo}
              {request.joInPlan === false && (
                <Chip size="small" color="warning" variant="outlined" label="Ngoài Plan" sx={{ ml: 1, verticalAlign: 'middle' }} />
              )}
            </Field>
            <Field label="Line">Line {request.line}</Field>
            <Box sx={{ gridColumn: '1 / -1' }}>
              <Field label="Loại vật tư"><ItemTypeChip type={request.itemType} /></Field>
            </Box>
            <Box sx={{ gridColumn: '1 / -1' }}>
              <Field label={(ITEM_TYPES[request.itemType] ?? ITEM_TYPES[DEFAULT_ITEM_TYPE]).specLabel}>{request.cartonSpec}</Field>
            </Box>
            <Field label="Số lượng">{formatNumber(request.quantity)} {request.unit || 'thùng'}</Field>
            <Field label="Trạng thái hiện tại"><StatusChip status={request.status} /></Field>
            <Field label="Người đặt">{request.createdBy.name} <Typography component="span" variant="body2" color="text.secondary">({request.createdBy.username})</Typography></Field>
            <Field label="Ngày đặt">{formatDateTime(request.createdAt)}</Field>
            {request.statusUpdatedAt && (
              <Field label="Cập nhật trạng thái">
                {formatDateTime(request.statusUpdatedAt)}
                <Typography variant="body2" color="text.secondary">{request.statusUpdatedBy}</Typography>
              </Field>
            )}
            {request.completedAt && <Field label="Hoàn thành lúc">{formatDateTime(request.completedAt)}</Field>}
          </Box>

          {/* Code thùng của JO (từ file GhepBoThung) — chỉ Stock/Admin thấy, công nhân không thấy. */}
          {(!request.itemType || request.itemType === DEFAULT_ITEM_TYPE) && <CartonSetInfo jo={request.jo} />}

          <Divider />

          <Box>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>Chuyển trạng thái</Typography>
            <ToggleButtonGroup
              exclusive
              fullWidth
              value={status}
              onChange={(_e, v) => { if (v) setStatus(v); }}
              orientation={fullScreen ? 'vertical' : 'horizontal'}
              aria-label="Trạng thái xử lý"
            >
              {STATUS_FLOW.map((s) => (
                <ToggleButton
                  key={s}
                  value={s}
                  color={STATUS[s].color}
                  sx={{ fontWeight: 600, py: 1.2 }}
                >
                  {STATUS[s].label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>

          <TextField
            label="Ghi chú xử lý"
            placeholder="VD: Đã giao 20 thùng tại Line, còn thiếu 5 thùng chiều giao tiếp"
            multiline
            minRows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            helperText={`${note.length}/${NOTE_MAX}`}
            fullWidth
            slotProps={{ htmlInput: { maxLength: NOTE_MAX } }}
          />
          {request.updatedBy && request.stockNote && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: -1 }}>
              Cập nhật gần nhất bởi {request.updatedBy} lúc {formatDateTime(request.updatedAt)}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: { xs: 2, sm: 3 }, py: 2, flexWrap: 'wrap', rowGap: 1 }}>
        <Button
          color="error"
          startIcon={<DeleteOutlineIcon />}
          onClick={() => setConfirmDelete(true)}
          disabled={saving}
        >
          Xóa
        </Button>
        {canReportOut && (
          <Button
            color="error"
            variant="outlined"
            startIcon={<RemoveShoppingCartIcon />}
            onClick={() => setReportOut(true)}
            disabled={saving}
          >
            Hết hàng
          </Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Button onClick={onClose} disabled={saving}>Đóng</Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={!changed || saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
        >
          Lưu cập nhật
        </Button>
      </DialogActions>
      {confirmDelete && (
        <DeleteRequestDialog
          request={request}
          onClose={() => setConfirmDelete(false)}
          onDeleted={(r) => { setConfirmDelete(false); onDeleted(r); }}
        />
      )}
      {reportOut && (
        <OutOfStockDialog
          request={request}
          onClose={() => setReportOut(false)}
          onDone={(updated) => { setReportOut(false); onSaved(updated); }}
        />
      )}
    </Dialog>
  );
}
