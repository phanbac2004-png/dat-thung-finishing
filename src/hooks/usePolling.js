import { useEffect, useRef } from 'react';

/**
 * Gọi `callback` mỗi `intervalMs` khi tab đang hiển thị, và gọi ngay khi người dùng quay
 * lại tab — cách đồng bộ dữ liệu giữa các tài khoản (Vercel serverless không giữ được
 * kết nối WebSocket lâu dài).
 */
export function usePolling(callback, intervalMs, enabled = true) {
  const saved = useRef(callback);
  useEffect(() => { saved.current = callback; }, [callback]);

  useEffect(() => {
    if (!enabled) return undefined;
    const tick = () => { if (document.visibilityState === 'visible') saved.current(); };
    const id = setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [intervalMs, enabled]);
}
