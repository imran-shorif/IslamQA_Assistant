/**
 * Request limit for the hosted site, so that visitors cannot use up the Gemini quota.
 * Counts are kept in memory: each server instance has its own, so this is a brake, not an exact quota.
 * Off on localhost; on by default when hosted (VERCEL) or when RATE_LIMIT_PER_HOUR is set.
 */
import type { Request, Response, NextFunction } from "express";

const HOUR = 60 * 60 * 1000;
const perHour = Number(process.env.RATE_LIMIT_PER_HOUR) || (process.env.VERCEL ? 20 : 0);
const hits = new Map<string, number[]>();

export function rateLimit(req: Request, res: Response, next: NextFunction) {
  if (!perHour) return next();
  const now = Date.now();
  // Vercel sets x-real-ip itself; a visitor cannot forge it there
  const ip = (process.env.VERCEL && String(req.headers["x-real-ip"] || "")) || req.ip || "unknown";
  const recent = (hits.get(ip) || []).filter((t) => now - t < HOUR);
  if (recent.length >= perHour) {
    res.setHeader("Retry-After", Math.ceil((recent[0] + HOUR - now) / 1000));
    res.status(429).json({ error: "আপনি এই মুহূর্তে অনেক প্রশ্ন করেছেন। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন। (Too many questions; please try again later.)" });
    return;
  }
  recent.push(now);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v[v.length - 1] >= HOUR) hits.delete(k);
  hits.set(ip, recent);
  next();
}
