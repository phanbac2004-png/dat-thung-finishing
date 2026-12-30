/**
 * Hiện bộ thùng (code thùng + kích thước + số thùng + tấm lót/vách) của 1 JO, lấy từ file
 * GhepBoThung Admin đã tải lên. Chỉ dùng ở phía Stock thùng (chi tiết yêu cầu) và trang
 * Bộ thùng của Admin — công nhân không thấy code thùng.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Chip, CircularProgress, Paper, Stack, Typography,
} from '@mui/material';
import { cartonSetsApi } from '../api/services.js';
import { formatNumber } from '../utils/format.js';

/** Gom các dòng cùng code thùng (mỗi code thường có 1 dòng Lót + 1 dòng Vách). */
export function groupCartonSets(items) {
  const groups = [];
  const byKey = new Map();
  for (const it of items) {
    const key = `${it.cartonCode}|${it.cartonSize}`;
    let g = byKey.get(key);
    if (!g) {
      g = { cartonCode: it.cartonCode, cartonSize: it.cartonSize, qtys: [], sheets: [] };
      byKey.set(key, g);
      groups.push(g);
    }
    if (it.cartonQty !== null && !g.qtys.includes(it.cartonQty)) g.qtys.push(it.cartonQty);
    if (it.sheetCode || it.sheetType) g.sheets.push(it);
  }
  return groups;
}

function SheetLine({ s }) {
  const parts = [s.sheetCode, s.sheetSize].filter(Boolean).join(' · ');
  const per = s.sheetsPerCarton !== null ? `${formatNumber(s.sheetsPerCarton)} tấm/thùng` : '';
  const total = s.totalSheets !== null ? `tổng ${formatNumber(s.totalSheets)}` : '';
  return (
    <Typography variant="body2" sx={{ wordBreak: 'break-word' }}>
      <Box component="span" sx={{ fontWeight: 600 }}>{s.sheetType || 'Tấm'}:</Box> {parts}
      {(per || total) && <Box component="span" sx={{ color: 'text.secondary' }}> — {[per, total].filter(Boolean).join(', ')}</Box>}
    </Typography>
  );
}

export default function CartonSetInfo({ jo }) {
  const [state, setState] = useState({ jo: null, items: null, error: '' });

  useEffect(() => {
    if (!jo) return undefined;
    let alive = true;
    setState({ jo, items: null, error: '' });
    cartonSetsApi.byJo(jo)
      .then((d) => { if (alive) setState({ jo, items: d.items, error: '' }); })
      .catch((err) => { if (alive) setState({ jo, items: [], error: err.message }); });
    return () => { alive = false; };
  }, [jo]);

  if (!jo) return null;
  if (state.error) return <Alert severity="warning">Không tải được code thùng của JO {jo}: {state.error}</Alert>;
  if (state.jo !== jo || state.items === null) {
    return (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'text.secondary' }}>
        <CircularProgress size={16} /><Typography variant="body2">Đang tìm code thùng của JO {jo}...</Typography>
      </Stack>
    );
  }
  if (state.items.length === 0) {
    return <Alert severity="info">Chưa có code thùng cho JO {jo} trong file bộ thùng (GhepBoThung).</Alert>;
  }

  const groups = groupCartonSets(state.items);
  const customer = state.items.find((i) => i.customer)?.customer;
  return (
    <Box>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
        <Typography variant="subtitle2">Code thùng của JO {jo}</Typography>
        {customer && <Chip size="small" label={customer} variant="outlined" />}
        {groups.length > 1 && <Chip size="small" color="warning" label={`${groups.length} cỡ thùng`} />}
      </Stack>
      <Stack spacing={1}>
        {groups.map((g) => (
          <Paper key={`${g.cartonCode}|${g.cartonSize}`} variant="outlined" sx={{ p: 1.5 }}>
            <Typography sx={{ fontWeight: 700, wordBreak: 'break-all' }}>{g.cartonCode}</Typography>
            <Typography variant="body2">
              {g.cartonSize || '—'}
              {g.qtys.length > 0 && <> · <strong>{g.qtys.map(formatNumber).join(' / ')}</strong> thùng</>}
            </Typography>
            {g.sheets.map((s, i) => <SheetLine key={i} s={s} />)}
          </Paper>
        ))}
      </Stack>
    </Box>
  );
}
