/** Bộ lọc: tìm theo JO (gõ tới đâu lọc tới đó), loại vật tư, Line, khoảng ngày đặt. */
import { useEffect, useState } from 'react';
import { Box, Button, Card, CardContent, InputAdornment, MenuItem, Stack, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import { ITEM_TYPE_ORDER, ITEM_TYPES } from '../../constants.js';

export const EMPTY_FILTERS = { jo: '', itemType: '', line: '', dateFrom: '', dateTo: '' };

export default function RequestFilters({ value, lines, onChange }) {
  const [joInput, setJoInput] = useState(value.jo);

  // Chờ người dùng ngừng gõ 400ms mới lọc, tránh gọi API theo từng phím.
  useEffect(() => {
    const term = joInput.trim().toUpperCase();
    if (term === value.jo) return undefined;
    const t = setTimeout(() => onChange({ ...value, jo: term }), 400);
    return () => clearTimeout(t);
  }, [joInput, value, onChange]);

  const set = (name) => (e) => onChange({ ...value, [name]: e.target.value });
  const hasFilter = Object.values(value).some(Boolean) || joInput;
  const dateError = value.dateFrom && value.dateTo && value.dateFrom > value.dateTo;

  return (
    <Card>
      <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
        {/* Điện thoại: xếp dọc · Tablet: 2 hàng (JO + Line, rồi khoảng ngày) · Máy tính: 1 hàng */}
        <Box
          sx={{
            display: 'grid',
            gap: 1.5,
            alignItems: 'start',
            // minmax(0, …): cho phép cột co nhỏ hơn bề rộng tối thiểu của ô ngày -> không tràn màn hình điện thoại.
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              sm: 'minmax(0, 1fr) minmax(0, 1fr)',
              md: 'minmax(0, 2fr) minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 2fr) auto',
            },
          }}
        >
          <TextField
            size="small"
            label="Tìm theo JO"
            value={joInput}
            onChange={(e) => setJoInput(e.target.value)}
            slotProps={{
              input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
              htmlInput: { autoCapitalize: 'characters' },
            }}
          />
          <TextField select size="small" label="Loại vật tư" value={value.itemType} onChange={set('itemType')}>
            <MenuItem value="">Tất cả loại</MenuItem>
            {ITEM_TYPE_ORDER.map((t) => <MenuItem key={t} value={t}>{ITEM_TYPES[t].label}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Line" value={value.line} onChange={set('line')}>
            <MenuItem value="">Tất cả Line</MenuItem>
            {lines.map((l) => <MenuItem key={l} value={l}>Line {l}</MenuItem>)}
          </TextField>
          <Stack direction="row" spacing={1.5}>
            <TextField
              size="small"
              type="date"
              label="Từ ngày"
              value={value.dateFrom}
              onChange={set('dateFrom')}
              fullWidth
              sx={{ minWidth: 0 }}
              error={Boolean(dateError)}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: value.dateTo || undefined } }}
            />
            <TextField
              size="small"
              type="date"
              label="Đến ngày"
              value={value.dateTo}
              onChange={set('dateTo')}
              fullWidth
              sx={{ minWidth: 0 }}
              error={Boolean(dateError)}
              helperText={dateError ? 'Phải sau “Từ ngày”' : undefined}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: value.dateFrom || undefined } }}
            />
          </Stack>
          <Button
            variant="text"
            startIcon={<FilterAltOffIcon />}
            disabled={!hasFilter}
            onClick={() => { setJoInput(''); onChange(EMPTY_FILTERS); }}
            sx={{ whiteSpace: 'nowrap', justifySelf: 'end', alignSelf: 'center' }}
          >
            Xóa lọc
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
}
