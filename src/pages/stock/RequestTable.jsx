/**
 * Danh sách yêu cầu, tự đổi cách hiển thị theo kích thước màn hình:
 *  - Điện thoại (< 600px): mỗi yêu cầu 1 thẻ, 1 cột.
 *  - Tablet (600–899px): thẻ xếp 2 cột (bảng 8 cột không đủ chỗ, sẽ phải vuốt ngang).
 *  - Máy tính (>= 900px): bảng STT · Ngày đặt · JO · Line · Vật tư/Quy cách · Số lượng ·
 *    Người đặt · Trạng thái, co giãn vừa màn hình (tên thùng dài tự xuống dòng, tối đa 2 dòng).
 */
import {
  Box, Button, Card, CardActionArea, CircularProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { ItemTypeChip } from '../../components/ItemTypeChip.jsx';
import { StatusChip } from '../../components/StatusChip.jsx';
import { DEFAULT_ITEM_TYPE } from '../../constants.js';
import { formatDateTime, formatNumber } from '../../utils/format.js';

const NEW_ACCENT = '#D97706';
const NEW_BG = 'rgba(217, 119, 6, 0.06)';
const OUT_ACCENT = '#D32F2F';
const OUT_BG = 'rgba(211, 47, 47, 0.06)';

/** Viền trái + nền: cam cho yêu cầu Mới, đỏ cho Hết hàng. */
function highlight(status) {
  if (status === 'moi') return { accent: NEW_ACCENT, bg: NEW_BG };
  if (status === 'het_thung') return { accent: OUT_ACCENT, bg: OUT_BG };
  return null;
}

/** Thùng carton là loại mặc định -> không gắn nhãn cho đỡ rối; vật tư khác có nhãn loại. */
const isCarton = (r) => !r.itemType || r.itemType === DEFAULT_ITEM_TYPE;
const formatQty = (r) => `${formatNumber(r.quantity)} ${r.unit || 'thùng'}`;

const clamp2 = {
  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word',
};

function RequestCards({ items, offset, onOpen }) {
  if (items.length === 0) {
    return <Card sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>Không có yêu cầu nào phù hợp.</Card>;
  }
  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
      {items.map((r, i) => {
        const hl = highlight(r.status);
        return (
          <Card
            key={r.id}
            sx={{ boxShadow: hl ? `inset 4px 0 0 ${hl.accent}` : undefined, bgcolor: hl?.bg }}
          >
            <CardActionArea onClick={() => onOpen(r)} sx={{ p: 1.5, height: '100%' }}>
              <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700, wordBreak: 'break-all' }}>
                    <Box component="span" sx={{ color: 'text.secondary', fontWeight: 500 }}>{offset + i + 1}. </Box>{r.jo}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">Line {r.line} · {formatDateTime(r.createdAt)}</Typography>
                </Box>
                <StatusChip status={r.status} />
              </Stack>
              <Typography component="div" variant="body2" sx={{ mt: 0.75, wordBreak: 'break-word' }}>
                {!isCarton(r) && <ItemTypeChip type={r.itemType} sx={{ mr: 0.75, height: 22 }} />}
                <strong>{r.cartonSpec}</strong> — SL: <strong>{formatQty(r)}</strong>
              </Typography>
              <Typography variant="body2" color="text.secondary">Người đặt: {r.createdBy.name}</Typography>
            </CardActionArea>
          </Card>
        );
      })}
    </Box>
  );
}

function RequestRows({ items, offset, onOpen, showDetailButton }) {
  const colCount = showDetailButton ? 9 : 8;
  return (
    <TableContainer>
      <Table size="small" sx={{ '& td, & th': { py: 1.25, px: 1.25 } }}>
        <TableHead>
          <TableRow>
            <TableCell align="center" sx={{ width: 48 }}>STT</TableCell>
            <TableCell>Ngày đặt</TableCell>
            <TableCell>JO</TableCell>
            <TableCell>Line</TableCell>
            <TableCell sx={{ width: '28%' }}>Vật tư / Quy cách</TableCell>
            <TableCell align="right">Số lượng</TableCell>
            <TableCell>Người đặt</TableCell>
            <TableCell>Trạng thái</TableCell>
            {showDetailButton && <TableCell align="right" />}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.length === 0 && (
            <TableRow>
              <TableCell colSpan={colCount} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                Không có yêu cầu nào phù hợp.
              </TableCell>
            </TableRow>
          )}
          {items.map((r, i) => {
            const hl = highlight(r.status);
            return (
              <TableRow
                key={r.id}
                hover
                onClick={() => onOpen(r)}
                sx={{
                  cursor: 'pointer',
                  bgcolor: hl?.bg,
                  '& td:first-of-type': { boxShadow: hl ? `inset 4px 0 0 ${hl.accent}` : undefined },
                }}
              >
                <TableCell align="center">{offset + i + 1}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(r.createdAt)}</TableCell>
                <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.jo}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>Line {r.line}</TableCell>
                <TableCell>
                  {!isCarton(r) && <ItemTypeChip type={r.itemType} sx={{ mb: 0.5, height: 22 }} />}
                  <Typography variant="body2" title={r.cartonSpec} sx={clamp2}>{r.cartonSpec}</Typography>
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                  {formatQty(r)}
                </TableCell>
                <TableCell>{r.createdBy.name}</TableCell>
                <TableCell><StatusChip status={r.status} /></TableCell>
                {showDetailButton && (
                  <TableCell align="right">
                    <Button size="small" onClick={(e) => { e.stopPropagation(); onOpen(r); }}>Chi tiết</Button>
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export default function RequestTable({ data, page, pageSize, onPageChange, onPageSizeChange, onOpen }) {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('md')); // điện thoại + tablet
  const wide = useMediaQuery(theme.breakpoints.up('lg'));      // đủ chỗ cho nút "Chi tiết"

  if (!data) {
    return <Card sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Card>;
  }

  const offset = page * pageSize;
  const pagination = (
    <TablePagination
      component="div"
      count={data.total}
      page={page}
      rowsPerPage={pageSize}
      rowsPerPageOptions={[10, 25, 50, 100]}
      onPageChange={(_e, p) => onPageChange(p)}
      onRowsPerPageChange={(e) => onPageSizeChange(Number(e.target.value))}
      labelRowsPerPage="Số dòng:"
      labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
    />
  );

  if (compact) {
    return (
      <Stack spacing={1.5}>
        <RequestCards items={data.items} offset={offset} onOpen={onOpen} />
        {data.total > 0 && <Card>{pagination}</Card>}
      </Stack>
    );
  }

  return (
    <Card>
      <RequestRows items={data.items} offset={offset} onOpen={onOpen} showDetailButton={wide} />
      <Box sx={{ borderTop: 1, borderColor: 'divider' }}>{pagination}</Box>
    </Card>
  );
}
