import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

// API anahtarı localStorage'da durduğu için yayındaki sayfaya sıkı bir CSP ekliyoruz:
// yabancı script çalışamaz, veri yalnızca Gemini'ye ve hava durumu servisine gidebilir.
const csp: Plugin = {
  name: "csp",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      injectTo: "head-prepend",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content: [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "font-src 'self' data:",
          "img-src 'self' data:",
          "connect-src 'self' https://generativelanguage.googleapis.com https://geocoding-api.open-meteo.com https://api.open-meteo.com",
          "base-uri 'none'",
          "form-action 'self'",
        ].join("; "),
      },
    },
  ],
};

export default defineConfig({
  base: "./", // GitHub Pages alt klasöründe de Vercel kökünde de çalışır
  plugins: [react(), csp],
  test: { include: ["tests/unit/**/*.test.ts"], env: { TZ: "Europe/Istanbul" } },
});
