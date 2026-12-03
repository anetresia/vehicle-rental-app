import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command }) => ({
  plugins: [react()],

  // Local development:
  // http://localhost:5173/

  // GitHub Pages build:
  // /vehicle-rental-app/
  base: command === "build" ? "/vehicle-rental-app/" : "/",
}));