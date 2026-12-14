import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// 每次构建给产物文件名加一个时间戳后缀：GitHub Pages 的 assets 是按文件名做长缓存的，
// 以前不同内容的构建会撞到同一个文件名，浏览器就一直用旧 JS，用户看不到新功能。
const BUILD_SALT = Date.now().toString(36);

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url))
    }
  },
  build: {
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name]-[hash]-${BUILD_SALT}.js`,
        chunkFileNames: `assets/[name]-[hash]-${BUILD_SALT}.js`,
        assetFileNames: `assets/[name]-[hash]-${BUILD_SALT}[extname]`
      }
    }
  }
});
