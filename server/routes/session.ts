import express, { type RequestHandler, type Router } from "express";
import { z } from "zod";
import type { SiteSession } from "@shared/session";
import type { SiteAuth } from "../site-auth";

const signInSchema = z.object({ password: z.string().min(1).max(200) });

/** Changes may only be asked for by our own pages, never by another website. */
export const refuseOtherSites: RequestHandler = (req, res, next) => {
  const origin = req.headers.origin;
  if (req.method !== "GET" && origin) {
    let host: string | null = null;
    try {
      host = new URL(origin).host;
    } catch {
      // An unreadable origin is treated like a foreign one.
    }
    if (host !== req.headers.host) {
      res.status(403).json({ error: "This request came from another site." });
      return;
    }
  }
  next();
};

export function requireSession(auth: SiteAuth): RequestHandler {
  return (req, res, next) => {
    if (auth.isSignedIn(req.headers.cookie)) next();
    else res.status(401).json({ error: "Please enter the password again." });
  };
}

export function createSessionRouter(auth: SiteAuth): Router {
  const router = express.Router();

  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get("/", (req, res) => {
    const session: SiteSession = {
      hasPassword: auth.hasPassword,
      signedIn: auth.isSignedIn(req.headers.cookie),
    };
    // Each visit starts the 90 days again, so she isn't asked while she keeps coming.
    if (session.hasPassword && session.signedIn) {
      res.setHeader("Set-Cookie", auth.freshCookie(req.secure));
    }
    res.json(session);
  });

  router.post("/", express.json({ limit: "2kb" }), async (req, res) => {
    const body = signInSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Type the password first." });
      return;
    }
    // Render sits behind Cloudflare, which passes on the visitor's real address.
    const visitor = req.get("cf-connecting-ip") ?? req.ip ?? "unknown";
    const result = await auth.signIn(body.data.password, visitor, req.secure);
    if ("cookie" in result) {
      res.setHeader("Set-Cookie", result.cookie);
      res.json({ ok: true });
    } else if (result.error === "too-many-attempts") {
      res.status(429).json({ error: "Too many tries. Wait 15 minutes, then try again." });
    } else {
      res.status(401).json({ error: "That's not our password. Try again." });
    }
  });

  router.delete("/", (req, res) => {
    res.setHeader("Set-Cookie", auth.signOutCookie(req.secure));
    res.json({ ok: true });
  });

  return router;
}
