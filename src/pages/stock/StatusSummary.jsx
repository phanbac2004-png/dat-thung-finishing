/** 5 ô thống kê (Tất cả / Mới / Đang xử lý / Hoàn thành / Hết hàng) — bấm vào để lọc theo trạng thái. */
import { Box, Card, CardActionArea, Typography } from '@mui/material';
import { STATUS, STATUS_ORDER } from '../../constants.js';
import { formatNumber } from '../../utils/format.js';

const ITEMS = [
  { value: '', label: 'Tất cả yêu cầu', color: 'primary' },
  ...STATUS_ORDER.map((s) => ({ value: s, label: STATUS[s].label, color: STATUS[s].color })),
];

export default function StatusSummary({ counts, value, onChange }) {
  return (
    // Điện thoại: "Tất cả" 1 hàng riêng + 2×2 · Tablet: 3 + 2 · Máy tính: 5 ô 1 hàng.
    <Box
      sx={{
        display: 'grid',
        gap: 1.5,
        gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', md: 'repeat(5, minmax(0, 1fr))' },
      }}
    >
      {ITEMS.map((item) => {
        const active = value === item.value;
        const count = counts ? counts[item.value || 'all'] : null;
        return (
          <Card
            key={item.label}
            sx={{
              gridColumn: item.value === '' ? { xs: '1 / -1', sm: 'auto' } : undefined,
              borderColor: active ? `${item.color}.main` : undefined,
              borderWidth: active ? 2 : 1,
              bgcolor: active ? 'background.paper' : undefined,
            }}
          >
            <CardActionArea onClick={() => onChange(item.value)} sx={{ p: { xs: 1.5, sm: 2 } }} aria-pressed={active}>
              <Typography variant="body2" sx={{ color: `${item.color}.main`, fontWeight: 600 }}>{item.label}</Typography>
              <Typography sx={{ fontSize: { xs: 26, sm: 32 }, fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>
                {count === null ? '–' : formatNumber(count)}
              </Typography>
            </CardActionArea>
          </Card>
        );
      })}
    </Box>
  );
}
