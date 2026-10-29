import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "build",
    rolldownOptions: {
      output: {
        // Libraries change rarely, so splitting them out lets browsers keep
        // them cached across deploys that only change application code.
        codeSplitting: {
          groups: [
            {
              name: "maplibre",
              test: /node_modules[\\/]maplibre-gl/,
              priority: 3,
            },
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
              priority: 2,
            },
            {
              name: "vendor",
              test: /node_modules/,
              priority: 1,
            },
          ],
        },
      },
    },
  },
  server: {
    port: 3000,
  },
  optimizeDeps: {
    force: true,
  },
});
