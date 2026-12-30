import { Chip } from '@mui/material';
import { STATUS } from '../constants.js';

export function StatusChip({ status, size = 'small' }) {
  const s = STATUS[status] || { label: status, color: 'default' };
  return <Chip size={size} color={s.color} label={s.label} variant={status === 'hoan_thanh' ? 'outlined' : 'filled'} />;
}
