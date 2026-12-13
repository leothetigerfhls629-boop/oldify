// Oldify Guard vault. Passwords are encrypted with AES-GCM using a key made from the master password
// (PBKDF2, 600,000 rounds). They are stored only on this computer and never sent anywhere.
importScripts('check.js'); // for oldifySiteOf
const ROUNDS = 600000;
const LOCK_AFTER = 15 * 60 * 1000;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
chrome.storage.session.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' });

async function deriveKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ROUNDS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
async function seal(key, items) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(items)));
  return { iv: b64(iv), data: b64(data) };
}
async function open(key, box) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.data));
  return JSON.parse(dec.decode(plain));
}
async function vault() { return (await chrome.storage.local.get('vault')).vault || null; }
async function sessionKey() {
  const { key, until } = await chrome.storage.session.get(['key', 'until']);
  if (!key || Date.now() > until) { await chrome.storage.session.remove(['key', 'until']); return null; }
  await chrome.storage.session.set({ until: Date.now() + LOCK_AFTER });
  return crypto.subtle.importKey('jwk', key, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}
async function keep(key) { await chrome.storage.session.set({ key: await crypto.subtle.exportKey('jwk', key), until: Date.now() + LOCK_AFTER }); }
async function items(key) { const v = await vault(); return v ? open(key, v.box) : []; }
async function write(key, list) { const v = await vault(); v.box = await seal(key, list); await chrome.storage.local.set({ vault: v }); }
const siteOfUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? oldifySiteOf(x.hostname.toLowerCase()) : null; } catch { return null; } };

const handlers = {
  async status() { const v = await vault(); return { setUp: !!v, unlocked: !!(v && await sessionKey()) }; },
  async setup({ pass }) {
    if (await vault()) return { error: 'Already set up.' };
    if (!pass || pass.length < 8) return { error: 'Use at least 8 letters or numbers.' };
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(pass, salt);
    await chrome.storage.local.set({ vault: { v: 1, salt: b64(salt), box: await seal(key, []) } });
    await keep(key); return { ok: true };
  },
  async unlock({ pass }) {
    const v = await vault(); if (!v) return { error: 'Not set up yet.' };
    const key = await deriveKey(pass || '', unb64(v.salt));
    try { await open(key, v.box); } catch { return { error: 'That master password isn’t right. Try again.' }; }
    await keep(key); return { ok: true };
  },
  async lock() { await chrome.storage.session.remove(['key', 'until']); return { ok: true }; },
  // Popup only: list and change everything.
  async list() { const k = await sessionKey(); if (!k) return { locked: true }; return { items: (await items(k)).map(({ site, user }, i) => ({ i, site, user })) }; },
  async reveal({ i }) { const k = await sessionKey(); if (!k) return { locked: true }; const it = (await items(k))[i]; return it ? { pass: it.pass } : {}; },
  async add({ site, user, pass }) {
    const k = await sessionKey(); if (!k) return { locked: true };
    site = oldifySiteOf(String(site || '').toLowerCase().replace(/^https?:\/\//, '').split('/')[0].trim());
    if (!site || !site.includes('.') || !pass) return { error: 'Please fill in the website and password.' };
    const list = (await items(k)).filter((x) => !(x.site === site && x.user === user));
    list.push({ site, user: user || '', pass, added: Date.now() }); await write(k, list); return { ok: true };
  },
  async remove({ i }) { const k = await sessionKey(); if (!k) return { locked: true }; const list = await items(k); list.splice(i, 1); await write(k, list); return { ok: true }; },
  // Web pages: only ever get logins for the exact site they are on, as Chrome reports it.
  async logins(_m, sender) {
    const site = siteOfUrl(sender.url); if (!site || sender.frameId !== 0) return { items: [] };
    const k = await sessionKey(); const v = await vault();
    if (!v) return { setUp: false, items: [] };
    if (!k) return { locked: true, items: [] };
    return { items: (await items(k)).filter((x) => x.site === site).map(({ user, pass }) => ({ user, pass })) };
  },
  async offerSave({ user, pass }, sender) {
    const site = siteOfUrl(sender.url); if (!site || sender.frameId !== 0 || !pass) return {};
    const k = await sessionKey(); if (!k) return {};
    const same = (await items(k)).find((x) => x.site === site && x.user === (user || ''));
    if (same && same.pass === pass) return {};
    await chrome.storage.session.set({ pending: { site, user: user || '', pass, tab: sender.tab.id, at: Date.now() } });
    return { ok: true };
  },
  async pending(_m, sender) {
    const { pending } = await chrome.storage.session.get('pending');
    if (!pending || pending.tab !== sender.tab.id || Date.now() - pending.at > 120000 || siteOfUrl(sender.url) !== pending.site) return {};
    return { site: pending.site, user: pending.user };
  },
  async savePending(_m, sender) {
    const { pending } = await chrome.storage.session.get('pending');
    await chrome.storage.session.remove('pending');
    if (!pending || pending.tab !== sender.tab.id || siteOfUrl(sender.url) !== pending.site) return {};
    return handlers.add(pending);
  },
  async dropPending() { await chrome.storage.session.remove('pending'); return {}; }
};
const POPUP_ONLY = ['setup', 'unlock', 'list', 'reveal', 'add', 'remove'];
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const h = handlers[msg && msg.type];
  if (!h || sender.id !== chrome.runtime.id) return;
  const fromOldify = (sender.url || '').startsWith(chrome.runtime.getURL(''));
  if (POPUP_ONLY.includes(msg.type) && !fromOldify) return reply({ error: 'Not allowed.' }); // web pages can't use these
  h(msg, sender).then(reply, (e) => reply({ error: String(e) }));
  return true;
});
