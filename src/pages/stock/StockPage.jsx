/**
 * Màn hình Stock thùng: nhận toàn bộ yêu cầu đặt thùng, lọc theo JO / Line / ngày /
 * trạng thái, mở chi tiết để chuyển trạng thái và ghi chú. Tự tải lại mỗi 10 giây.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Stack, Typography, IconButton, Tooltip } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { requestsApi } from '../../api/services.js';
import { AppShell } from '../../components/AppShell.jsx';
import { useNotify } from '../../components/Notifier.jsx';
import { POLL_MS } from '../../constants.js';
import { usePolling } from '../../hooks/usePolling.js';
import { formatTime } from '../../utils/format.js';
import StatusSummary from './StatusSummary.jsx';
import RequestFilters, { EMPTY_FILTERS } from './RequestFilters.jsx';
import RequestTable from './RequestTable.jsx';
import RequestDetailDialog from './RequestDetailDialog.jsx';

export default function StockPage() {
  const notify = useNotify();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState(null);
  const [lines, setLines] = useState([]);
  const [error, setError] = useState('');
  const [loadedAt, setLoadedAt] = useState(null);
  const [selected, setSelected] = useState(null);
  // Nhớ TỔNG số yêu cầu lần trước (theo cùng bộ lọc) để báo khi có yêu cầu mới đến.
  // Không dùng số "Mới tiếp nhận": Stock chuyển ngược 1 yêu cầu về "Mới" cũng làm số đó
  // tăng -> báo nhầm. Tổng số chỉ tăng khi công nhân gửi thêm yêu cầu.
  const lastTotal = useRef({ key: null, count: null });

  const load = useCallback(async () => {
    // Khoảng ngày sai: ô ngày đã báo đỏ, không gọi API.
    if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) return;
    try {
      const params = { ...filters, status, page: page + 1, pageSize };
      const [d, l] = await Promise.all([requestsApi.list(params), requestsApi.lines()]);
      const key = JSON.stringify(filters);
      const prev = lastTotal.current;
      if (prev.key === key && prev.count !== null && d.counts.all > prev.count) {
        notify(`Có ${d.counts.all - prev.count} yêu cầu đặt vật tư mới!`, 'info');
      }
      lastTotal.current = { key, count: d.counts.all };
      setData(d);
      setLines(l.lines);
      setError('');
      setLoadedAt(new Date());
    } catch (err) {
      setError(err.message);
    }
  }, [filters, status, page, pageSize, notify]);

  useEffect(() => { load(); }, [load]);
  usePolling(load, POLL_MS.stock);

  const changeFilters = (next) => { setFilters(next); setPage(0); };
  const changeStatus = (next) => { setStatus(next); setPage(0); };

  const handleSaved = (updated) => {
    setSelected(updated);
    load();
  };

  return (
    <AppShell maxWidth="xl">
      <Stack spacing={2}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h5" sx={{ fontSize: { xs: 20, sm: 24 } }}>Yêu cầu đặt vật tư</Typography>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            {loadedAt && (
              <Typography variant="caption" color="text.secondary">Tự cập nhật · {formatTime(loadedAt)}</Typography>
            )}
            <Tooltip title="Tải lại ngay">
              <IconButton onClick={load} aria-label="Tải lại"><RefreshIcon /></IconButton>
            </Tooltip>
          </Stack>
        </Stack>

        <StatusSummary counts={data?.counts} value={status} onChange={changeStatus} />
        <RequestFilters value={filters} lines={lines} onChange={changeFilters} />
        {error && <Alert severity="error">{error}</Alert>}
        <RequestTable
          data={data}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}
          onOpen={setSelected}
        />
      </Stack>

      <RequestDetailDialog
        request={selected}
        onClose={() => setSelected(null)}
        onSaved={handleSaved}
        onDeleted={() => { setSelected(null); load(); }}
      />
    </AppShell>
  );
}
