import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// Never let an inherited Vercel preview credential connect this test build to the league.
const sandbox =
  (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "production") ||
  process.env.VERCEL_ENV === "preview" ||
  process.env.TOURNAMENT_SANDBOX === "yes";
export default defineConfig({
  plugins: [react()],
  define: sandbox
    ? {
        "import.meta.env.VITE_TOURNAMENT_SANDBOX": '"yes"',
        "import.meta.env.VITE_SUPABASE_URL": '""',
        "import.meta.env.VITE_SUPABASE_ANON_KEY": '""',
      }
    : {},
});
