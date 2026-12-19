import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// Never let an inherited Vercel preview credential connect this test build to the league.
const sandbox =
  (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "production") ||
  process.env.VERCEL_ENV === "preview" ||
  process.env.TOURNAMENT_SANDBOX === "yes";
export default defineConfig({
  plugins: [react()],
  // Keep stable dependencies and the frozen ratings separately cacheable on releases.
  build: {
    rollupOptions: {
      input: { main: 'index.html', wrapped: 'wrapped.html' },
      output: {
        manualChunks(id) {
          if (id.endsWith('/src/lib/eloCalibration.ts')) return 'elo-calibration';
          if (id.includes('/node_modules/@supabase/')) return 'supabase';
          if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'react';
        },
      },
    },
  },
  define: sandbox
    ? {
        "import.meta.env.VITE_TOURNAMENT_SANDBOX": '"yes"',
        "import.meta.env.VITE_SUPABASE_URL": '""',
        "import.meta.env.VITE_SUPABASE_ANON_KEY": '""',
      }
    : {},
});
