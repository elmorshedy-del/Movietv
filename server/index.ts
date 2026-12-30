import "dotenv/config";
import express, { type Router } from "express";
import { handleDemo } from "./routes/demo";
import { createSessionRouter, refuseOtherSites, requireSession } from "./routes/session";
import { tvRouter } from "./routes/tv";
import { readSitePassword, SiteAuth } from "./site-auth";

export interface ServerOptions {
  /** Shared with whatever else needs to know who is signed in. */
  auth?: SiteAuth;
  /** Watch Together needs a long-running server, so hosts opt in to it. */
  watchRouter?: Router;
}

export function createServer(options: ServerOptions = {}) {
  const app = express();
  const auth = options.auth ?? new SiteAuth(readSitePassword());

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  // MovieTV's frontend and API are intentionally same-origin. Do not enable
  // permissive CORS here: browser clients on unrelated sites should not be
  // able to read our TV API responses or mint playback responses cross-origin.
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
    next();
  });

  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.use("/api", refuseOtherSites);
  app.use("/api/session", createSessionRouter(auth));
  // Everything mounted below this line needs the site's password.
  app.use("/api", requireSession(auth));

  // Mounted before the small body limits below: movie pieces are larger.
  if (options.watchRouter) app.use("/api/watch", options.watchRouter);

  app.use(express.json({ limit: "256kb" }));
  app.use(express.urlencoded({ extended: true, limit: "256kb" }));

  app.use("/api/tv", tvRouter);
  app.get("/api/demo", handleDemo);

  return app;
}
