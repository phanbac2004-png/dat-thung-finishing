/** Thông báo nhanh (snackbar) dùng chung: const notify = useNotify(); notify('...', 'success'). */
import { createContext, useCallback, useContext, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';

const NotifyContext = createContext(() => {});

export function NotifyProvider({ children }) {
  const [state, setState] = useState({ open: false, message: '', severity: 'success', key: 0 });

  const notify = useCallback((message, severity = 'success') => {
    setState((s) => ({ open: true, message, severity, key: s.key + 1 }));
  }, []);

  const close = (_e, reason) => {
    if (reason === 'clickaway') return;
    setState((s) => ({ ...s, open: false }));
  };

  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <Snackbar
        key={state.key}
        open={state.open}
        autoHideDuration={4500}
        onClose={close}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert onClose={close} severity={state.severity} variant="filled" sx={{ width: '100%', fontWeight: 500 }}>
          {state.message}
        </Alert>
      </Snackbar>
    </NotifyContext.Provider>
  );
}

export const useNotify = () => useContext(NotifyContext);
