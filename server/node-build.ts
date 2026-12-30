import path from "node:path";
import { createServer } from "./index";
import { closeHttpServer, createHttpServer } from "./http-server";
import { readSitePassword, SiteAuth } from "./site-auth";
import { serveSite } from "./static-site";
import {
  attachWatchSocketProbe,
  closeWatchSocketProbe,
  isWatchSocketProbeEnabled,
  WATCH_SOCKET_PROBE_PAGE_PATH,
  watchSocketProbePageHtml,
} from "./watch/socket-probe";
import { createWatchTogether } from "./watch/together";

const auth = new SiteAuth(readSitePassword());
const watchTogether = createWatchTogether(auth);
const app = createServer({ auth, watchRouter: watchTogether.router });
const probeEnabled = isWatchSocketProbeEnabled();
const port = Number(process.env.PORT ?? 3000);

if (probeEnabled) {
  app.get(WATCH_SOCKET_PROBE_PAGE_PATH, (_req, res) => {
    res.type("html").send(watchSocketProbePageHtml());
  });
}

const httpServer = createHttpServer(app);
watchTogether.attach(httpServer);

if (probeEnabled) {
  attachWatchSocketProbe(httpServer);
}

// In production, serve the built SPA files.
serveSite(app, auth, path.join(import.meta.dirname, "../spa"));

httpServer.listen(port, () => {
  console.log(`MovieTV server running on port ${port}`);
  if (!auth.hasPassword) console.warn("SITE_PASSWORD is not set, so the site stays closed.");
  if (probeEnabled) {
    console.log(`Watch Together transport probe enabled at ${WATCH_SOCKET_PROBE_PAGE_PATH}`);
  }
});

let shutdownStarted = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shutdownStarted) return;
  shutdownStarted = true;

  console.log(`Received ${signal}, shutting down gracefully`);

  try {
    // Close permanent realtime clients first, then the deployment-only probe,
    // then the shared HTTP transport. Upgraded sockets must not outlive HTTP
    // shutdown and Socket.IO must not own the public server's lifecycle.
    await watchTogether.close();
    await closeWatchSocketProbe(httpServer);
    await closeHttpServer(httpServer);
    process.exitCode = 0;
  } catch (error) {
    console.error("Failed to shut down gracefully", error);
    process.exitCode = 1;
  }
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
