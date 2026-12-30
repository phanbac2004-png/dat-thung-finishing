/**
 * Admin tải file "GhepBoThung.xlsx" (bộ thùng – vách / lót theo JO) từ SharePoint lên.
 * File được đọc ngay trên trình duyệt, chỉ gửi các dòng dữ liệu lên server — file mới
 * thay thế toàn bộ dữ liệu cũ. Kèm ô tra thử 1 JO.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, CircularProgress, InputAdornment, Stack, TextField, Typography,
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import SearchIcon from '@mui/icons-material/Search';
import { cartonSetsApi } from '../../api/services.js';
import { useNotify } from '../../components/Notifier.jsx';
import CartonSetInfo from '../../components/CartonSetInfo.jsx';
import { formatDateTime, formatNumber } from '../../utils/format.js';

function Stat({ label, children, wide }) {
  return (
    <Box sx={{ gridColumn: wide ? { xs: '1 / -1', md: 'auto' } : undefined, minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      {children}
    </Box>
  );
}

export default function CartonSetPage() {
  const notify = useNotify();
  const fileInput = useRef(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState(null); // { file, rows, joCount, sheetName }
  const [busy, setBusy] = useState(''); // '' | 'parse' | 'upload'
  const [result, setResult] = useState(null);
  const [lookupInput, setLookupInput] = useState('');
  const [lookupJo, setLookupJo] = useState('');

  const loadStatus = useCallback(async () => {
    try {
      setStatus(await cartonSetsApi.status());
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
      const { parseCartonSetFile } = await import('../../features/cartonSets/parseCartonSetFile.js');
      setParsed({ file, ...(await parseCartonSetFile(file)) });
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
      const r = await cartonSetsApi.importFile(parsed.file.name, parsed.rows);
      setResult(r);
      setParsed(null);
      notify('Đã cập nhật bộ thùng');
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
      <Typography variant="h5" sx={{ fontSize: { xs: 20, sm: 24 } }}>Bộ thùng theo JO</Typography>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" sx={{ mb: 1.5 }}>Dữ liệu đang dùng</Typography>
          {!status && !error && <CircularProgress size={24} />}
          {status && !last && (
            <Alert severity="warning">Chưa có dữ liệu bộ thùng. Công nhân sẽ chưa thấy code thùng khi chọn JO.</Alert>
          )}
          {last && (
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
              <Stat label="File" wide><Typography sx={{ fontWeight: 600, wordBreak: 'break-word' }}>{last.fileName}</Typography></Stat>
              <Stat label="Cập nhật lúc">
                <Typography sx={{ fontWeight: 600 }}>{formatDateTime(last.importedAt)}</Typography>
                <Typography variant="body2" color="text.secondary">{last.importedBy}</Typography>
              </Stat>
              <Stat label="Số JO"><Typography sx={{ fontWeight: 700, fontSize: 22 }}>{formatNumber(last.joCount)}</Typography></Stat>
              <Stat label="Số dòng"><Typography sx={{ fontWeight: 700, fontSize: 22 }}>{formatNumber(last.rowCount)}</Typography></Stat>
            </Box>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" sx={{ mb: 0.5 }}>Tải file bộ thùng mới</Typography>
          <Typography variant="body2" color="text.secondary" component="div" sx={{ mb: 2 }}>
            Mở file <strong>GhepBoThung</strong> trên SharePoint → <em>File → Tạo bản sao → Tải xuống bản sao</em>, rồi chọn
            file vừa tải ở đây. Hệ thống đọc các cột JO, Subcode thùng, Kích thước thùng, Số thùng, Loại tấm, Subcode tấm,
            Kích thước tấm, Tấm / thùng, Tổng tấm. File mới sẽ <strong>thay thế toàn bộ</strong> dữ liệu cũ.
          </Typography>

          <input ref={fileInput} type="file" accept=".xlsx,.xlsm,.xls" hidden onChange={handlePick} />
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            {result && (
              <Alert severity="success">
                Đã cập nhật bộ thùng: {formatNumber(result.joCount)} JO, {formatNumber(result.rowCount)} dòng
                {result.skipped > 0 && ` (bỏ qua ${formatNumber(result.skipped)} dòng thiếu JO hoặc code thùng)`}.
              </Alert>
            )}
            {parsed && (
              <Alert severity="info">
                Đã đọc <strong>{parsed.file.name}</strong> (sheet “{parsed.sheetName}”): {formatNumber(parsed.rows.length)} dòng,{' '}
                {formatNumber(parsed.joCount)} JO. Nhấn “Cập nhật bộ thùng” để lưu.
              </Alert>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <Button
                variant="outlined"
                startIcon={busy === 'parse' ? <CircularProgress size={16} /> : <UploadFileIcon />}
                onClick={() => fileInput.current?.click()}
                disabled={Boolean(busy)}
              >
                {busy === 'parse' ? 'Đang đọc file...' : 'Chọn file GhepBoThung'}
              </Button>
              {parsed && (
                <Button
                  variant="contained"
                  startIcon={busy === 'upload' ? <CircularProgress size={16} color="inherit" /> : <CloudUploadIcon />}
                  onClick={handleUpload}
                  disabled={Boolean(busy)}
                >
                  Cập nhật bộ thùng
                </Button>
              )}
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="subtitle1" sx={{ mb: 1.5 }}>Tra code thùng theo JO</Typography>
          <Stack
            component="form"
            direction="row"
            spacing={1.5}
            sx={{ mb: 2 }}
            onSubmit={(e) => { e.preventDefault(); setLookupJo(lookupInput.trim().toUpperCase()); }}
          >
            <TextField
              size="small"
              placeholder="VD: 25M00795HK18"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value.toUpperCase())}
              sx={{ flex: 1, maxWidth: 360 }}
              slotProps={{
                input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
                htmlInput: { maxLength: 50, autoCapitalize: 'characters' },
              }}
            />
            <Button type="submit" variant="contained" disabled={!lookupInput.trim()}>Tra</Button>
          </Stack>
          {lookupJo && <CartonSetInfo jo={lookupJo} />}
        </CardContent>
      </Card>
    </Stack>
  );
}
