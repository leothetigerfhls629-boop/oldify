import { initializeApp } from 'firebase/app';
import {
  getAuth, RecaptchaVerifier, signInWithPhoneNumber, onAuthStateChanged, updateProfile,
  connectAuthEmulator, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut,
  GoogleAuthProvider, signInWithPopup, getAdditionalUserInfo,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail
} from 'firebase/auth';
import { firebaseConfig } from './firebase-config.js';
import { mountHome } from './home.js';
import { mountHelper } from './helperview.js';
import { claimInvite, whoDoIHelp, peekInvite } from './helper.js';

const app = document.getElementById('app');

// A family helper opened an invite link: stash it so it survives the email sign-in round trip.
(function stashHelperLink() {
  const url = new URL(location.href);
  const link = url.searchParams.get('helper');
  if (!link) return;
  localStorage.setItem('oldify-helper-link', link);
  url.searchParams.delete('helper');
  history.replaceState(null, '', url.pathname + url.search);
})();

// If the page styles didn't load (an old cached copy right after an update), reload once with fresh files.
window.addEventListener('load', () => {
  const styled = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim();
  if (styled || sessionStorage.getItem('oldify-css-retry')) return;
  sessionStorage.setItem('oldify-css-retry', '1');
  const u = new URL(location.href); u.searchParams.set('v', Date.now());
  location.replace(u.toString());
});
// Texting codes needs Firebase's paid Blaze plan. Set to true once it's turned on.
const TEXT_CODES = false;
const configured = !String(firebaseConfig.apiKey).includes('PASTE_ME');
let auth = null;
if (configured) {
  auth = getAuth(initializeApp(firebaseConfig));
  auth.useDeviceLanguage();
  if (import.meta.env.DEV && localStorage.getItem('oldify-emu')) connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
}

const state = {
  step: 'loading', name: '', phone: '', email: '', error: '', busy: false,
  confirmation: null, perms: {}, method: 'sms', helperInfo: null, helperPreview: null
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
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'That email and password don’t match. If you’ve never made a password, tap "Make or reset my password".';
  if (c.includes('email-already-in-use')) return 'There’s already an Oldify account with that email. Go back and tap Sign in.';
  if (c.includes('weak-password')) return 'Please use a longer password, at least 6 letters or numbers.';
  if (c.includes('popup-blocked')) return 'Your browser blocked the Google window. Please tap the button again.';
  if (c.includes('invalid-action-code')) return 'That email link has expired or was already used. Please ask for a new one.';
  return 'Something went wrong (' + (c || 'unknown') + '). Please try again.';
}

const permList = [
  { id: 'notif', req: true, title: 'Notifications', why: 'So Oldify can pop up and warn you right away.', ask: askNotifications },
  { id: 'loc', req: false, title: 'Location', why: 'Only if you want family to see where you are. You can turn it off any time.', ask: askLocation },
  { id: 'sms', req: false, title: 'Text messages and phone calls', why: 'To spot scam texts and calls.', ask: null }
];

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const swReady = 'serviceWorker' in navigator ? navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).catch(() => null) : Promise.resolve(null);

// Shows a notification. Home Screen apps on iPhone need the service worker to do it.
export async function notify(title, body) {
  const reg = await swReady;
  if (reg && reg.showNotification) return reg.showNotification(title, { body, icon: './icon-192.png' });
  return new Notification(title, { body });
}
window.oldifyNotify = notify;

async function askNotifications() {
  if (isIOS && !isStandalone) return 'needsHomeScreen';
  if (!('Notification' in window)) return 'unsupported';
  const r = await Notification.requestPermission();
  if (r === 'granted') notify('Oldify is on', 'This is how Oldify will warn you.');
  return r;
}
const initialNotif = () => (isIOS && !isStandalone ? 'needsHomeScreen' : ('Notification' in window && Notification.permission === 'granted' ? 'granted' : undefined));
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

function rememberUser(user) {
  if (!state.name && user.displayName) state.name = user.displayName.split(' ')[0];
  Object.assign(saved, { email: user.email || saved.email, name: state.name || saved.name || '' });
  localStorage.setItem('oldify-profile', JSON.stringify(saved));
}

async function signInGoogle() {
  set({ busy: true, error: '' });
  try {
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    const isNew = !!(getAdditionalUserInfo(cred) || {}).isNewUser;
    rememberUser(cred.user);
    state.method = 'google'; state.busy = false;
    await afterSignedIn(cred.user, { returning: !isNew });
  } catch (e) {
    const c = (e && e.code) || '';
    if (c.includes('popup-closed') || c.includes('cancelled-popup')) return set({ busy: false });
    set({ busy: false, error: c.includes('operation-not-allowed') ? 'Google sign-in is not turned on yet in Firebase (Authentication › Sign-in method › Google).' : friendlyError(e) });
  }
}

async function passwordAuth(create) {
  const email = ((document.getElementById('pwEmail') || {}).value || '').trim();
  const pw = (document.getElementById('pw') || {}).value || '';
  if (!/^\S+@\S+\.\S+$/.test(email)) return set({ error: 'Please check your email. It should look like name@example.com.' });
  if (pw.length < 6) return set({ email, error: 'Please type your password (at least 6 letters or numbers).' });
  if (create) { readDetails(); state.email = email; const e = validDetails(true); if (e) return set({ error: e }); }
  set({ busy: true, error: '', email });
  try {
    const cred = create ? await createUserWithEmailAndPassword(auth, email, pw) : await signInWithEmailAndPassword(auth, email, pw);
    if (create && state.name) await updateProfile(cred.user, { displayName: state.name });
    rememberUser(cred.user);
    state.method = 'password'; state.busy = false;
    await afterSignedIn(cred.user, { returning: !create });
  } catch (e) {
    const c = (e && e.code) || '';
    set({ busy: false, error: c.includes('operation-not-allowed') ? 'Password sign-in is not turned on yet in Firebase (Authentication › Sign-in method › Email/Password).' : friendlyError(e) });
  }
}

async function resetPassword() {
  const email = ((document.getElementById('pwEmail') || {}).value || '').trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return set({ error: 'Type your email first, then tap this again.' });
  set({ busy: true, error: '', email });
  try {
    await sendPasswordResetEmail(auth, email, { url: location.origin + location.pathname });
    set({ busy: false, step: 'pwSent' });
  } catch (e) {
    const c = (e && e.code) || '';
    set({ busy: false, error: c.includes('user-not-found') ? 'We couldn’t find an Oldify account with that email. Please check it, or go back and create an account.' : friendlyError(e) });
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
    state.method = 'email';
    await afterSignedIn(cred.user, { returning });
  } catch (e) {
    set({ step: 'details', error: friendlyError(e) });
  }
  return true;
}

// Decide where to send a signed-in person: their own Oldify, or a family helper's view.
let helperUnsub = null;
async function afterSignedIn(user, { returning }) {
  const pendingLink = localStorage.getItem('oldify-helper-link');
  if (pendingLink) {
    localStorage.removeItem('oldify-helper-link');
    try {
      const inv = await claimInvite(pendingLink, user.uid, state.name || user.displayName || 'Helper');
      set({ step: 'helperHome', error: '', helperInfo: { ownerUid: inv.ownerUid, ownerName: inv.ownerName, familyId: inv.familyId } });
      return;
    } catch (e) { /* maybe already claimed by this account before; fall through below */ }
  }
  try {
    const owners = await whoDoIHelp(user.uid);
    const first = Object.entries(owners)[0];
    if (first) {
      const [ownerUid, info] = first;
      set({ step: 'helperHome', error: '', helperInfo: { ownerUid, ownerName: info.ownerName, familyId: info.familyId } });
      return;
    }
  } catch { /* not a helper, or offline: carry on as normal */ }
  set({ step: returning ? 'home' : 'perms', error: '' });
}

function render() {
  const s = state;
  if (s.step === 'home') {
    app.classList.add('home');
    const who = (auth && auth.currentUser) || {};
    mountHome(app, { name: s.name || who.displayName || saved.name || '', uid: who.uid || null, onSignOut: async () => { await signOut(auth); app.classList.remove('home'); set({ step: 'welcome', confirmation: null, perms: {}, helperInfo: null }); } });
    return;
  }
  if (s.step === 'helperHome' && s.helperInfo) {
    app.classList.add('home');
    const who = (auth && auth.currentUser) || {};
    if (helperUnsub) helperUnsub();
    helperUnsub = mountHelper(app, {
      helperName: s.name || who.displayName || '',
      ownerUid: s.helperInfo.ownerUid, ownerName: s.helperInfo.ownerName, familyId: s.helperInfo.familyId,
      onSignOut: async () => { if (helperUnsub) { helperUnsub(); helperUnsub = null; } await signOut(auth); app.classList.remove('home'); set({ step: 'welcome', confirmation: null, perms: {}, helperInfo: null }); }
    });
    return;
  }
  app.classList.remove('home');
  const err = s.error ? `<div class="alert" role="alert">${esc(s.error)}</div>` : '';
  let h = '';
  if (s.helperPreview && ['welcome', 'signin', 'details', 'checkEmail', 'pwSignin', 'pwSent'].includes(s.step)) {
    h += `<div class="info">You’re signing in to help <strong>${esc(s.helperPreview.ownerName)}</strong> on Oldify.</div>`;
  }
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
      <p>Sign in to Oldify.</p>
      ${err}
      <button class="google" id="google" ${s.busy ? 'disabled' : ''}><span class="g">G</span> Continue with Google</button>
      <button class="secondary" data-go="pwSignin">Sign in with email and password</button>
      <button class="link" id="signinKnown" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Sending…' : 'Email a sign-in link to ' + esc(saved.email)}</button>
      <button class="link" data-go="details">Create a new account</button>
    </div>` : `<div class="center">
      <h1>Welcome to Oldify</h1>
      <p>Oldify watches for scams, helps when you get stuck, and keeps your family in the loop.</p>
      ${err}
      <button class="google" id="google" ${s.busy ? 'disabled' : ''}><span class="g">G</span> Continue with Google</button>
      <button class="secondary" data-go="pwSignin">Sign in with email and password</button>
      <button class="secondary" data-go="details">Create an account</button>
      <p class="small">New here? Creating an account takes about 2 minutes. You can ask family to help.</p>
      <p class="small"><a href="./get/">About Oldify</a> · <a href="./privacy/">Privacy policy</a></p>
    </div>`;
  } else if (s.step === 'signin') {
    h += `<h1>Sign in</h1>
      <p>Type the email you used for Oldify. We’ll email you a link to sign in, so there’s no password.</p>
      <label>Your email<input id="email" type="email" autocomplete="email" placeholder="name@example.com" value="${esc(s.email)}"></label>
      ${err}
      <button class="primary" id="signinSend" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Sending…' : 'Email me a sign-in link'}</button>
      <button class="link" data-go="welcome">Back</button>`;
  } else if (s.step === 'pwSignin') {
    h += `<h1>Sign in</h1>
      <label>Your email<input id="pwEmail" type="email" autocomplete="username" placeholder="name@example.com" value="${esc(s.email || saved.email || '')}"></label>
      <label>Your password<input id="pw" type="password" autocomplete="current-password"></label>
      ${err}
      <button class="primary" id="pwGo" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Signing in…' : 'Sign in'}</button>
      <button class="secondary" id="pwReset" ${s.busy ? 'disabled' : ''}>Make or reset my password</button>
      <p class="small">Never made a password? Tap the button above and we’ll email you a link to make one.</p>
      <button class="link" data-go="welcome">Back</button>`;
  } else if (s.step === 'pwSent') {
    h += `<h1>Check your email</h1>
      <p>We sent a link to <strong>${esc(s.email)}</strong>. Tap it, type a new password, then come back here and sign in with it.</p>
      <p>Can’t find it? Look in your junk or spam folder.</p>
      <button class="primary" data-go="pwSignin">I made my password, sign in</button>
      <button class="link" data-go="welcome">Back</button>`;
  } else if (s.step === 'details') {
    h += `<div class="step">Step 1 of 3</div>
      <h1>Tell us about you</h1>
      <p>Your phone number is saved so family and Oldify can reach you.</p>
      <label>Your first name<input id="name" autocomplete="given-name" value="${esc(s.name)}"></label>
      <label>Your phone number<input id="phone" type="tel" autocomplete="tel" placeholder="(555) 123-4567" value="${esc(s.phone)}"></label>
      ${err}
      <button class="google" id="googleNew" ${s.busy ? 'disabled' : ''}><span class="g">G</span> Continue with Google</button>
      <p class="small center-text">or make a password</p>
      <label>Your email<input id="pwEmail" type="email" autocomplete="username" placeholder="name@example.com" value="${esc(s.email)}"></label>
      <label>Make a password<input id="pw" type="password" autocomplete="new-password" placeholder="At least 6 letters or numbers"></label>
      <button class="primary" id="pwCreate" ${s.busy ? 'disabled' : ''}>${s.busy ? 'Creating…' : 'Create my account'}</button>
      <button class="link" id="toEmail" ${s.busy ? 'disabled' : ''}>Email me a sign-in link instead</button>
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
      ${isStandalone ? `<div class="howto"><strong>Did the link open in Safari instead?</strong> In the email, press and hold the link, tap <strong>Copy Link</strong>, and paste it here.<label style="margin-top:10px">Paste the link<input id="pasteLink" placeholder="https://..."></label><button class="primary" id="usePasted" style="margin-top:10px;width:100%">Sign me in</button></div>` : ''}
      ${err}
      <button class="secondary" id="toEmail" ${s.busy ? 'disabled' : ''}>Send the link again</button>
      <button class="link" data-go="details">Change my email</button>`;
  } else if (s.step === 'perms') {
    h += `<div class="step">Step 3 of 3</div>
      <h1>Let Oldify help you</h1>
      <p>Your device will ask you to confirm each one. You can change these any time.</p>
      ${permList.map((p) => {
        const v = p.id === 'notif' && s.perms.notif === undefined ? initialNotif() : s.perms[p.id];
        let body;
        if (!p.ask) body = `<p class="note">Coming with the Oldify Android app. Nothing to do here.</p>`;
        else if (v === 'granted') body = `<button class="allowed" disabled>Allowed</button>`;
        else if (v === 'needsHomeScreen') body = `<div class="howto"><strong>On iPhone, add Oldify to your Home Screen first:</strong><ol><li>Tap the <strong>Share</strong> button (a square with an arrow pointing up).</li><li>Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li><li>Open Oldify from its new icon on your Home Screen and turn on notifications there.</li></ol></div>`;
        else if (v === 'denied' && p.id === 'loc') body = `<div class="howto"><strong>Location is blocked.</strong> ${isIOS ? 'On iPhone: open <strong>Settings › Privacy &amp; Security › Location Services › Safari Websites</strong> and choose <strong>While Using the App</strong>.' : 'Tap the lock or settings icon next to the web address and set Location to Allow.'}</div><button class="secondary" data-perm="${p.id}">Try again</button>`;
        else if (v === 'denied') body = `<div class="howto"><strong>Notifications are blocked.</strong> ${isIOS ? 'Open <strong>Settings › Notifications › Oldify</strong> and turn on Allow Notifications.' : 'Tap the lock or settings icon next to the web address and set Notifications to Allow.'}</div><button class="secondary" data-perm="${p.id}">Try again</button>`;
        else if (v === 'unsupported') body = `<p class="note">This browser can’t do this. You can skip it.</p>`;
        else body = `<button class="primary" data-perm="${p.id}">Allow</button>`;
        const need = p.id === 'notif' && isIOS && !isStandalone ? 'Do this later' : (p.req ? 'Needed' : 'Optional');
        return `<div class="card ${v === 'granted' ? 'on' : ''}"><div class="top"><div class="title">${p.title}</div><div class="need">${need}</div></div><p>${p.why}</p>${body}</div>`;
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
  Object.assign(state, { name: v('name').trim(), phone: v('phone').trim(), email: (v('email') || v('pwEmail')).trim() });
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
  on('toEmail', () => { localStorage.removeItem('oldify-signin-mode'); if (document.getElementById('name')) readDetails(); const e = validDetails(true); if (e) return set({ step: 'details', error: e }); if (needAuth()) sendEmailLink(); });
  on('google', () => { if (needAuth()) signInGoogle(); });
  on('googleNew', () => { readDetails(); if (!state.name) return set({ error: 'Please type your first name.' }); if (needAuth()) signInGoogle(); });
  on('pwGo', () => { if (needAuth()) passwordAuth(false); });
  on('pwCreate', () => { if (needAuth()) passwordAuth(true); });
  on('pwReset', () => { if (needAuth()) resetPassword(); });
  const pwIn = document.getElementById('pw');
  if (pwIn) pwIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') (document.getElementById('pwGo') || document.getElementById('pwCreate')).click(); });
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
    const miss = permList.filter((p) => { const v = state.perms[p.id] ?? (p.id === 'notif' ? initialNotif() : undefined); return p.req && p.ask && !['granted', 'unsupported', 'needsHomeScreen'].includes(v); });
    if (miss.length) return set({ error: 'Oldify can’t warn you without: ' + miss.map((p) => p.title).join(', ') + '.' });
    set({ step: 'done', error: '' });
  });
  on('toHome', () => set({ step: 'home' }));
  on('usePasted', async () => {
    const link = (document.getElementById('pasteLink').value || '').trim();
    if (!isSignInWithEmailLink(auth, link)) return set({ error: 'That doesn’t look like the Oldify sign-in link. Please copy the whole link from the email.' });
    try {
      const cred = await signInWithEmailLink(auth, state.email || saved.email, link);
      Object.assign(saved, { email: cred.user.email }); localStorage.setItem('oldify-profile', JSON.stringify(saved));
      const returning = localStorage.getItem('oldify-signin-mode') === 'return';
      localStorage.removeItem('oldify-signin-mode');
      set({ step: returning ? 'home' : 'perms', error: '' });
    } catch (e) { set({ error: friendlyError(e) }); }
  });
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
  const pendingLink = localStorage.getItem('oldify-helper-link');
  if (pendingLink) peekInvite(pendingLink).then((inv) => { if (inv) set({ helperPreview: inv }); }).catch(() => {});
  const handled = await finishEmailLink();
  if (handled) return;
  let first = true;
  onAuthStateChanged(auth, async (user) => {
    if (!first) return;
    first = false;
    if (user) await afterSignedIn(user, { returning: true }); // signed in already: go straight to home (or a helper view)
    else set({ step: 'welcome' });
  });
})();
if (import.meta.env.DEV) window.__oldifySet = set;
