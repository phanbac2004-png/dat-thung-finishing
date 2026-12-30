import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Chạy local: Vite (5191) chuyển /api sang API Express (5190) -> cùng origin như trên Vercel,
// cookie đăng nhập hoạt động giống hệt production.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5191,
    strictPort: true,
    host: true,
    proxy: { '/api': 'http://localhost:5190' },
  },
});
