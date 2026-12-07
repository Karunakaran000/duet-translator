'use strict';

const num = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};
const list = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);

/** Read settings from the environment on every call, so tests and restarts see changes. */
function getConfig(env = process.env) {
  return {
    providers: list(env.TRANSLATE_PROVIDERS || 'gemini,mymemory').map((s) => s.toLowerCase()),
    maxChars: num(env.MAX_CHARS, 1000),
    ratePerMin: num(env.RATE_LIMIT_PER_MIN, 30),
    ipDailyChars: num(env.IP_DAILY_CHARS, 20000),
    globalDailyChars: num(env.GLOBAL_DAILY_CHARS, 150000),
    providerTimeoutMs: num(env.PROVIDER_TIMEOUT_MS, 5000),
    totalTimeoutMs: num(env.TOTAL_TIMEOUT_MS, 9000),
    allowedOrigins: list(env.ALLOWED_ORIGINS),
    trustProxy: env.TRUST_PROXY === '1' || Boolean(env.VERCEL),
    mymemoryEmail: env.MYMEMORY_EMAIL || '',
    geminiKey: env.GEMINI_API_KEY || '',
    geminiModel: env.GEMINI_MODEL || 'gemini-flash-latest',
    anthropicKey: env.ANTHROPIC_API_KEY || '',
    anthropicModel: env.TRANSLATE_MODEL || 'claude-haiku-5-5',
  };
}

module.exports = { getConfig };
