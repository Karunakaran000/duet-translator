'use strict';

/**
 * In-memory abuse protection. Good enough for one server (EC2, local).
 * On Vercel each warm function instance has its own counters, so treat them as best effort.
 */

const buckets = new Map();   // ip -> { count, reset }
const daily = { day: '', global: 0, ips: new Map() };

const utcDay = () => new Date().toISOString().slice(0, 10);

function rateLimited(ip, limitPerMin, now = Date.now()) {
  if (!limitPerMin) return false;
  let entry = buckets.get(ip);
  if (!entry || entry.reset <= now) {
    entry = { count: 0, reset: now + 60_000 };
    buckets.set(ip, entry);
  }
  entry.count += 1;
  if (buckets.size > 5000) {
    for (const [key, value] of buckets) if (value.reset <= now) buckets.delete(key);
  }
  return entry.count > limitPerMin;
}

function rollDay() {
  const today = utcDay();
  if (daily.day !== today) {
    daily.day = today;
    daily.global = 0;
    daily.ips.clear();
  }
}

/** Returns null if the request fits the daily budgets, otherwise which budget ran out. */
function overBudget(ip, chars, cfg) {
  rollDay();
  if (cfg.globalDailyChars && daily.global + chars > cfg.globalDailyChars) return 'global';
  if (cfg.ipDailyChars && (daily.ips.get(ip) || 0) + chars > cfg.ipDailyChars) return 'ip';
  return null;
}

function charge(ip, chars) {
  rollDay();
  daily.global += chars;
  daily.ips.set(ip, (daily.ips.get(ip) || 0) + chars);
  if (daily.ips.size > 10000) daily.ips.clear();
}

function resetForTests() {
  buckets.clear();
  daily.day = '';
  daily.global = 0;
  daily.ips.clear();
}

module.exports = { rateLimited, overBudget, charge, resetForTests };
