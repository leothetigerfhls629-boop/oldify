import { initializeApp } from 'firebase/app';
import {
  getAuth, RecaptchaVerifier, signInWithPhoneNumber, onAuthStateChanged, updateProfile,
  sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut
} from 'firebase/auth';
import { firebaseConfig } from './firebase-config.js';
import { mountHome } from './home.js';

const app = document.getElementById('app');
// Texting codes needs Firebase's paid Blaze plan. Set to true once it's turned on.
const TEXT_CODES = false;
const configured = !String(firebaseConfig.apiKey).includes('PASTE_ME');
let auth = null;
if (configured) {
  auth = getAuth(initializeApp(firebaseConfig));
  auth.useDeviceLanguage();
}

const state = {
  step: 'loading', name: '', phone: '', email: '', error: '', busy: false,
  confirmation: null, perms: {}, method: 'sms'
};
const saved = JSON.parse(localStorage.getItem('oldify-profile') || '{}');
Object.assign(state, { name: saved.name || '', phone: saved.phone || '', email: saved.email || '' });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const set = (patch) => { Object.assign(state, patch); render(); };
const saveProfile = () => { Object.assign(saved, { name: state.name, phone: state.phone, email: state.email }); localStorage.setItem('oldify-profile', JSON.stringify(saved)); };

// Turn "(555) 123-4567" into "+15551234567". Numbers that already start with + are kept.
function toE164(raw) {
  const t = raw.trim();
  const d = t.replace(/\D/g, '');
  if (t.startsWith('+')) return '+' + d;
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d.startsWith('1')) return '+' + d;
  return null;
}

function friendlyError(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-phone-number')) return 'That phone number doesn’t look right. Please check it.';
  if (c.includes('invalid-verification-code')) return 'That code isn’t right. Please check the text and try again.';
  if (c.includes('code-expired')) return 'That code has expired. Tap "Send the code again".';
  if (c.includes('too-many-requests') || c.includes('quota-exceeded')) return 'Too many tries. Please wait a few minutes and try again.';
  if (c.includes('billing-not-enabled') || c.includes('operation-not-allowed')) return 'BILLING';
  if (c.includes('invalid-email')) return 'That email doesn’t look right. Please check it.';
  if (c.includes('invalid-action-code')) return 'That email link has expired or was already used. Please ask for a new one.';
  return 'Something went wrong (' + (c || 'unknown') + '). Please try again.';
}

const permList = [
  { id: 'notif', req: true, title: 'Notifications', why: 'So Oldify can pop up and warn you right away.', ask: askNotifications },
  { id: 'loc', req: false, title: 'Location', why: 'Only if you want family to see where you are. You can turn it off any time.', ask: askLocation },
  { id: 'sms', req: false, title: 'Text messages and phone calls', why: 'To spot scam texts and calls. This comes with the Oldify Android app, which can ask for it.', ask: null }
];

async function askNotifications() {
  if (!('Notification' in window)) return 'unsupported';
  const r = await Notification.requestPermission();
  if (r === 'granted') new Notification('Oldify is on', { body: 'This is how Oldify will warn you.' });
  return r;
}
function askLocation() {
  return new Promise((res) => {
    if (!navigator.geolocation) return res('unsupported');
    navigator.geolocation.getCurrentPosition(() => res('granted'), () => res('denied'), { timeout: 15000 });
  });
}

function getVerifier() {
  if (!window.oldifyVerifier) {
    window.oldifyVerifier = new RecaptchaVerifier(auth, 'recaptcha', { size: 'invisible' });
  }
  return window.oldifyVerifier;
}

async function sendText() {
  const e164 = toE164(state.phone);
  if (!e164) return set({ error: 'Please check your phone number. It should have 10 numbers.' });
  set({ busy: true, error: '' });
  try {
    const confirmation = await signInWithPhoneNumber(auth, e164, getVerifier());
    set({ busy: false, confirmation, step: 'code', method: 'sms' });
  } catch (e) {
    const msg = friendlyError(e);
    if (window.oldifyVerifier) { window.oldifyVerifier.clear(); window.oldifyVerifier = null; }
    if (msg === 'BILLING') set({ busy: false, step: 'noSms' });
    else set({ busy: false, error: msg });
  }
}

async function sendEmailLink() {
  set({ busy: true, error: '' });
  try {
    await sendSignInLinkToEmail(auth, state.email.trim(), { url: location.origin + location.pathname, handleCodeInApp: true });
    localStorage.setItem('oldify-email-for-signin', state.email.trim());
    set({ busy: false, step: 'checkEmail', method: 'email' });
  } catch (e) {
    const msg = friendlyError(e);
    set({ busy: false, error: msg === 'BILLING' ? 'Email sign-in is not turned on yet in Firebase (Authentication › Sign-in method › Email/Password › Email link).' : msg });
  }
}

async function checkCode(code) {
  if (!/^\d{6}$/.test(code)) return set({ error: 'The code has 6 numbers. Please check and try again.' });
  set({ busy: true, error: '' });
  try {
    const cred = await state.confirmation.confirm(code);
    if (state.name) await updateProfile(cred.user, { displayName: state.name });
    set({ busy: false, step: 'perms' });
  } catch (e) {
    set({ busy: false, error: friendlyError(e) });
  }
}

// Coming back from the email link
async function finishEmailLink() {
  if (!configured || !isSignInWithEmailLink(auth, location.href)) return false;
  let email = localStorage.getItem('oldify-email-for-signin') || state.email;
  if (!email) email = window.prompt('Please type your email again to finish signing in.') || '';
  try {
    const cred = await signInWithEmailLink(auth, email, location.href);
    localStorage.removeItem('oldify-email-for-signin');
    Object.assign(saved, { email, name: saved.name || cred.user.displayName || '' }); localStorage.setItem('oldify-profile', JSON.stringify(saved));
    if (!state.name) state.name = saved.name;
    if (state.name) await updateProfile(cred.user, { displayName: state.name });
    history.replaceState(null, '', location.pathname);
    const returning = localStorage.getItem('oldify-signin-mode') === 'return';
    localStorage.removeItem('oldify-signin-mode');
    set({ step: returning ? 'home' : 'perms', method: 'email', error: '' });
  } catch (e) {
    set({ step: 'details', error: friendlyError(e) });
  }
  return true;
}

function render() {
  const s = state;
  if (s.step === 'home') {
    app.classList.add('home');
    const who = (auth && auth.currentUser) || {};
    mountHome(app, { name: s.name || who.displayName || '', onSignOut: async () => { await signOut(auth); app.classList.remove('home'); set({ step: 'welcome', confirmation: null, perms: {} }); } });
    return;
  }
  app.classList.remove('home');
  const err = s.error ? `<div class="alert" role="alert">${esc(s.error)}</div>` : '';
  let h = '';
  if (!configured) {
    h += `<div class="info"><strong>Setup needed:</strong> paste your Firebase settings into <code>src/firebase-config.js</code>. Until then, codes can’t be sent.</div>`;
  }
  const known = !!saved.email;
  if (s.step === 'loading') {
    h += `<div class="center"><h1>Oldify</h1><p>Opening…</p></div>`;
  } else if (s.step === 'signedIn') {
    const who = (auth && auth.currentUser) || {};
    h += `<div class="center">
      <h1>Welcome back, ${esc(s.name || who.displayName || 'friend')}!</h1>
      <p>You’re still signed in as <strong>${esc(who.email || who.phoneNumber || s.email)}</strong>.</p>
      <button class="primary" id="toHome">Continue</button>
      <button class="link" id="signoutStart">Not you? Sign out</button>
    </div>`;
  } else if (s.step === 'welcome') {
    h += known ? `<div class="center">
      <h1>Welcome back${saved.name ? ', ' + esc(saved.name) : ''}!</h1>
      <p>Sign in to Oldify. We’ll email you a link, so there’s no password to remember.</p>
      ${err}
      <button class="primary" id="signinKnown" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Sending…' : 'Sign in as ' + esc(saved.email)}</button>
      <button class="secondary" data-go="signin">Use a different email</button>
      <button class="link" data-go="details">Create a new account</button>
    </div>` : `<div class="center">
      <h1>Welcome to Oldify</h1>
      <p>Oldify watches for scams, helps when you get stuck, and keeps your family in the loop.</p>
      <button class="primary" data-go="signin">Sign in</button>
      <button class="secondary" data-go="details">Create an account</button>
      <p class="small">New here? Creating an account takes about 2 minutes. You can ask family to help.</p>
    </div>`;
  } else if (s.step === 'signin') {
    h += `<h1>Sign in</h1>
      <p>Type the email you used for Oldify. We’ll email you a link to sign in, so there’s no password.</p>
      <label>Your email<input id="email" type="email" autocomplete="email" placeholder="name@example.com" value="${esc(s.email)}"></label>
      ${err}
      <button class="primary" id="signinSend" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Sending…' : 'Email me a sign-in link'}</button>
      <button class="link" data-go="welcome">Back</button>`;
  } else if (s.step === 'details') {
    h += `<div class="step">Step 1 of 3</div>
      <h1>Tell us about you</h1>
      <p>We’ll email you a sign-in link to make sure it’s really you. Your phone number is saved so family and Oldify can reach you.</p>
      <label>Your first name<input id="name" autocomplete="given-name" value="${esc(s.name)}"></label>
      <label>Your phone number<input id="phone" type="tel" autocomplete="tel" placeholder="(555) 123-4567" value="${esc(s.phone)}"></label>
      <label>Your email<input id="email" type="email" autocomplete="email" placeholder="name@example.com" value="${esc(s.email)}"></label>
      ${err}
      <button class="primary" id="toEmail" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Sending…' : 'Email me a sign-in link'}</button>
      ${TEXT_CODES ? `<button class="secondary" id="toCode" ${s.busy ? 'disabled' : ''}>Text me a code instead</button>` : ''}
      <button class="link" data-go="welcome">Back</button>`;
  } else if (s.step === 'code') {
    h += `<div class="step">Step 2 of 3</div>
      <h1>Check your texts</h1>
      <p>We just texted a 6-number code to <strong>${esc(s.phone)}</strong>. Type it below.</p>
      <label>Your code<input id="code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>
      ${err}
      <button class="primary" id="verify" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Checking…' : 'Continue'}</button>
      <button class="secondary" id="resend" ${s.busy ? 'disabled' : ''}>Send the code again</button>
      <button class="link" data-go="details">Change my phone number</button>`;
  } else if (s.step === 'noSms') {
    h += `<h1>Texts aren’t turned on yet</h1>
      <p>This Firebase project is on the free plan, which can’t send texts. We can email you a sign-in link instead, for free.</p>
      ${err}
      <button class="primary" id="toEmail" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Sending…' : 'Email me a sign-in link'}</button>
      <button class="link" data-go="details">Back</button>`;
  } else if (s.step === 'checkEmail') {
    h += `<div class="step">Step 2 of 3</div>
      <h1>Check your email</h1>
      <p>We sent a sign-in link to <strong>${esc(s.email)}</strong>. Open it on this device and tap the link.</p>
      <p>Can’t find it? Look in your junk or spam folder.</p>
      ${err}
      <button class="secondary" id="toEmail" ${s.busy ? 'disabled' : ''}>Send the link again</button>
      <button class="link" data-go="details">Change my email</button>`;
  } else if (s.step === 'perms') {
    h += `<div class="step">Step 3 of 3</div>
      <h1>Let Oldify help you</h1>
      <p>Your device will ask you to confirm each one. You can change these any time.</p>
      ${permList.map((p) => {
        const v = s.perms[p.id];
        const btn = !p.ask ? `<button class="secondary" disabled>Comes with the Android app</button>`
          : v === 'granted' ? `<button class="allowed" disabled>Allowed</button>`
          : v === 'denied' ? `<button class="secondary" data-perm="${p.id}">Blocked. Allow it in your browser settings, then tap here</button>`
          : v === 'unsupported' ? `<button class="secondary" disabled>This device can’t do this</button>`
          : `<button class="primary" data-perm="${p.id}">Allow</button>`;
        return `<div class="card ${v === 'granted' ? 'on' : ''}"><div class="top"><div class="title">${p.title}</div><div class="need">${p.req ? 'Needed' : 'Optional'}</div></div><p>${p.why}</p>${btn}</div>`;
      }).join('')}
      ${err}
      <button class="primary" id="finish">Finish setting up</button>`;
  } else if (s.step === 'done') {
    const who = (auth && auth.currentUser) || {};
    h += `<div class="center">
      <h1>You’re all set, ${esc(s.name || who.displayName || 'friend')}!</h1>
      <div class="ok">Signed in with ${esc(who.phoneNumber || who.email || 'your account')}</div>
      <p>Oldify is now watching out for you. If anything looks risky, it will warn you in big, plain words.</p>
      <button class="primary" id="toHome">Go to my home screen</button>
    </div>`;
  }
  app.innerHTML = h;
  bind();
  const first = app.querySelector('input');
  if (first && !first.value) first.focus();
}

function readDetails() {
  const v = (id) => (document.getElementById(id) || {}).value || '';
  Object.assign(state, { name: v('name').trim(), phone: v('phone').trim(), email: v('email').trim() });
  saveProfile();
}
function validDetails(needPhone) {
  if (!state.name) return 'Please type your first name.';
  if (needPhone && !toE164(state.phone)) return 'Please check your phone number. It should have 10 numbers.';
  if (!/^\S+@\S+\.\S+$/.test(state.email)) return 'Please check your email. It should look like name@example.com.';
  return '';
}

function bind() {
  app.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => set({ step: b.dataset.go, error: '' })));
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
  const needAuth = () => { if (!configured) { set({ error: 'Firebase isn’t set up yet, so no code can be sent.' }); return false; } return true; };
  on('toCode', () => { readDetails(); const e = validDetails(true); if (e) return set({ error: e }); if (needAuth()) sendText(); });
  on('toEmail', () => { localStorage.removeItem('oldify-signin-mode'); if (document.getElementById('email')) readDetails(); const e = validDetails(true); if (e) return set({ step: 'details', error: e }); if (needAuth()) sendEmailLink(); });
  on('verify', () => checkCode((document.getElementById('code').value || '').replace(/\D/g, '')));
  on('resend', () => sendText());
  const code = document.getElementById('code');
  if (code) code.addEventListener('keydown', (e) => { if (e.key === 'Enter') document.getElementById('verify').click(); });
  app.querySelectorAll('[data-perm]').forEach((b) => b.addEventListener('click', async () => {
    const p = permList.find((x) => x.id === b.dataset.perm);
    const r = await p.ask();
    set({ perms: Object.assign({}, state.perms, { [p.id]: r }), error: '' });
  }));
  on('finish', () => {
    const miss = permList.filter((p) => p.req && p.ask && state.perms[p.id] !== 'granted' && state.perms[p.id] !== 'unsupported');
    if (miss.length) return set({ error: 'Oldify can’t warn you without: ' + miss.map((p) => p.title).join(', ') + '.' });
    set({ step: 'done', error: '' });
  });
  on('toHome', () => set({ step: 'home' }));
  on('signoutStart', async () => { await signOut(auth); set({ step: 'welcome', error: '' }); });
  on('signinKnown', () => { state.email = saved.email; localStorage.setItem('oldify-signin-mode', 'return'); sendEmailLink(); });
  on('signinSend', () => {
    const email = (document.getElementById('email').value || '').trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return set({ error: 'Please check your email. It should look like name@example.com.' });
    state.email = email; localStorage.setItem('oldify-signin-mode', 'return'); sendEmailLink();
  });
}

(async function start() {
  if (!configured) { state.step = 'welcome'; render(); return; }
  render();
  const handled = await finishEmailLink();
  if (handled) return;
  let first = true;
  onAuthStateChanged(auth, (user) => {
    if (!first) return;
    first = false;
    set({ step: user ? 'signedIn' : 'welcome' });
  });
})();
