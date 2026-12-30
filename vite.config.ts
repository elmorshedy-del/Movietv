import { defineConfig, Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import type { Server as HttpServer } from "node:http";
import { createServer } from "./server";
import { readSitePassword, SiteAuth } from "./server/site-auth";
import { createWatchTogether } from "./server/watch/together";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    fs: {
      allow: ["./client", "./shared", "index.html"],
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "server/**"],
    },
  },
  build: {
    outDir: "dist/spa",
  },
  plugins: [react(), expressPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./client"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
}));

function expressPlugin(): Plugin {
  return {
    name: "express-plugin",
    apply: "serve", // Only apply during development (serve mode)
    configureServer(server) {
      // Set SITE_PASSWORD to work on the password screen; without it, dev is open.
      const auth = new SiteAuth(readSitePassword(), { openWithoutPassword: true });
      const watchTogether = createWatchTogether(auth);
      const app = createServer({ auth, watchRouter: watchTogether.router });
      if (server.httpServer) watchTogether.attach(server.httpServer as HttpServer);

      // Add Express app as middleware to Vite dev server
      server.middlewares.use(app);
    },
  };
}
