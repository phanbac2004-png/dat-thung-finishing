/**
 * Admin tải file "THV PRODUCTION PLAN" (.xlsm/.xlsx). File được đọc ngay trên trình duyệt,
 * chỉ gửi danh sách Resource Name + JO No lên server — Plan mới thay thế toàn bộ Plan cũ.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, Typography,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { planApi } from '../../api/services.js';
import { useNotify } from '../../components/Notifier.jsx';
import { formatDateTime, formatNumber } from '../../utils/format.js';

export default function PlanPage() {
  const notify = useNotify();
  const fileInput = useRef(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState(null); // { file, rows, totalRows }
  const [busy, setBusy] = useState(''); // '' | 'parse' | 'upload'
  const [result, setResult] = useState(null);

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await planApi.status());
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const handlePick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setResult(null);
    setParsed(null);
    setBusy('parse');
    try {
      // Thư viện đọc Excel khá nặng — chỉ tải khi Admin thực sự chọn file.
      const { parsePlanFile } = await import('../../features/plan/parsePlanFile.js');
      const { rows, totalRows } = await parsePlanFile(file);
      setParsed({ file, rows, totalRows });
    } catch (err) {
      setError(`Không đọc được file: ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  const handleUpload = async () => {
    setBusy('upload');
    setError('');
    try {
      const r = await planApi.importPlan(parsed.file.name, parsed.rows);
      setResult(r);
      setParsed(null);
      notify('Đã cập nhật Plan sản xuất');
      loadStatus();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const last = status?.lastImport;

  return (
    <Stack spacing={2}>
      <Typography variant="h5" sx={{ fontSize: { xs: 20, sm: 24 } }}>Plan sản xuất</Typography>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" sx={{ mb: 1.5 }}>Plan đang dùng</Typography>
          {!status && !error && <CircularProgress size={24} />}
          {status && !last && (
            <Alert severity="warning">Chưa có Plan. Công nhân chưa thể đặt thùng cho tới khi tải Plan lên.</Alert>
          )}
          {last && (
            <Stack spacing={2}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
                <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}>
                  <Typography variant="caption" color="text.secondary">File</Typography>
                  <Typography sx={{ fontWeight: 600, wordBreak: 'break-word' }}>{last.fileName}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Cập nhật lúc</Typography>
                  <Typography sx={{ fontWeight: 600 }}>{formatDateTime(last.importedAt)}</Typography>
                  <Typography variant="body2" color="text.secondary">{last.importedBy}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Số Line</Typography>
                  <Typography sx={{ fontWeight: 700, fontSize: 22 }}>{formatNumber(last.lineCount)}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">Số JO</Typography>
                  <Typography sx={{ fontWeight: 700, fontSize: 22 }}>{formatNumber(last.joCount)}</Typography>
                </Box>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">Số JO theo từng Line</Typography>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5 }}>
                  {status.lines.map((l) => <Chip key={l.line} size="small" variant="outlined" label={`Line ${l.line}: ${l.joCount}`} />)}
                </Stack>
              </Box>
            </Stack>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" sx={{ mb: 0.5 }}>Tải Plan mới</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Chọn file “THV PRODUCTION PLAN” (.xlsm / .xlsx). Hệ thống đọc sheet “Plan”: Line lấy theo số đầu của cột
            “Resource Name” (vd 04AB → Line 4), JO lấy từ cột “JO No”. Plan mới sẽ <strong>thay thế toàn bộ</strong> Plan
            cũ; các yêu cầu đặt thùng đã gửi không bị ảnh hưởng.
          </Typography>

          <input ref={fileInput} type="file" accept=".xlsm,.xlsx,.xls" hidden onChange={handlePick} />
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            {result && (
              <Alert severity="success">
                Đã cập nhật Plan: {formatNumber(result.lineCount)} Line, {formatNumber(result.joCount)} JO
                {result.skipped > 0 && ` (bỏ qua ${formatNumber(result.skipped)} dòng có Resource Name không phải Line, vd BACKUP/ODL)`}.
              </Alert>
            )}
            {parsed && (
              <Alert severity="info">
                Đã đọc <strong>{parsed.file.name}</strong>: {formatNumber(parsed.totalRows)} dòng,{' '}
                {formatNumber(parsed.rows.length)} cặp Resource/JO khác nhau. Nhấn “Cập nhật Plan” để lưu.
              </Alert>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <Button
                variant="outlined"
                startIcon={busy === 'parse' ? <CircularProgress size={16} /> : <UploadFileIcon />}
                onClick={() => fileInput.current?.click()}
                disabled={Boolean(busy)}
              >
                {busy === 'parse' ? 'Đang đọc file...' : 'Chọn file Plan'}
              </Button>
              {parsed && (
                <Button
                  variant="contained"
                  startIcon={busy === 'upload' ? <CircularProgress size={16} color="inherit" /> : <CloudUploadIcon />}
                  onClick={handleUpload}
                  disabled={Boolean(busy)}
                >
                  Cập nhật Plan
                </Button>
              )}
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
