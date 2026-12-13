const app = document.getElementById('app');
const send = (m) => new Promise((r) => chrome.runtime.sendMessage(m, (x) => r(x || {})));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const OLDIFY_APP = 'https://leothetigerfhls629-boop.github.io/oldify/';
const st = { error: '', adding: false, shown: {}, check: null, tabSite: '' };

async function siteCheck() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || '')) return null;
  st.tabSite = new URL(tab.url).hostname.replace(/^www\./, '');
  return new Promise((r) => chrome.tabs.sendMessage(tab.id, { type: 'oldify-check' }, (x) => r(chrome.runtime.lastError ? null : x)));
}
function checkBox() {
  const c = st.check;
  if (!c) return '<p class="small">Open a website and click Oldify again to check if it’s real.</p>';
  const t = { ok: 'This site looks OK', careful: 'Be careful on this site', danger: 'This site may be a scam' }[c.level];
  return `<div class="check ${c.level}"><h2>${t}</h2><p class="small">${esc(c.host)}</p>${c.reasons.map((r) => `<p>${esc(r)}</p>`).join('')}${c.level === 'ok' ? '<p class="small">No common scam signs found. If you’re unsure, ask family first.</p>' : ''}</div>`;
}
const head = '<header><img src="icon-48.png" alt="">Oldify</header>';
const err = () => (st.error ? `<div class="err" role="alert">${esc(st.error)}</div>` : '');

async function draw() {
  const s = await send({ type: 'status' });
  let h = head + checkBox();
  if (!s.setUp) {
    h += `<h2>Save your passwords</h2><p>Oldify can remember your passwords and fill them in for you. They stay locked on this computer.</p>
      <p>First, make one <strong>master password</strong>. It’s the only one you’ll need to remember.</p>
      ${err()}
      <label>Master password<input id="p1" type="password" autocomplete="new-password"></label>
      <label>Type it again<input id="p2" type="password" autocomplete="new-password"></label>
      <div class="warn">Write it down and keep it somewhere safe at home. If you forget it, nobody can unlock your saved passwords, not even Oldify.</div>
      <button class="primary" id="setup">Turn on password saving</button>`;
  } else if (!s.unlocked) {
    h += `<h2>Unlock your passwords</h2>${err()}<label>Master password<input id="pu" type="password" autocomplete="current-password" autofocus></label><button class="primary" id="unlock">Unlock</button>
      <p class="small">Oldify locks again after 15 minutes, or when you close the browser.</p>`;
  } else {
    const r = await send({ type: 'list' });
    const list = r.items || [];
    h += `<div class="row"><h2 style="flex:3">My passwords (${list.length})</h2><button class="link" id="lock">Lock</button></div>${err()}`;
    h += st.adding ? `<div class="item"><label>Website<input id="aSite" placeholder="chase.com" value="${esc(st.tabSite)}"></label><label>Username or email<input id="aUser"></label><label>Password<input id="aPass" type="password"></label><div class="row"><button class="secondary" id="aCancel">Cancel</button><button class="primary" id="aSave">Save</button></div></div>`
      : '<button class="primary" id="add">+ Add a password</button>';
    h += list.length ? list.slice().sort((a, b) => a.site.localeCompare(b.site)).map((it) => `<div class="item"><strong>${esc(it.site)}</strong><span class="small">${esc(it.user || 'No username')}</span>${st.shown[it.i] ? `<span class="pw">${esc(st.shown[it.i])}</span>` : ''}
      <div class="row"><button class="secondary" data-show="${it.i}">${st.shown[it.i] ? 'Hide' : 'Show'}</button><button class="secondary" data-copy="${it.i}">Copy</button><button class="secondary" data-del="${it.i}">Delete</button></div></div>`).join('')
      : '<p>No passwords saved yet. When you sign in to a website, Oldify will ask if you want to save it.</p>';
  }
  h += `<button class="link" id="openApp">Open the Oldify app</button>`;
  app.innerHTML = h;
  bind();
}
function bind() {
  const $ = (id) => document.getElementById(id);
  const on = (id, fn) => $(id) && $(id).addEventListener('click', fn);
  const enter = (id, btn) => $(id) && $(id).addEventListener('keydown', (e) => e.key === 'Enter' && $(btn).click());
  enter('p2', 'setup'); enter('pu', 'unlock'); enter('aPass', 'aSave');
  on('setup', async () => {
    const a = $('p1').value, b = $('p2').value;
    if (a.length < 8) { st.error = 'Please use at least 8 letters or numbers.'; return draw(); }
    if (a !== b) { st.error = 'The two passwords don’t match. Please type them again.'; return draw(); }
    $('setup').textContent = 'Setting up…'; $('setup').disabled = true;
    const r = await send({ type: 'setup', pass: a }); st.error = r.error || ''; draw();
  });
  on('unlock', async () => { $('unlock').textContent = 'Unlocking…'; $('unlock').disabled = true; const r = await send({ type: 'unlock', pass: $('pu').value }); st.error = r.error || ''; draw(); });
  on('lock', async () => { await send({ type: 'lock' }); st.shown = {}; draw(); });
  on('add', () => { st.adding = true; st.error = ''; draw(); });
  on('aCancel', () => { st.adding = false; draw(); });
  on('aSave', async () => { const r = await send({ type: 'add', site: $('aSite').value, user: $('aUser').value.trim(), pass: $('aPass').value }); st.error = r.error || ''; if (!r.error) st.adding = false; draw(); });
  document.querySelectorAll('[data-show]').forEach((b) => b.addEventListener('click', async () => { const i = b.dataset.show; if (st.shown[i]) delete st.shown[i]; else st.shown[i] = (await send({ type: 'reveal', i: +i })).pass || ''; draw(); }));
  document.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => { const r = await send({ type: 'reveal', i: +b.dataset.copy }); await navigator.clipboard.writeText(r.pass || ''); b.textContent = 'Copied!'; }));
  document.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.sure) { await send({ type: 'remove', i: +b.dataset.del }); st.shown = {}; draw(); } else { b.dataset.sure = '1'; b.textContent = 'Sure?'; }
  }));
  on('openApp', () => chrome.tabs.create({ url: OLDIFY_APP }));
}
siteCheck().then((c) => { st.check = c; draw(); });
