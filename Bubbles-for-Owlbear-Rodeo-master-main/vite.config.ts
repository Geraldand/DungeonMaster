import { resolve } from "path";
import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // 必須加入這段 server 設定，Owlbear Rodeo 才能跨域(CORS)讀取你的本地檔案
  server: {
    port: 5173,
    cors: true,
    headers: {
      "Access-Control-Allow-Origin": "*",
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        background: resolve(__dirname, "src/background/background.html"),
        action: resolve(__dirname, "src/action/action.html"),
        settings: resolve(__dirname, "src/settings/settings.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("@radix-ui/")) {
            return "vendor-radix";
          }
          if (id.includes("lucide-react") || id.includes("react-icons")) {
            return "vendor-icons";
          }
          if (id.includes("@owlbear-rodeo/sdk")) {
            return "vendor-obr";
          }
          if (id.includes("node_modules/react")) {
            return "vendor-react";
          }
        },
      },
    },
  },
  // 將 base 改為相對路徑 './'，無論是 localhost、Netlify 還是 GitHub Pages 都不會出錯
  base: "./",
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
