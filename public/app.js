(() => {
  'use strict';

  const LANGS = [
    { code: 'en', name: 'English', native: 'English', stt: 'en-US', tts: 'en-US' },
    { code: 'ta', name: 'Tamil', native: 'தமிழ்', stt: 'ta-IN', tts: 'ta-IN' },
    { code: 'hi', name: 'Hindi', native: 'हिन्दी', stt: 'hi-IN', tts: 'hi-IN' },
    { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', stt: 'kn-IN', tts: 'kn-IN' },
    { code: 'te', name: 'Telugu', native: 'తెలుగు', stt: 'te-IN', tts: 'te-IN' },
    { code: 'ml', name: 'Malayalam', native: 'മലയാളം', stt: 'ml-IN', tts: 'ml-IN' },
    { code: 'bn', name: 'Bengali', native: 'বাংলা', stt: 'bn-IN', tts: 'bn-IN' },
    { code: 'es', name: 'Spanish', native: 'Español', stt: 'es-ES', tts: 'es-ES' },
    { code: 'fr', name: 'French', native: 'Français', stt: 'fr-FR', tts: 'fr-FR' },
    { code: 'de', name: 'German', native: 'Deutsch', stt: 'de-DE', tts: 'de-DE' },
    { code: 'pt', name: 'Portuguese', native: 'Português', stt: 'pt-BR', tts: 'pt-BR' },
    { code: 'ru', name: 'Russian', native: 'Русский', stt: 'ru-RU', tts: 'ru-RU' },
    { code: 'ar', name: 'Arabic', native: 'العربية', stt: 'ar-SA', tts: 'ar-SA' },
    { code: 'ja', name: 'Japanese', native: '日本語', stt: 'ja-JP', tts: 'ja-JP' },
    { code: 'ko', name: 'Korean', native: '한국어', stt: 'ko-KR', tts: 'ko-KR' },
    { code: 'zh', name: 'Chinese', native: '中文', stt: 'zh-CN', tts: 'zh-CN' },
  ];
  const isLang = (code) => LANGS.some((l) => l.code === code);
  const byCode = (code) => LANGS.find((l) => l.code === code) || LANGS[0];
  const $ = (id) => document.getElementById(id);

  const els = {
    from: $('from'), to: $('to'), swap: $('swap'),
    start: $('start'), startLabel: $('startLabel'), replay: $('replay'), clear: $('clear'),
    duo: $('duo'), duoA: $('duoA'), duoB: $('duoB'),
    faceMode: $('faceMode'), continuous: $('continuous'), speakAloud: $('speakAloud'),
    srcLang: $('srcLang'), tgtLang: $('tgtLang'), srcText: $('srcText'), tgtText: $('tgtText'),
    copy: $('copy'), savePhrase: $('savePhrase'), showBig: $('showBig'),
    statusText: $('statusText'), banner: $('banner'), bannerMsg: $('bannerMsg'),
    history: $('history'), historyWrap: $('historyWrap'),
    phrases: $('phrases'), phrasesWrap: $('phrasesWrap'),
    typeForm: $('typeForm'), typeInput: $('typeInput'),
    settingsBtn: $('settingsBtn'), settings: $('settings'),
    theme: $('theme'), size: $('size'), rate: $('rate'), rateOut: $('rateOut'), voice: $('voice'),
    saveHistory: $('saveHistory'), quota: $('quota'), download: $('download'), wipe: $('wipe'),
    installBtn: $('installBtn'), toast: $('toast'), bigDlg: $('bigDlg'), bigText: $('bigText'), bigClose: $('bigClose'),
  };

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const root = document.documentElement;

  const state = {
    want: false,          // user wants the mic on
    recog: null,
    recogActive: false,
    pausedForTTS: false,  // mic is paused while the translation is spoken
    speaking: 0,
    speakGen: 0,
    history: [],          // newest first
    phrases: [],          // saved phrases, newest first
    last: null,           // last spoken translation { text, lang }
    queue: Promise.resolve(),
    restarts: [],
    warnedVoice: new Set(),
    cache: new Map(),     // same sentence + language pair is never sent twice
    quotaWarned: false,
    pair: ['en', 'ta'],   // the two languages used by face-to-face mode
    nextId: 1,
    interim: '',
    lastFinal: { text: '', time: 0 },
  };

  /* ---------- storage helpers ---------- */
  const getPref = (key, fallback) => {
    try { const v = localStorage.getItem('duet:' + key); return v === null ? fallback : v; } catch { return fallback; }
  };
  const setPref = (key, value) => {
    try { localStorage.setItem('duet:' + key, value); } catch { /* storage unavailable */ }
  };
  const delPref = (key) => {
    try { localStorage.removeItem('duet:' + key); } catch { /* storage unavailable */ }
  };
  const readJson = (key, fallback) => {
    try { const v = JSON.parse(getPref(key, 'null')); return v === null ? fallback : v; } catch { return fallback; }
  };

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
  }

  /* ---------- appearance and speech settings ---------- */
  els.theme.value = ['auto', 'light', 'dark'].includes(getPref('theme', 'auto')) ? getPref('theme', 'auto') : 'auto';
  root.dataset.theme = els.theme.value;
  els.theme.addEventListener('change', () => { root.dataset.theme = els.theme.value; setPref('theme', els.theme.value); });

  els.size.value = ['m', 'l', 'xl'].includes(getPref('size', 'm')) ? getPref('size', 'm') : 'm';
  root.dataset.size = els.size.value;
  els.size.addEventListener('change', () => { root.dataset.size = els.size.value; setPref('size', els.size.value); });

  let rate = Math.min(1.4, Math.max(0.6, Number(getPref('rate', '1')) || 1));
  els.rate.value = String(rate);
  const showRate = () => { els.rateOut.textContent = `${rate.toFixed(1)}×`; };
  showRate();
  els.rate.addEventListener('input', () => {
    rate = Number(els.rate.value) || 1;
    setPref('rate', String(rate));
    showRate();
  });

  els.settingsBtn.addEventListener('click', () => {
    const open = els.settings.hidden;
    els.settings.hidden = !open;
    els.settingsBtn.setAttribute('aria-expanded', String(open));
  });

  /* ---------- language selects ---------- */
  function fillSelect(select, value) {
    select.textContent = '';
    for (const l of LANGS) {
      const option = document.createElement('option');
      option.value = l.code;
      option.textContent = l.code === 'en' ? 'English' : `${l.native} (${l.name})`;
      select.appendChild(option);
    }
    select.value = value;
  }

  const params = new URLSearchParams(location.search);
  const startFrom = isLang(params.get('from')) ? params.get('from') : getPref('from', 'en');
  const startTo = isLang(params.get('to')) ? params.get('to') : getPref('to', 'ta');
  fillSelect(els.from, isLang(startFrom) ? startFrom : 'en');
  fillSelect(els.to, isLang(startTo) ? startTo : 'ta');
  if (els.from.value === els.to.value) els.to.value = els.from.value === 'en' ? 'ta' : 'en';
  let prevFrom = els.from.value;
  let prevTo = els.to.value;
  state.pair = [prevFrom, prevTo];

  function onLanguageChange(changed) {
    if (els.from.value === els.to.value) {
      if (changed === 'from') els.to.value = prevFrom;
      else els.from.value = prevTo;
    }
    prevFrom = els.from.value;
    prevTo = els.to.value;
    setPref('from', prevFrom);
    setPref('to', prevTo);
    if (changed === 'from' || changed === 'to') state.pair = [prevFrom, prevTo];
    state.interim = '';
    updateLabels();
    // The recogniser restarts itself in the new language.
    if (state.want && state.recog) { try { state.recog.stop(); } catch { /* not running */ } }
  }

  els.from.addEventListener('change', () => onLanguageChange('from'));
  els.to.addEventListener('change', () => onLanguageChange('to'));
  els.swap.addEventListener('click', () => {
    const f = els.from.value;
    els.from.value = els.to.value;
    els.to.value = f;
    onLanguageChange('swap');
  });

  function updateLabels() {
    els.srcLang.textContent = byCode(els.from.value).name;
    els.tgtLang.textContent = byCode(els.to.value).name;
    refreshVoices();
    updateDuo();
    render();
  }

  /* ---------- status and messages ---------- */
  function setStatus(text, mode) {
    els.statusText.textContent = text;
    document.body.dataset.state = mode;
  }

  function refreshStatus() {
    if (state.history.some((h) => h.status === 'pending')) setStatus('Translating…', 'working');
    else if (state.pausedForTTS) setStatus('Speaking…', 'working');
    else if (state.want) setStatus('Listening…', 'listening');
    else setStatus('Ready', 'idle');
  }

  function showBanner(message, kind = 'error') {
    els.bannerMsg.textContent = message;
    els.banner.className = 'banner ' + kind;
    els.banner.hidden = false;
  }
  const hideBanner = () => { els.banner.hidden = true; };

  function syncUI() {
    document.body.classList.toggle('is-listening', state.want);
    els.start.setAttribute('aria-pressed', String(state.want));
    els.startLabel.textContent = state.want ? 'Stop' : 'Start';
    updateDuo();
  }

  /* ---------- face-to-face mode ---------- */
  function updateDuo() {
    const [a, b] = state.pair;
    els.duoA.querySelector('span').textContent = `Speak ${byCode(a).name}`;
    els.duoB.querySelector('span').textContent = `Speak ${byCode(b).name}`;
    for (const [button, code] of [[els.duoA, a], [els.duoB, b]]) {
      const active = state.want && els.from.value === code;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
  }

  function applyFaceMode() {
    const on = els.faceMode.checked;
    els.duo.hidden = !on;
    els.start.hidden = on;
    els.continuous.disabled = on;
    if (on) {
      state.pair = [els.from.value, els.to.value];
      if (state.want) stopListening();
    }
    updateDuo();
  }
  els.faceMode.addEventListener('change', applyFaceMode);

  function pressDuo(code) {
    if (state.want && els.from.value === code) { stopListening(); return; }
    if (els.from.value !== code) {
      const other = els.from.value;
      els.from.value = code;
      els.to.value = other;
      onLanguageChange('swap');
    }
    if (!state.want) startListening();
    updateDuo();
  }
  els.duoA.addEventListener('click', () => pressDuo(state.pair[0]));
  els.duoB.addEventListener('click', () => pressDuo(state.pair[1]));

  /* ---------- keep the screen awake while listening ---------- */
  let wakeLock = null;
  async function holdScreen() {
    try {
      if ('wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch { /* not allowed or not supported: fine */ }
  }
  function releaseScreen() {
    try { if (wakeLock) wakeLock.release(); } catch { /* already released */ }
    wakeLock = null;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.want) holdScreen();
  });

  /* ---------- speech recognition ---------- */
  function createRecognition() {
    const r = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.lang = byCode(els.from.value).stt;
    r.onstart = () => { if (r === state.recog) { hideBanner(); refreshStatus(); } };
    r.onresult = (e) => { if (r === state.recog) onResult(e); };
    r.onerror = (e) => { if (r === state.recog) onRecogError(e); };
    r.onend = () => { if (r === state.recog) onRecogEnd(); };
    return r;
  }

  function beginRecognition() {
    if (state.recogActive) return;
    try {
      state.recog = createRecognition();
      state.recogActive = true;
      state.recog.start();
    } catch {
      state.recogActive = false;
      fatal('The microphone couldn’t start. Reload the page and press Start again.');
    }
  }

  // Some Android browsers deliver the same final phrase twice; ignore the repeat.
  function isDuplicateFinal(text) {
    const now = Date.now();
    const dup = state.lastFinal.text === text && now - state.lastFinal.time < 2500;
    state.lastFinal = { text, time: now };
    return dup;
  }

  function onResult(e) {
    let interim = '';
    let gotFinal = false;
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const result = e.results[i];
      const text = result[0].transcript;
      if (result.isFinal) {
        const clean = text.trim();
        if (clean && !isDuplicateFinal(clean)) { gotFinal = true; submit(clean); }
      } else {
        interim += text;
      }
    }
    state.interim = interim.trim();
    renderLive();
    // Face-to-face mode takes one sentence per button press.
    if (gotFinal && (!els.continuous.checked || els.faceMode.checked)) stopListening();
  }

  function onRecogError(e) {
    const lang = byCode(els.from.value);
    switch (e.error) {
      case 'no-speech':
      case 'aborted':
        return; // normal; the end handler restarts in conversation mode
      case 'not-allowed':
      case 'service-not-allowed':
        return fatal('Microphone access is blocked. Allow the microphone for this site in your browser’s address bar, then press Start.');
      case 'audio-capture':
        return fatal('No microphone was found. Connect one and press Start.');
      case 'network':
        return fatal('Speech recognition lost its internet connection. Check your connection and press Start.');
      case 'language-not-supported':
        return fatal(`This browser can’t recognise ${lang.name} speech. Try Chrome or Edge, or choose another language.`);
      default:
        return fatal(`Speech recognition stopped (${e.error}). Press Start to try again.`);
    }
  }

  function onRecogEnd() {
    state.recogActive = false;
    state.interim = '';
    renderLive();
    if (!state.want) { refreshStatus(); return; }
    if (state.pausedForTTS) return;

    // Stop if the recogniser keeps ending straight away.
    const now = Date.now();
    state.restarts = state.restarts.filter((t) => now - t < 10000);
    state.restarts.push(now);
    if (state.restarts.length > 8) {
      fatal('Listening keeps stopping. Press Start to try again.');
      return;
    }
    setTimeout(() => {
      if (state.want && !state.pausedForTTS) beginRecognition();
    }, 250);
  }

  function fatal(message) {
    releaseScreen();
    state.want = false;
    state.pausedForTTS = false;
    state.interim = '';
    syncUI();
    renderLive();
    showBanner(message);
    setStatus('Stopped', 'error');
  }

  function startListening() {
    if (!SR) return;
    if (!window.isSecureContext) {
      showBanner('The microphone only works on a secure (https) page or on localhost.');
      return;
    }
    stopSpeech();
    state.want = true;
    holdScreen();
    state.restarts = [];
    syncUI();
    hideBanner();
    setStatus('Starting microphone…', 'working');
    beginRecognition();
  }

  function stopListening() {
    releaseScreen();
    state.want = false;
    state.pausedForTTS = false;
    state.interim = '';
    try { if (state.recog) state.recog.stop(); } catch { /* not running */ }
    syncUI();
    renderLive();
    refreshStatus();
  }

  els.start.addEventListener('click', () => (state.want ? stopListening() : startListening()));

  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (target && target.closest && target.closest('input, select, textarea, button, summary, dialog, [contenteditable]')) return;
    if (els.start.disabled || els.start.hidden) return;
    e.preventDefault();
    els.start.click();
  });

  /* ---------- free-quota helpers ---------- */
  const today = () => new Date().toISOString().slice(0, 10);
  function readUsage() {
    const u = readJson('usage', null);
    return u && u.day === today() && Number.isFinite(u.chars) ? u : { day: today(), chars: 0 };
  }
  function renderQuota(u = readUsage()) {
    els.quota.textContent =
      `Sent for translation on this device today: ${u.chars.toLocaleString()} characters. ` +
      'Free translation services have daily limits, so translating may pause briefly if they run out.';
  }
  function addUsage(n) {
    const u = readUsage();
    u.chars += n;
    setPref('usage', JSON.stringify(u));
    renderQuota(u);
    if (u.chars >= 4000 && !state.quotaWarned) {
      state.quotaWarned = true;
      showBanner(`You’ve sent about ${u.chars.toLocaleString()} characters today. The free service may pause translating when its daily limit is reached.`, 'info');
    }
  }
  renderQuota();

  /* ---------- translation ---------- */
  const MAX_CHARS = 1000;
  const SPLIT_AT = 900;
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const PROVIDER_LABELS = { gemini: 'Gemini', mymemory: 'MyMemory', anthropic: 'Claude' };

  async function requestOnce(item) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const fail = (message, retryable) => Object.assign(new Error(message), { retryable });
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: item.text, source: item.from, target: item.to }),
        signal: controller.signal,
      });
      let data = null;
      try { data = await res.json(); } catch { /* non-JSON response */ }
      if (!res.ok) {
        throw fail((data && data.error) || `The translation server returned an error (${res.status}).`, res.status === 502 || res.status === 504);
      }
      if (!data || !data.translation) throw fail('The translation came back empty. Try again.', true);
      return { translation: data.translation, provider: data.provider || '', cached: Boolean(data.cached) };
    } catch (err) {
      if (err.name === 'AbortError') throw fail('Translation timed out. Check your connection and retry.', true);
      if (err instanceof TypeError) throw fail('Couldn’t reach the translation server. Check your connection and retry.', true);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  // One automatic retry for temporary problems (network blips, a slow provider).
  async function requestTranslation(item) {
    try {
      return await requestOnce(item);
    } catch (err) {
      if (!err.retryable || !navigator.onLine) throw err;
      await wait(700);
      return requestOnce(item);
    }
  }

  // Very long speech is split on sentence ends so each request stays within the server limit.
  function splitForSubmit(text) {
    if (text.length <= SPLIT_AT) return [text];
    const sentences = text.match(/[^.!?।。！？]+[.!?।。！？]*\s*/g) || [text];
    const parts = [];
    let current = '';
    for (const sentence of sentences) {
      if ((current + sentence).length <= SPLIT_AT) { current += sentence; continue; }
      if (current.trim()) parts.push(current.trim());
      current = '';
      let rest = sentence;
      while (rest.length > SPLIT_AT) { parts.push(rest.slice(0, SPLIT_AT).trim()); rest = rest.slice(SPLIT_AT); }
      current = rest;
    }
    if (current.trim()) parts.push(current.trim());
    return parts.filter(Boolean);
  }

  function submit(text) {
    for (const part of splitForSubmit(text)) submitOne(part);
  }

  function submitOne(text) {
    const item = {
      id: state.nextId++, text, from: els.from.value, to: els.to.value, provider: '',
      status: 'pending', translation: '', error: '', time: new Date(), cancelled: false,
    };
    state.history.unshift(item);
    enqueue(item);
  }

  function enqueue(item) {
    item.status = 'pending';
    item.error = '';
    render();
    refreshStatus();
    // Sequential queue keeps translations and spoken audio in the order they were said.
    state.queue = state.queue.then(() => translateItem(item));
  }

  async function translateItem(item) {
    if (item.cancelled) return;
    const key = `${item.from}|${item.to}|${item.text.toLowerCase()}`;
    try {
      let result = state.cache.get(key);
      if (!result) {
        result = await requestTranslation(item);
        if (!result.cached) addUsage(item.text.length);
        state.cache.set(key, result);
        if (state.cache.size > 200) state.cache.delete(state.cache.keys().next().value);
      }
      if (item.cancelled) return;
      item.translation = result.translation;
      item.provider = result.provider;
      item.status = 'done';
      state.last = { text: result.translation, lang: byCode(item.to) };
      els.replay.disabled = false;
      persistHistory();
      if (els.speakAloud.checked) speak(result.translation, byCode(item.to));
    } catch (err) {
      if (item.cancelled) return;
      item.status = 'error';
      item.error = err.message;
    }
    render();
    refreshStatus();
  }

  /* ---------- text to speech ---------- */
  function pickVoice(lang) {
    const voices = window.speechSynthesis.getVoices();
    const saved = getPref('voice:' + lang.code, '');
    const chosen = saved && voices.find((v) => v.voiceURI === saved);
    if (chosen) return chosen;
    const want = lang.tts.toLowerCase();
    return (
      voices.find((v) => v.lang.replace('_', '-').toLowerCase() === want) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang.code)) ||
      null
    );
  }

  function warnVoice(lang) {
    if (window.speechSynthesis.getVoices().length === 0) return; // voices not loaded yet
    if (state.warnedVoice.has(lang.code)) return;
    state.warnedVoice.add(lang.code);
    showBanner(`No ${lang.name} voice is installed on this device, so the spoken audio may be missing or use another voice. Add one in your system’s speech settings.`, 'info');
  }

  function refreshVoices() {
    if (!('speechSynthesis' in window)) { els.voice.disabled = true; return; }
    const lang = byCode(els.to.value);
    const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang.code));
    els.voice.textContent = '';
    const auto = document.createElement('option');
    auto.value = '';
    auto.textContent = voices.length ? 'Automatic' : `No ${lang.name} voices installed`;
    els.voice.appendChild(auto);
    for (const v of voices) {
      const option = document.createElement('option');
      option.value = v.voiceURI;
      option.textContent = `${v.name} (${v.lang})`;
      els.voice.appendChild(option);
    }
    const saved = getPref('voice:' + lang.code, '');
    els.voice.value = voices.some((v) => v.voiceURI === saved) ? saved : '';
    els.voice.disabled = voices.length === 0;
  }
  els.voice.addEventListener('change', () => setPref('voice:' + byCode(els.to.value).code, els.voice.value));

  function speak(text, lang, { interrupt = false } = {}) {
    if (!('speechSynthesis' in window)) {
      showBanner('This browser can’t speak translations aloud. The translated text still appears on screen.', 'info');
      return;
    }
    if (interrupt) {
      window.speechSynthesis.cancel();
      state.speakGen++;
      state.speaking = 0;
    }
    const gen = state.speakGen;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang.tts;
    utterance.rate = rate;
    const voice = pickVoice(lang);
    if (voice) utterance.voice = voice; else warnVoice(lang);

    utterance.onstart = () => {
      if (gen !== state.speakGen) return;
      pauseMicForSpeech();
    };
    const finish = () => {
      if (gen !== state.speakGen) return;
      state.speaking = Math.max(0, state.speaking - 1);
      if (state.speaking === 0) resumeMicAfterSpeech();
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    state.speaking++;
    window.speechSynthesis.speak(utterance);
  }

  // Pause listening while audio plays so the mic doesn't hear the translation.
  function pauseMicForSpeech() {
    if (!state.want || state.pausedForTTS) return;
    state.pausedForTTS = true;
    refreshStatus();
    try { if (state.recog) state.recog.stop(); } catch { /* not running */ }
  }

  function resumeMicAfterSpeech() {
    if (!state.pausedForTTS) return;
    state.pausedForTTS = false;
    refreshStatus();
    if (!state.want) return;
    setTimeout(() => {
      if (state.want && !state.pausedForTTS) beginRecognition();
    }, 300);
  }

  function stopSpeech() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    state.speakGen++;
    state.speaking = 0;
    resumeMicAfterSpeech();
  }

  if ('speechSynthesis' in window && window.speechSynthesis.addEventListener) {
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
  }

  els.replay.addEventListener('click', () => {
    if (state.last) speak(state.last.text, state.last.lang, { interrupt: true });
  });

  /* ---------- copy, large view, download ---------- */
  const latestDone = () => (state.history[0] && state.history[0].status === 'done' ? state.history[0] : null);

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied');
    } catch {
      toast('Couldn’t copy. Select the text and copy it manually.');
    }
  }
  els.copy.addEventListener('click', () => { const it = latestDone(); if (it) copyText(it.translation); });

  function openBig(text, langCode) {
    els.bigText.textContent = text;
    els.bigText.lang = langCode;
    if (typeof els.bigDlg.showModal === 'function') els.bigDlg.showModal();
    else els.bigDlg.setAttribute('open', '');
  }
  function closeBig() {
    if (typeof els.bigDlg.close === 'function') els.bigDlg.close();
    else els.bigDlg.removeAttribute('open');
  }
  els.showBig.addEventListener('click', () => { const it = latestDone(); if (it) openBig(it.translation, it.to); });
  els.bigClose.addEventListener('click', closeBig);
  els.bigDlg.addEventListener('click', (e) => { if (e.target === els.bigDlg) closeBig(); });

  els.download.addEventListener('click', () => {
    const items = [...state.history].reverse().filter((h) => h.status === 'done');
    if (!items.length) { toast('Nothing to download yet'); return; }
    const lines = items.map((h) =>
      `${h.time.toLocaleString()}\n${byCode(h.from).name}: ${h.text}\n${byCode(h.to).name}: ${h.translation}\n`);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `duet-transcript-${today()}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  /* ---------- saved phrases ---------- */
  const validEntry = (o) => o && isLang(o.from) && isLang(o.to) && typeof o.text === 'string' && typeof o.translation === 'string';

  state.phrases = readJson('phrases', []);
  state.phrases = Array.isArray(state.phrases) ? state.phrases.filter(validEntry) : [];

  function persistPhrases() { setPref('phrases', JSON.stringify(state.phrases)); }

  els.savePhrase.addEventListener('click', () => {
    const it = latestDone();
    if (!it) return;
    const exists = state.phrases.some((p) => p.from === it.from && p.to === it.to && p.text === it.text);
    if (exists) { toast('Already saved'); return; }
    state.phrases.unshift({ from: it.from, to: it.to, text: it.text, translation: it.translation });
    state.phrases = state.phrases.slice(0, 100);
    persistPhrases();
    renderPhrases();
    toast('Saved to phrases');
  });

  /* ---------- history persistence (opt-in) ---------- */
  els.saveHistory.checked = getPref('saveHistory', '0') === '1';

  function persistHistory() {
    if (!els.saveHistory.checked) return;
    const items = state.history
      .filter((h) => h.status === 'done')
      .slice(0, 50)
      .map((h) => ({ text: h.text, from: h.from, to: h.to, translation: h.translation, time: h.time.toISOString() }));
    setPref('history', JSON.stringify(items));
  }

  function restoreHistory() {
    if (!els.saveHistory.checked) return;
    const stored = readJson('history', []);
    if (!Array.isArray(stored)) return;
    state.history = stored.filter(validEntry).map((o) => ({
      id: state.nextId++, text: o.text, from: o.from, to: o.to, translation: o.translation,
      status: 'done', error: '', cancelled: false,
      time: Number.isNaN(Date.parse(o.time)) ? new Date() : new Date(o.time),
    }));
    if (state.history[0]) {
      state.last = { text: state.history[0].translation, lang: byCode(state.history[0].to) };
      els.replay.disabled = false;
    }
  }

  els.saveHistory.addEventListener('change', () => {
    if (els.saveHistory.checked) { setPref('saveHistory', '1'); persistHistory(); toast('History will be kept on this device'); }
    else { setPref('saveHistory', '0'); delPref('history'); toast('Stored history deleted'); }
  });

  let wipeArmed = false;
  let wipeTimer = 0;
  els.wipe.addEventListener('click', () => {
    if (!wipeArmed) {
      wipeArmed = true;
      els.wipe.textContent = 'Tap again to delete';
      wipeTimer = setTimeout(() => { wipeArmed = false; els.wipe.textContent = 'Delete saved data'; }, 3000);
      return;
    }
    clearTimeout(wipeTimer);
    wipeArmed = false;
    els.wipe.textContent = 'Delete saved data';
    delPref('history');
    delPref('phrases');
    state.phrases = [];
    renderPhrases();
    toast('Saved history and phrases deleted');
  });

  /* ---------- clear ---------- */
  els.clear.addEventListener('click', () => {
    for (const item of state.history) item.cancelled = true;
    state.history = [];
    state.last = null;
    state.interim = '';
    els.replay.disabled = true;
    stopSpeech();
    hideBanner();
    persistHistory();
    render();
    refreshStatus();
  });

  /* ---------- typed input (works even without speech recognition) ---------- */
  els.typeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = els.typeInput.value.trim();
    if (!text) return;
    els.typeInput.value = '';
    submit(text);
  });

  /* ---------- rendering ---------- */
  function linkButton(label, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'link-btn';
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }
  const retryButton = (item) => linkButton('Retry', () => enqueue(item));

  function renderLive() {
    const from = byCode(els.from.value);
    const to = byCode(els.to.value);
    const latest = state.history[0];

    const src = els.srcText;
    if (state.interim) {
      src.lang = from.code;
      src.className = 'panel-text interim';
      src.textContent = state.interim;
    } else if (latest) {
      src.lang = latest.from;
      src.className = 'panel-text';
      src.textContent = latest.text;
    } else {
      src.lang = 'en';
      src.className = 'panel-text placeholder';
      src.textContent = SR
        ? `Press Start and speak in ${from.name}.`
        : 'Speech input isn’t available in this browser. Type a sentence below instead.';
    }

    const tgt = els.tgtText;
    tgt.textContent = '';
    if (!latest) {
      tgt.lang = 'en';
      tgt.className = 'panel-text placeholder';
      tgt.textContent = `Your ${to.name} translation appears here.`;
    } else if (latest.status === 'pending') {
      tgt.lang = 'en';
      tgt.className = 'panel-text placeholder';
      tgt.textContent = 'Translating…';
    } else if (latest.status === 'error') {
      tgt.lang = 'en';
      tgt.className = 'panel-text error';
      tgt.append(`${latest.error} `, retryButton(latest));
    } else {
      tgt.lang = latest.to;
      tgt.className = 'panel-text' + (state.interim ? ' stale' : '');
      tgt.textContent = latest.translation;
    }

    const ready = Boolean(latestDone());
    els.copy.disabled = !ready;
    els.savePhrase.disabled = !ready;
    els.showBig.disabled = !ready;
  }

  function entryRow(entry, buttons) {
    const li = document.createElement('li');
    li.className = 'row';

    const original = document.createElement('p');
    original.className = 'row-src';
    original.lang = entry.from;
    original.textContent = entry.text;

    const translated = document.createElement('div');
    translated.className = 'row-tgt';
    if (entry.status === 'pending') {
      translated.classList.add('muted');
      translated.textContent = 'Translating…';
    } else if (entry.status === 'error') {
      const p = document.createElement('p');
      p.className = 'err';
      p.textContent = entry.error;
      translated.append(p, retryButton(entry));
    } else {
      const p = document.createElement('p');
      p.lang = entry.to;
      p.textContent = entry.translation;
      translated.appendChild(p);
    }

    const meta = document.createElement('div');
    meta.className = 'row-meta';
    const info = document.createElement('span');
    const time = entry.time ? `, ${entry.time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
    const via = entry.provider && PROVIDER_LABELS[entry.provider] ? `, via ${PROVIDER_LABELS[entry.provider]}` : '';
    info.textContent = `${byCode(entry.from).name} to ${byCode(entry.to).name}${time}${via}`;
    meta.appendChild(info);
    if (entry.status !== 'pending' && entry.status !== 'error') for (const b of buttons) meta.appendChild(b);

    li.append(original, translated, meta);
    return li;
  }

  function historyRow(item) {
    return entryRow(item, [
      linkButton('Replay', () => speak(item.translation, byCode(item.to), { interrupt: true })),
      linkButton('Copy', () => copyText(item.translation)),
    ]);
  }

  function phraseRow(phrase) {
    return entryRow(phrase, [
      linkButton('Replay', () => speak(phrase.translation, byCode(phrase.to), { interrupt: true })),
      linkButton('Show large', () => openBig(phrase.translation, phrase.to)),
      linkButton('Remove', () => {
        state.phrases = state.phrases.filter((p) => p !== phrase);
        persistPhrases();
        renderPhrases();
      }),
    ]);
  }

  function renderPhrases() {
    els.phrasesWrap.hidden = state.phrases.length === 0;
    els.phrases.textContent = '';
    for (const phrase of state.phrases) els.phrases.appendChild(phraseRow(phrase));
  }

  function render() {
    renderLive();
    const older = state.history.slice(1);
    els.historyWrap.hidden = older.length === 0;
    els.history.textContent = '';
    for (const item of older) els.history.appendChild(historyRow(item));
  }

  /* ---------- environment checks ---------- */
  window.addEventListener('offline', () => showBanner('You’re offline. Translation needs an internet connection.'));
  window.addEventListener('online', hideBanner);

  if (!SR) {
    els.start.disabled = true;
    els.duoA.disabled = true;
    els.duoB.disabled = true;
    showBanner('This browser doesn’t support speech recognition. Use Chrome, Edge or Safari to speak, or type a sentence below to translate it.', 'info');
  } else if (!window.isSecureContext) {
    showBanner('The microphone only works on a secure (https) page or on localhost.');
  }
  if (!navigator.onLine) showBanner('You’re offline. Translation needs an internet connection.');

  // Microphone permission pre-check (not supported everywhere, so failures are ignored).
  if (navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: 'microphone' }).then((status) => {
      const check = () => {
        if (status.state === 'denied') {
          showBanner('The microphone is blocked for this site. Click the lock icon in the address bar, allow the microphone, then press Start.', 'info');
        } else if (!els.banner.hidden && els.banner.classList.contains('info') && /microphone is blocked/.test(els.bannerMsg.textContent)) {
          hideBanner();
        }
      };
      check();
      status.onchange = check;
    }).catch(() => { /* permission name not supported */ });
  }

  // Install as an app (Chrome, Edge and Android) and work offline.
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    els.installBtn.hidden = false;
  });
  els.installBtn.addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch { /* dismissed */ }
    installPrompt = null;
    els.installBtn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { els.installBtn.hidden = true; toast('Duet installed'); });
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* optional */ }); });
  }

  restoreHistory();
  renderPhrases();
  updateLabels();
  syncUI();
  refreshStatus();
})();
