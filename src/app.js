"use strict";
const express = require("express");
const { validateEnquiry, validRequestKey } = require("./validation");

function createRateLimiter({ max = 8, windowMs = 15 * 60 * 1000, maxEntries = 10000 } = {}) {
  const buckets = new Map();
  return function limit(req, res, next) {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    let entry = buckets.get(ip);
    if (!entry || entry.until <= now) {
      for (const [key, value] of buckets) if (value.until <= now) buckets.delete(key);
      if (buckets.size >= maxEntries && !buckets.has(ip)) {
        res.set("Retry-After", "60");
        return res.status(503).json({ ok:false, error:"The enquiry service is busy. Please try again shortly." });
      }
      entry = { count:0, until:now + windowMs };
      buckets.set(ip, entry);
    }
    if (entry.count >= max) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((entry.until-now)/1000))));
      return res.status(429).json({ ok:false, error:"Too many enquiry attempts. Please try again later." });
    }
    entry.count++;
    next();
  };
}
function createApp({ store, config, rateLimitOptions, logger = console }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxyHops || false);
  app.use((req,res,next) => {
    res.set({
      "X-Content-Type-Options":"nosniff",
      "X-Frame-Options":"DENY",
      "Referrer-Policy":"no-referrer",
      "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
      "Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'"
    });
    next();
  });
  app.use("/api", (req,res,next) => { res.set({"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}); next(); });
  // The Capacitor WebView hosts only bundled assets at this exact origin.
  // Opt-in CORS is scoped to the public enquiry endpoint (no credentials).
  const APP_ORIGIN = "https://localhost";
  app.use("/api/enquiries", (req,res,next) => {
    const origin = req.get("Origin");
    res.vary("Origin");
    if (config.appClientEnabled && origin === APP_ORIGIN) {
      res.set("Access-Control-Allow-Origin", APP_ORIGIN);
      if (req.method === "OPTIONS") {
        if (req.get("Access-Control-Request-Method") !== "POST") return res.sendStatus(405);
        const requested=(req.get("Access-Control-Request-Headers")||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
        if (requested.some(x=>!["content-type","idempotency-key","accept"].includes(x))) return res.sendStatus(403);
        res.set("Access-Control-Allow-Methods", "POST");
        res.set("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key, Accept");
        return res.status(204).end();
      }
    } else if (req.method === "OPTIONS") {
      return res.sendStatus(403);
    }
    next();
  });
  app.get("/api/health", (_req,res) => res.json({ok:true, service:"jr-eco-green", mode:"android-api-only"}));
  app.post("/api/enquiries",
    (req,res,next) => {
      const origin = req.get("Origin");
      const appOrigin = config.appClientEnabled && origin === APP_ORIGIN;
      if (!appOrigin) return res.status(403).json({ok:false,error:"Submit the enquiry from the JR ECO GREEN Android app."});
      if (!req.is("application/json")) return res.status(415).json({ok:false,error:"Content-Type must be application/json."});
      next();
    },
    createRateLimiter(rateLimitOptions),
    express.json({limit:"32kb",strict:true}),
    async (req,res,next) => {
      const requestKey = req.get("Idempotency-Key");
      if (!requestKey || !validRequestKey(requestKey)) return res.status(400).json({ok:false,error:"Invalid enquiry submission key."});
      const validation = validateEnquiry(req.body);
      if (validation.errors) {
        return res.status(400).json({ok:false,error:"Please correct the highlighted enquiry fields.",fields:validation.errors});
      }
      try {
        const result = await store.add(validation.value, requestKey);
        if (result.conflict) return res.status(409).json({ok:false,error:"This submission key was already used with different information."});
        // The committed database write is completed before returning success.
        res.status(result.created ? 201 : 200).json({ok:true,id:result.enquiry.id});
      } catch (error) { next(error); }
    }
  );
  // There is deliberately no public endpoint to read submitted contact details.
  app.all("/api/enquiries", (_req,res) => {
    res.set("Allow","POST");
    res.status(405).json({ok:false,error:"Method not allowed."});
  });
  app.use("/api", (_req,res) => res.status(404).json({ok:false,error:"API endpoint not found."}));
  // Nothing except the API is hosted. The content lives on the Android device.
  app.use((_req,res) => res.set({"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"})
    .status(404).json({ok:false,error:"API endpoint not found."}));
  app.use((error,req,res,next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.too.large") return res.status(413).json({ok:false,error:"The enquiry is too large."});
    if (error.status === 400 && error.type === "entity.parse.failed") return res.status(400).json({ok:false,error:"Invalid JSON request."});
    if (error.status === 415) return res.status(415).json({ok:false,error:"Unsupported request format."});
    // No form contents, stack traces, email addresses or credentials in logs.
    logger.error("Request could not be processed:", error.code || error.type || "internal error");
    if(error.code==="DATABASE_UNAVAILABLE") return res.status(503).json({ok:false,error:"The enquiry service is temporarily unavailable. Please try again."});
    res.status(500).json({ok:false,error:"The enquiry could not be saved. Please try again."});
  });
  return app;
}
module.exports = { createApp, createRateLimiter };
