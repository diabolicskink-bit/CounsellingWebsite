import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { articleEditorPlugin } from "./scripts/dev/articleEditorPlugin.ts";
import { designSystemPlugin } from "./scripts/dev/designSystemPlugin.ts";
import { zandaPlugin } from "./scripts/dev/zandaPlugin.ts";

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), articleEditorPlugin(), designSystemPlugin(), zandaPlugin()],
  build: isSsrBuild
    ? {
        copyPublicDir: false,
        emptyOutDir: true,
        outDir: ".prerender/server",
        rollupOptions: {
          output: {
            entryFileNames: "entry-server.js",
          },
        },
      }
    : undefined,
  server: {
    allowedHosts: [".trycloudflare.com"],
  },
  preview: {
    allowedHosts: [".trycloudflare.com"],
  },
}));
