/**
 * Form đặt vật tư của Công nhân: Loại vật tư (Thùng carton / Băng dính / Giấy in / Túi bóng khí /
 * Khác) -> Line (lấy từ Plan) -> JO (chọn từ Plan của Line, hoặc tự gõ nếu Plan không còn JO đó)
 * -> Tên / quy cách -> Số lượng (+ đơn vị với vật tư không phải thùng). Kiểm tra trên giao diện để báo lỗi sớm, nhưng
 * Backend vẫn kiểm tra lại toàn bộ khi nhận.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, CircularProgress, MenuItem, Stack, TextField, Typography,
  createFilterOptions,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import SendIcon from '@mui/icons-material/Send';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { Link as RouterLink } from 'react-router-dom';
import { planApi, requestsApi } from '../../api/services.js';
import { useNotify } from '../../components/Notifier.jsx';
import { itemTypeLabel } from '../../components/ItemTypeChip.jsx';
import { DEFAULT_ITEM_TYPE, ITEM_TYPE_ORDER, ITEM_TYPES, MAX_QUANTITY } from '../../constants.js';
import { formatDateTime } from '../../utils/format.js';

const EMPTY = { itemType: DEFAULT_ITEM_TYPE, line: '', jo: '', cartonSpec: '', quantity: '', unit: ITEM_TYPES[DEFAULT_ITEM_TYPE].units[0] };
const filterJos = createFilterOptions({ limit: 50 });

/** Giống JO_RE ở requests.service: JO tự gõ (không có trong Plan). */
const JO_RE = /^[A-Z0-9][A-Z0-9-]{3,49}$/;

const joShort = (full) => (full.length > 4 ? full.slice(0, -4) : full);

/** Giống plan.service matchJosInLine: khớp đúng JO đầy đủ được ưu tiên, sau đó tới JO rút gọn. */
function matchJos(jo, jos) {
  if (!jo || !jos) return null;
  if (jos.includes(jo)) return [jo];
  return jos.filter((full) => joShort(full) === jo);
}

function validate(form, jos) {
  const errors = {};
  const jo = form.jo.trim().toUpperCase();
  const matches = matchJos(jo, jos);
  if (!form.line) errors.line = 'Vui lòng chọn Line.';
  if (!jo) errors.jo = 'Vui lòng nhập Tên JO.';
  else if (matches && matches.length === 0 && !JO_RE.test(jo)) {
    // JO ngoài Plan vẫn được gửi, chỉ kiểm tra định dạng.
    errors.jo = 'Tên JO chỉ gồm chữ không dấu, số, dấu gạch ngang (4–50 ký tự).';
  } else if (matches && matches.length > 1) {
    errors.jo = `JO rút gọn "${jo}" khớp ${matches.length} JO: ${matches.join(', ')}. Vui lòng chọn JO đầy đủ trong danh sách.`;
  }
  if (!form.cartonSpec.trim()) errors.cartonSpec = `Vui lòng nhập ${ITEM_TYPES[form.itemType].specLabel}.`;
  if (form.itemType !== DEFAULT_ITEM_TYPE && !form.unit.trim()) errors.unit = 'Vui lòng nhập đơn vị.';
  const qty = Number(form.quantity);
  if (!form.quantity) errors.quantity = 'Vui lòng nhập Số lượng.';
  else if (!Number.isInteger(qty) || qty <= 0) errors.quantity = 'Số lượng phải là số nguyên lớn hơn 0.';
  else if (qty > MAX_QUANTITY) errors.quantity = `Số lượng tối đa ${MAX_QUANTITY.toLocaleString('vi-VN')}.`;
  return errors;
}

export default function OrderForm() {
  const notify = useNotify();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [lines, setLines] = useState(null);
  const [linesError, setLinesError] = useState('');
  const [josByLine, setJosByLine] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [lastSent, setLastSent] = useState(null);

  useEffect(() => {
    planApi.lines()
      .then((d) => setLines(d.lines))
      .catch((err) => { setLines([]); setLinesError(err.message); });
  }, []);

  useEffect(() => {
    if (!form.line || josByLine[form.line]) return;
    planApi.jos(form.line)
      .then((d) => setJosByLine((m) => ({ ...m, [form.line]: d.jos })))
      .catch((err) => notify(err.message, 'error'));
  }, [form.line, josByLine, notify]);

  const jos = form.line ? josByLine[form.line] : undefined;
  const joOptions = useMemo(() => jos ?? [], [jos]);
  // JO rút gọn khớp đúng 1 JO -> cho công nhân thấy JO đầy đủ sẽ được lưu.
  const typedJo = form.jo.trim().toUpperCase();
  const resolvedMatches = matchJos(typedJo, jos);
  const resolvedFull = resolvedMatches?.length === 1 && resolvedMatches[0] !== typedJo ? resolvedMatches[0] : null;
  // JO không có trong Plan của Line (Plan đã bỏ JO đó): vẫn cho gửi, chỉ nhắc kiểm tra kỹ.
  const outsidePlan = Boolean(typedJo) && resolvedMatches?.length === 0;

  const setField = (name, value, { keepNotice = false } = {}) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
    if (!keepNotice) setLastSent(null);
  };

  const handleReset = () => {
    setForm({ ...EMPTY, itemType: form.itemType, unit: ITEM_TYPES[form.itemType].units[0] });
    setErrors({});
    setLastSent(null);
  };

  // Đổi loại vật tư: đặt lại tên/quy cách và đơn vị theo loại mới, giữ Line + JO + số lượng.
  const chooseItemType = (itemType) => {
    if (itemType === form.itemType) return;
    setForm((f) => ({ ...f, itemType, cartonSpec: '', unit: ITEM_TYPES[itemType].units[0] }));
    setErrors((e) => ({ ...e, cartonSpec: undefined, unit: undefined }));
    setLastSent(null);
  };
  const item = ITEM_TYPES[form.itemType];
  const isCarton = form.itemType === DEFAULT_ITEM_TYPE;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form, jos);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    try {
      const { request } = await requestsApi.create({
        itemType: form.itemType,
        line: form.line,
        jo: form.jo.trim().toUpperCase(),
        cartonSpec: form.cartonSpec.trim(),
        quantity: Number(form.quantity),
        unit: form.unit.trim(),
      });
      notify(`Đã gửi yêu cầu đặt ${item.label.toLowerCase()} thành công!`);
      setLastSent(request);
      // Giữ lại Line + loại vật tư vì công nhân thường đặt tiếp cho cùng Line.
      setForm({ ...EMPTY, line: form.line, itemType: form.itemType, unit: item.units[0] });
      setErrors({});
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const noPlan = lines !== null && lines.length === 0;

  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1.5}
          sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'flex-start' }, mb: 2.5 }}
        >
          <Box>
            <Typography variant="h6" sx={{ mb: 0.5 }}>Phiếu đặt {item.label.toLowerCase()}</Typography>
            <Typography variant="body2" color="text.secondary">
              Chọn loại vật tư, điền đầy đủ các ô có dấu * rồi nhấn “Gửi yêu cầu”.
            </Typography>
          </Box>
          {/* Loại vật tư: mỗi yêu cầu đặt 1 loại. */}
          <Stack
            direction="row"
            spacing={1}
            useFlexGap
            role="radiogroup"
            aria-label="Loại vật tư"
            sx={{ flexWrap: 'wrap', justifyContent: { xs: 'flex-start', md: 'flex-end' } }}
          >
            {ITEM_TYPE_ORDER.map((t) => {
              const selected = form.itemType === t;
              return (
                <Chip
                  key={t}
                  role="radio"
                  aria-checked={selected}
                  aria-label={ITEM_TYPES[t].label}
                  label={ITEM_TYPES[t].label}
                  icon={selected ? <CheckIcon /> : undefined}
                  color={selected ? 'primary' : 'default'}
                  variant={selected ? 'filled' : 'outlined'}
                  onClick={() => chooseItemType(t)}
                  disabled={submitting}
                  sx={{ fontWeight: selected ? 700 : 500, fontSize: 14, height: 36, px: 0.5 }}
                />
              );
            })}
          </Stack>
        </Stack>

        {lastSent && (
          <Alert severity="success" sx={{ mb: 2.5 }}>
            <strong>Đã gửi yêu cầu #{lastSent.id}</strong> lúc {formatDateTime(lastSent.createdAt)} — JO {lastSent.jo},
            Line {lastSent.line}, {itemTypeLabel(lastSent.itemType)}: {lastSent.cartonSpec} × {lastSent.quantity} {lastSent.unit}.{' '}
            <RouterLink to="/cong-nhan/yeu-cau">Theo dõi trạng thái</RouterLink>
          </Alert>
        )}
        {linesError && <Alert severity="error" sx={{ mb: 2.5 }}>{linesError}</Alert>}
        {noPlan && !linesError && (
          <Alert severity="warning" sx={{ mb: 2.5 }}>
            Hệ thống chưa có dữ liệu Plan nên chưa chọn được Line. Vui lòng báo Admin tải Plan.
          </Alert>
        )}

        <Box component="form" onSubmit={handleSubmit} noValidate>
          <Stack spacing={2.5}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5}>
              <TextField
                select
                required
                label="Line"
                value={form.line}
                onChange={(e) => setField('line', e.target.value)}
                error={Boolean(errors.line)}
                helperText={errors.line || 'Danh sách Line lấy từ Plan sản xuất'}
                disabled={lines === null || noPlan}
                sx={{ width: { xs: '100%', sm: 200 }, flexShrink: 0 }}
              >
                {(lines ?? []).map((l) => <MenuItem key={l} value={l}>Line {l}</MenuItem>)}
              </TextField>

              <Autocomplete
                freeSolo
                fullWidth
                options={joOptions}
                filterOptions={filterJos}
                inputValue={form.jo}
                // reason 'reset' = MUI tự đặt lại ô (vd sau khi gửi xong) -> không ẩn thông báo thành công.
                onInputChange={(_e, value, reason) => setField('jo', value.toUpperCase(), { keepNotice: reason === 'reset' })}
                disabled={!form.line}
                loading={Boolean(form.line) && !jos}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    required
                    label="Tên JO"
                    error={Boolean(errors.jo)}
                    helperText={
                      errors.jo
                      || (resolvedFull && `Sẽ lưu JO đầy đủ: ${resolvedFull}`)
                      || (outsidePlan && `JO này không có trong Plan của Line ${form.line} — vẫn gửi được, hãy kiểm tra kỹ JO.`)
                      || (form.line ? `Chọn JO trong danh sách hoặc tự gõ JO` : 'Chọn Line trước để nhập JO')
                    }
                    slotProps={{
                      ...params.slotProps,
                      formHelperText: { sx: outsidePlan && !errors.jo ? { color: 'warning.dark', fontWeight: 600 } : undefined },
                      htmlInput: { ...params.slotProps?.htmlInput, autoCapitalize: 'characters', maxLength: 50 },
                    }}
                  />
                )}
              />
            </Stack>

            <TextField
              required
              label={item.specLabel}
              placeholder={item.placeholder}
              value={form.cartonSpec}
              onChange={(e) => setField('cartonSpec', e.target.value)}
              error={Boolean(errors.cartonSpec)}
              helperText={errors.cartonSpec}
              fullWidth
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />

            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
              <TextField
                required
                label={isCarton ? 'Số lượng thùng' : 'Số lượng'}
                value={form.quantity}
                onChange={(e) => setField('quantity', e.target.value.replace(/\D/g, ''))}
                error={Boolean(errors.quantity)}
                helperText={errors.quantity}
                sx={{ width: { xs: '100%', sm: 200 }, flex: { xs: 1, sm: 'none' } }}
                slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]*', maxLength: 6 } }}
              />
              {!isCarton && (
                // Đơn vị: chọn gợi ý theo loại vật tư hoặc tự gõ.
                <Autocomplete
                  freeSolo
                  disableClearable
                  options={item.units}
                  inputValue={form.unit}
                  onInputChange={(_e, value) => setField('unit', value)}
                  sx={{ width: { xs: 130, sm: 160 }, flexShrink: 0 }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      required
                      label="Đơn vị"
                      error={Boolean(errors.unit)}
                      helperText={errors.unit}
                      slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps?.htmlInput, maxLength: 20 } }}
                    />
                  )}
                />
              )}
            </Stack>

            <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'flex-end', pt: 1 }}>
              <Button
                variant="outlined"
                size="large"
                startIcon={<RestartAltIcon />}
                onClick={handleReset}
                disabled={submitting}
              >
                Làm mới thông tin
              </Button>
              <Button
                type="submit"
                variant="contained"
                size="large"
                startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <SendIcon />}
                disabled={submitting || noPlan}
                sx={{ px: 3 }}
              >
                {isCarton ? 'Gửi yêu cầu đặt thùng' : 'Gửi yêu cầu'}
              </Button>
            </Stack>
          </Stack>
        </Box>
      </CardContent>
    </Card>
  );
}
