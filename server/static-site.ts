import { readFileSync } from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import type { SiteAuth } from "./site-auth";

/** The player's two libraries come from jsDelivr; no other outside code may run. */
const CONTENT_SECURITY_POLICY = [
  "script-src 'self' https://cdn.jsdelivr.net",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * Serves the built website. Until someone has signed in, only the files that
 * index.html itself names are sent: that is the password screen. Anything else
 * is refused, however its address is written.
 */
export function serveSite(app: Express, auth: SiteAuth, folder: string): void {
  const indexFile = path.join(folder, "index.html");
  const passwordScreen = new Set(
    [...readFileSync(indexFile, "utf8").matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((match) => match[1]),
  );
  const publicFiles = express.static(folder, { index: false });
  const privateFiles = express.static(folder, {
    index: false,
    setHeaders: (res) => {
      // Kept by her browser, never by anything shared in between.
      res.setHeader("Cache-Control", "private, max-age=86400");
    },
  });

  app.use((_req, res, next) => {
    res.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY);
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
    next();
  });

  app.use((req, res, next) => {
    if (passwordScreen.has(req.path)) publicFiles(req, res, next);
    else if (auth.isSignedIn(req.headers.cookie)) privateFiles(req, res, next);
    else next();
  });

  // Express 5/path-to-regexp no longer accepts a bare "*" route. The named
  // wildcard below includes the root path and keeps API and file misses honest
  // instead of accidentally returning the SPA shell.
  app.get("/{*splat}", (req, res) => {
    if (/^\/(api|assets|health)/.test(req.path)) {
      return res.status(404).json({ error: "Not found" });
    }
    return res.sendFile(indexFile);
  });
}
