/**
 * Danh sách yêu cầu do chính Công nhân gửi, tự cập nhật trạng thái từ Stock thùng.
 * Công nhân xóa được yêu cầu chưa hoàn thành (Admin xóa được cả yêu cầu đã hoàn thành).
 */
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, IconButton, Pagination, Stack, Tooltip, Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { requestsApi } from '../../api/services.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import DeleteRequestDialog from '../../components/DeleteRequestDialog.jsx';
import { StatusChip } from '../../components/StatusChip.jsx';
import { ItemTypeChip } from '../../components/ItemTypeChip.jsx';
import {
  DEFAULT_ITEM_TYPE, POLL_MS, ROLES, STATUS, STATUS_ORDER,
} from '../../constants.js';
import { usePolling } from '../../hooks/usePolling.js';
import { formatDateTime, formatNumber, formatTime } from '../../utils/format.js';

const PAGE_SIZE = 25;

export default function MyRequests() {
  const { user } = useAuth();
  const canDelete = (r) => r.status !== 'hoan_thanh' || user?.role === ROLES.ADMIN;
  const [deleting, setDeleting] = useState(null);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loadedAt, setLoadedAt] = useState(null);

  const load = useCallback(async () => {
    try {
      const d = await requestsApi.mine({ status, page, pageSize: PAGE_SIZE });
      setData(d);
      setError('');
      setLoadedAt(new Date());
    } catch (err) {
      setError(err.message);
    }
  }, [status, page]);

  useEffect(() => { load(); }, [load]);
  usePolling(load, POLL_MS.worker);

  const counts = data?.counts;
  const filters = [{ value: '', label: 'Tất cả', count: counts?.all }, ...STATUS_ORDER.map((s) => ({
    value: s, label: STATUS[s].label, count: counts?.[s],
  }))];

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h6">Yêu cầu của tôi</Typography>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          {loadedAt && <Typography variant="caption" color="text.secondary">Cập nhật {formatTime(loadedAt)}</Typography>}
          <Tooltip title="Tải lại">
            <IconButton onClick={load} size="small" aria-label="Tải lại"><RefreshIcon /></IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {filters.map((f) => (
          <Chip
            key={f.value || 'all'}
            label={f.count !== undefined ? `${f.label} (${f.count})` : f.label}
            color={status === f.value ? 'primary' : (f.value === 'het_thung' && f.count > 0 ? 'error' : 'default')}
            variant={status === f.value ? 'filled' : 'outlined'}
            onClick={() => { setStatus(f.value); setPage(1); }}
          />
        ))}
      </Stack>

      {counts?.het_thung > 0 && status !== 'het_thung' && (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={() => { setStatus('het_thung'); setPage(1); }}>Xem</Button>}
        >
          Có <strong>{counts.het_thung}</strong> yêu cầu bị Stock trả về do <strong>hết hàng</strong>.
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {!data && !error && <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress /></Box>}
      {data && data.items.length === 0 && (
        <Card><CardContent sx={{ textAlign: 'center', py: 5, color: 'text.secondary' }}>Chưa có yêu cầu nào.</CardContent></Card>
      )}

      {data?.items.map((r) => {
        const isOut = r.status === 'het_thung';
        return (
        <Card
          key={r.id}
          sx={{
            borderLeft: 4,
            borderLeftColor: `${STATUS[r.status]?.color}.main`,
            // Hết hàng: cả thẻ viền + nền đỏ nhạt để công nhân thấy ngay đơn bị trả về.
            ...(isOut && { border: 2, borderLeft: 6, borderColor: 'error.main', bgcolor: 'rgba(211, 47, 47, 0.05)' }),
          }}
        >
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, wordBreak: 'break-all' }}>JO {r.jo}</Typography>
                <Typography variant="body2" color="text.secondary">#{r.id} · Line {r.line} · {formatDateTime(r.createdAt)}</Typography>
              </Box>
              <StatusChip status={r.status} />
            </Stack>
            <Typography component="div" variant="body2">
              {r.itemType && r.itemType !== DEFAULT_ITEM_TYPE && <ItemTypeChip type={r.itemType} sx={{ mr: 0.75, height: 22 }} />}
              <strong>{r.cartonSpec}</strong> — Số lượng: <strong>{formatNumber(r.quantity)} {r.unit || 'thùng'}</strong>
            </Typography>
            {isOut ? (
              <Alert severity="error" sx={{ mt: 1 }}>
                <strong>Hết hàng — Stock trả về.</strong> Lý do: {r.stockNote}
              </Alert>
            ) : r.stockNote && (
              <Typography variant="body2" sx={{ mt: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
                Stock ghi chú: {r.stockNote}
              </Typography>
            )}
            {r.status !== 'moi' && r.statusUpdatedAt && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {{ hoan_thanh: 'Hoàn thành', het_thung: 'Báo hết hàng' }[r.status] || 'Bắt đầu xử lý'} lúc{' '}
                {formatDateTime(r.statusUpdatedAt)}
                {r.statusUpdatedBy ? ` — ${r.statusUpdatedBy}` : ''}
              </Typography>
            )}
            {canDelete(r) && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setDeleting(r)}>
                  Xóa
                </Button>
              </Box>
            )}
          </CardContent>
        </Card>
        );
      })}

      {data && data.total > PAGE_SIZE && (
        <Pagination
          count={Math.ceil(data.total / PAGE_SIZE)}
          page={page}
          onChange={(_e, p) => setPage(p)}
          color="primary"
          sx={{ alignSelf: 'center' }}
        />
      )}

      <DeleteRequestDialog
        request={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => { setDeleting(null); load(); }}
      />
    </Stack>
  );
}
