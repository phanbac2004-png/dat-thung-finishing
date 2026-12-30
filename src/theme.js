import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    primary: { main: '#16365C', light: '#2E5A8A', dark: '#0C2140', contrastText: '#FFFFFF' },
    secondary: { main: '#B8742A', contrastText: '#FFFFFF' },
    warning: { main: '#D97706' },
    info: { main: '#2563EB' },
    success: { main: '#15803D' },
    background: { default: '#F2F4F7', paper: '#FFFFFF' },
    text: { primary: '#1A2433', secondary: '#5B6677' },
    divider: '#E1E5EB',
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700 },
    subtitle1: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderColor: '#E1E5EB' } },
    },
    MuiTableCell: {
      styleOverrides: {
        head: { fontWeight: 700, backgroundColor: '#F7F8FA', color: '#3A4556', whiteSpace: 'nowrap' },
      },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
  },
});
