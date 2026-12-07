import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import path from "path";
import { version } from "./package.json";

export default defineConfig(({ mode }) => {
  const production = mode === "production";
  const filename = production ? ".env" : ".env.development";
  const fileEnv = existsSync(filename) ? parseEnv(readFileSync(filename, "utf8")) : {};
  const value = (key: string) => (process.env[key] ?? fileEnv[key])?.trim();
  const apiUrl = value("VITE_API_URL") || (production ? "" : "http://localhost:3000/api");
  const socketUrl = value("VITE_SOCKET_URL") || (production ? "" : "http://localhost:3000");
  if (production && (!apiUrl.startsWith("https://") || !socketUrl.startsWith("https://"))) {
    throw new Error("Configura VITE_API_URL y VITE_SOCKET_URL con URLs HTTPS para producción.");
  }

  return {
    envDir: false,
    define: {
      "import.meta.env.VITE_API_URL": JSON.stringify(apiUrl),
      "import.meta.env.VITE_SOCKET_URL": JSON.stringify(socketUrl),
      "import.meta.env.VITE_GOOGLE_CLIENT_ID": JSON.stringify(value("VITE_GOOGLE_CLIENT_ID") ?? ""),
    },
    plugins: [react(), tailwindcss(), {
      name: "characterus-app-version",
      transformIndexHtml: () => [{
        tag: "meta",
        attrs: { name: "application-version", content: version },
      }],
    }, {
      name: "room-invite-network-origin",
      apply: "serve",
      transformIndexHtml(_html, context) {
        const networkUrl = context.server?.resolvedUrls?.network[0];
        return networkUrl ? [{
          tag: "meta",
          attrs: { name: "room-invite-network-origin", content: new URL(networkUrl).origin },
          injectTo: "head",
        }] : [];
      },
    }],
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      proxy: {
        "^/api/auth/(google|refresh|logout)$": {
          target: apiUrl.replace(/\/+$/, ""),
          changeOrigin: true,
          rewrite: (requestPath) => requestPath.replace(/^\/api/, ""),
        },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
