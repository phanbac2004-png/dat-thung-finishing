/** Nhãn loại vật tư (Thùng carton / Băng dính / Giấy in / Túi bóng khí / Khác). */
import { Chip } from '@mui/material';
import { DEFAULT_ITEM_TYPE, ITEM_TYPES } from '../constants.js';

export function itemTypeLabel(type) {
  return ITEM_TYPES[type]?.label ?? ITEM_TYPES[DEFAULT_ITEM_TYPE].label;
}

export function ItemTypeChip({ type, size = 'small', sx }) {
  const isCarton = !type || type === DEFAULT_ITEM_TYPE;
  return (
    <Chip
      size={size}
      label={itemTypeLabel(type)}
      color={isCarton ? 'default' : 'secondary'}
      variant="outlined"
      sx={{ fontWeight: 600, ...sx }}
    />
  );
}
