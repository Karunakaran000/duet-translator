'use strict';

const crypto = require('crypto');
const { getConfig } = require('./config');
const { LANG_NAMES } = require('./languages');
const { send, clientIp, originAllowed, readJsonBody } = require('./http');
const guard = require('./guard');
const providers = require('./providers');

const pkg = require('../package.json');

// Remove control characters and collapse whitespace.
const normalize = (s) => s.normalize('NFC').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();

function log(fields) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...fields })); // never logs the text itself
}

async function translate(req, res) {
  const started = Date.now();
  const id = crypto.randomBytes(6).toString('hex');
  const cfg = getConfig();
  const reply = (status, body, extra = {}) => {
    log({ evt: 'translate', id, status, ms: Date.now() - started, ...extra });
    send(res, status, body, { 'X-Request-Id': id });
  };

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(405, { error: 'Use POST.' });
  }
  if (!originAllowed(req, cfg)) return reply(403, { error: 'This request isn’t allowed from that site.' });
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
    return reply(415, { error: 'Send JSON.' });
  }

  const ip = clientIp(req, cfg);
  if (guard.rateLimited(ip, cfg.ratePerMin)) {
    return reply(429, { error: 'Too many requests. Wait a moment and try again.' }, { limited: 'rate' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return err && err.code === 'TOO_LARGE'
      ? reply(413, { error: 'That request is too large.' })
      : reply(400, { error: 'Invalid request.' });
  }

  const text = typeof body.text === 'string' ? normalize(body.text) : '';
  const { source, target } = body || {};
  if (!text || text.length > cfg.maxChars) {
    return reply(400, { error: `Text must be between 1 and ${cfg.maxChars} characters.` });
  }
  if (!LANG_NAMES[source] || !LANG_NAMES[target] || source === target) {
    return reply(400, { error: 'Choose two different supported languages.' });
  }

  const hit = providers.cacheGet(source, target, text);
  if (hit) return reply(200, { translation: hit.translation, provider: hit.provider, cached: true }, { cached: true, chars: text.length });

  const over = guard.overBudget(ip, text.length, cfg);
  if (over) {
    return reply(429, {
      error: over === 'global'
        ? 'This site has reached its daily translation limit. Try again tomorrow.'
        : 'You’ve reached today’s translation limit for this site. Try again tomorrow.',
    }, { limited: over });
  }

  try {
    const result = await providers.translate({ text, source, target }, cfg);
    guard.charge(ip, text.length);
    providers.cacheSet(source, target, text, result);
    return reply(200, { translation: result.translation, provider: result.provider }, { provider: result.provider, chars: text.length });
  } catch (err) {
    if (err && err.status === 429) {
      return reply(429, { error: 'The translation service is at its limit right now. Try again shortly.' }, { provider: err.provider });
    }
    if (err && err.status === 504) {
      return reply(504, { error: 'The translation service took too long. Try again.' }, { provider: err.provider });
    }
    if (err && err.fatal && err.status === 500) {
      return reply(503, { error: 'Translation isn’t set up on this server yet.' });
    }
    return reply(502, { error: 'The translation service is unavailable. Try again.' }, { provider: err && err.provider });
  }
}

function health(req, res) {
  const cfg = getConfig();
  const list = providers.providerStatus(cfg);
  const usable = list.some((p) => p.configured);
  res.setHeader('Allow', 'GET, HEAD');
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Use GET.' });
  send(res, usable ? 200 : 503, {
    ok: usable,
    app: 'duet',
    version: pkg.version,
    providers: list,
    time: new Date().toISOString(),
  });
}

module.exports = { translate, health };
