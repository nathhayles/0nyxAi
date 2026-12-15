import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
export default defineConfig({ plugins: [react()], resolve: { alias: { "@shared": path.resolve("./shared") } }, optimizeDeps: { entries: ["test/e2e/batch5-harness/harness.html"] } });
