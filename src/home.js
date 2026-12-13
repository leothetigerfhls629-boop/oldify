// The signed-in part of Oldify: Home, Is this real?, Help, Calendar and Family.
// Calendar and family are kept on this device (localStorage) for now.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// ---------- Is this real? ----------
const RULES = [
  [/gift ?card|itunes|google play card|steam card/, 'Asks for gift cards. Real companies and government offices never want payment in gift cards.'],
  [/bitcoin|crypto|btc|wire transfer|zelle|western union|cash app|venmo/, 'Asks for crypto, wire or app payments, which are almost impossible to get back.'],
  [/urgent|immediately|within 24|right away|final notice|act now|suspended|locked|expire/, 'Tries to rush you. Scammers want you to act before you think.'],
  [/click|tap here|https?:|www\.|\.co\b|\.xyz|\.top\b|bit\.ly|tinyurl/, 'Has a link. Go to the company’s website or app yourself instead of tapping it.'],
  [/virus|infected|hacked|microsoft|apple support|tech support|call this number|call us now/, 'Says your device has a problem and gives a number to call. That is a classic trick.'],
  [/grandma|grandpa|bail|jail|don.t tell (mom|dad)|accident|new number/, 'Someone "family" in trouble or with a new number asking for money. Call them on their usual number first.'],
  [/social security|medicare|irs|warrant|police|arrest|lawsuit/, 'Pretends to be the government or police. They write letters and never threaten you by text or phone.'],
  [/password|verify your account|confirm your identity|code we sent|one.time code|pin\b|ssn/, 'Asks for a password, code or ID number. Never share these with anyone who contacts you.'],
  [/won|winner|prize|lottery|congratulations|sweepstakes/, 'Says you won something you never entered.'],
  [/toll|unpaid|package (is )?on hold|delivery fee|redeliver/, 'An unpaid toll or delivery fee text. These are some of the most common scams right now.']
];
function checkText(t) {
  const s = (t || '').toLowerCase();
  if (!s.trim()) return null;
  const reasons = RULES.filter((r) => r[0].test(s)).map((r) => r[1]);
  if (reasons.length >= 2) return { kind: 'scam', title: 'This looks like a scam', sub: 'Don’t reply, tap links, call back or pay.', reasons };
  if (reasons.length === 1) return { kind: 'careful', title: 'Be careful', sub: 'Something here is a warning sign.', reasons };
  return { kind: 'ok', title: 'This looks OK', sub: 'We didn’t spot common scam signs.', reasons: ['If you still feel unsure, ask a family helper before doing anything.'] };
}

// ---------- Before I pay ----------
const PAY_HOW = [['card', 'Credit or debit card'], ['check', 'A check'], ['app', 'Zelle, Venmo or Cash App'], ['bank', 'Bank transfer'], ['wire', 'Wire or Western Union'], ['gift', 'Gift cards'], ['crypto', 'Bitcoin or crypto'], ['cash', 'Cash, in person or by mail']];
const PAY_WHO = [['me', 'I contacted them myself'], ['call', 'They called me'], ['text', 'They texted or emailed me'], ['popup', 'A pop-up on my screen'], ['online', 'Someone I met online']];
function checkPay(p) {
  const r = [];
  if (p.how === 'gift') r.push('Gift cards are only for gifts. Anyone asking to be paid in gift cards is a scammer.');
  if (p.how === 'crypto') r.push('Bitcoin and crypto payments can’t be undone. Real businesses and the government never ask for them.');
  if (p.how === 'wire') r.push('Wire transfers are almost impossible to get back once sent.');
  if (p.how === 'cash' && p.who !== 'me') r.push('Someone who contacted you wants cash. Couriers picking up cash is a common scam.');
  if (p.how === 'app' && p.who !== 'me') r.push('Zelle, Venmo and Cash App are meant for people you know. Money sent to a stranger is hard to get back.');
  if (p.who === 'popup') r.push('Pop-ups that ask for money or a call are always fake.');
  if (p.who === 'online') r.push('People met online who ask for money are very often scammers.');
  if (p.who === 'call' || p.who === 'text') r.push('They contacted you first. Hang up and call the company on a number you already trust.');
  if (p.rush) r.push('They are rushing you. Real companies give you time to think.');
  if (p.secret) r.push('They asked you to keep it secret. That is a big warning sign.');
  const big = p.amount >= 500;
  const danger = ['gift', 'crypto', 'wire'].includes(p.how) || p.secret || p.who === 'popup' || r.length >= 2;
  if (danger) return { kind: 'scam', title: 'Stop. Don’t pay yet.', sub: 'This has signs of a scam. Talk to someone you trust first.', reasons: r, big };
  if (r.length) return { kind: 'careful', title: 'Be careful', sub: 'Something here is a warning sign.', reasons: r, big };
  return { kind: 'ok', title: 'This looks OK', sub: big ? 'It’s a big payment, so it’s a good idea to let your family know.' : 'We didn’t spot common warning signs.', reasons: [], big };
}
const money = (n) => '$' + Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });

// ---------- Help guides ----------
const TOPICS = { all: 'All', calls: 'Calls & texts', photos: 'Photos', video: 'Video calls', settings: 'Phone settings', money: 'Apps & money', health: 'Health', safety: 'Staying safe' };
const G = (topic, title, steps) => ({ topic, title, steps });
const GUIDES = [
  G('calls', 'Call someone in my contacts', ['Tap the green Phone app.', 'Tap Contacts at the bottom.', 'Tap the person’s name.', 'Tap the phone button next to their number.']),
  G('calls', 'Send a text message', ['Open the Messages app. It looks like a speech bubble.', 'Tap the pencil button to start a new message.', 'Type the person’s name and tap it.', 'Tap the box at the bottom and type your message.', 'Tap the arrow to send it.']),
  G('calls', 'Send a voice message', ['Open the Messages app and tap the person’s name.', 'Press and hold the microphone button.', 'Keep holding while you talk.', 'Let go to send it.']),
  G('calls', 'Listen to my voicemail', ['Open the Phone app.', 'Tap Voicemail at the bottom.', 'Tap the message you want to hear.', 'Tap Play. Tap Speaker if it is too quiet.']),
  G('calls', 'Block a number that keeps calling', ['Open the Phone app and tap Recents.', 'Tap the small i next to the number.', 'Scroll down and tap Block this caller.', 'Tap Block again to be sure.']),
  G('photos', 'Send a photo to family', ['Open the Photos app.', 'Tap the photo you want to send so it fills the screen.', 'Tap the Share button. It looks like a square with an arrow.', 'Tap the name of the person you want to send it to.']),
  G('photos', 'Take a photo or selfie', ['Open the Camera app.', 'To take a selfie, tap the button with two curved arrows.', 'Hold the phone steady and smile.', 'Tap the big white circle.']),
  G('photos', 'Find an old photo', ['Open the Photos app.', 'Tap Search.', 'Type a word like beach, Christmas or a person’s name.', 'Tap a photo to see it big.']),
  G('photos', 'Delete a photo', ['Open the Photos app and tap the photo.', 'Tap the trash can button.', 'Tap Delete Photo to be sure.', 'Changed your mind? It stays in Recently Deleted for 30 days.']),
  G('video', 'Join a video doctor visit', ['Find the text or email from your doctor’s office.', 'Tap the link that says Join visit.', 'If asked, tap Allow so the doctor can see and hear you.', 'Hold the phone at eye level and wait for the doctor.']),
  G('video', 'Video call my grandkids', ['Open the FaceTime or WhatsApp app.', 'Tap your grandchild’s name.', 'Tap the video camera button.', 'Hold the phone in front of your face so they can see you.']),
  G('video', 'Fix it when they can’t hear me', ['Look for a microphone button with a line through it.', 'Tap it once so the line goes away.', 'Hold the phone closer to your mouth.', 'Ask them: can you hear me now?']),
  G('settings', 'Make the words bigger', ['Open Settings. It has a gray gear icon.', 'Tap Display (or Display & Brightness).', 'Tap Text Size or Font size.', 'Drag the slider to the right until the words are easy to read.']),
  G('settings', 'Turn the volume up', ['Find the buttons on the side of the phone.', 'Press the top button a few times.', 'Watch the bar on the screen get longer.']),
  G('settings', 'Connect to Wi-Fi', ['Open Settings.', 'Tap Wi-Fi.', 'Tap the name of your home network.', 'Type the password. It is often on a sticker on your internet box.', 'Tap Join.']),
  G('settings', 'Charge my phone', ['Find your charger.', 'Plug the small end into the bottom of the phone.', 'A lightning bolt on the battery means it is charging.']),
  G('money', 'Download an app safely', ['Open the App Store or Play Store. Only get apps from there.', 'Tap Search and type the app’s name.', 'Check the name and maker are right, and that it has lots of reviews.', 'Tap Get or Install.']),
  G('money', 'Check my bank balance safely', ['Open your bank’s app. Never use a link from a text or email.', 'Sign in.', 'Your balance is at the top.', 'Close the app when you are done.']),
  G('health', 'Set a pill reminder', ['Open the Clock app.', 'Tap Alarm, then the plus button.', 'Pick the time you take your pills.', 'Tap Label and type the pill name.', 'Tap Save.']),
  G('health', 'Refill a prescription', ['Open your pharmacy’s app.', 'Tap Refill.', 'Pick the medicine you need.', 'Choose pick up or delivery and tap Submit.']),
  G('safety', 'Know if a message is a scam', ['Is it rushing you, or asking for money, gift cards or a code?', 'Don’t tap any links in it.', 'Copy the message into Is this real? in Oldify.', 'Still unsure? Text a family helper from the Family screen.']),
  G('safety', 'Make a strong password', ['Think of three random words, like teapot river garden.', 'Put them together with a number: TeapotRiverGarden7.', 'Use a different one for each important account.'])
];

// ---------- Add to Home Screen ----------
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installPrompt = null; // Android/Chrome offer their own Install button
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });

const canShareScreen = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !/Android|iPhone|iPad|iPod/.test(navigator.userAgent);

import * as gcal from './gcal.js';
import * as helperApi from './helper.js';
import { dayKey, timeLabel, dosesToday } from './meds.js';

// ---------- Screen ----------
export function mountHome(root, { name, uid, onSignOut }) {
  const st = {
    tab: 'home', big: load('oldify-big', false),
    text: '', verdict: null,
    pay: { to: '', amount: '', how: '', who: '', rush: false, secret: false }, payResult: null,
    topic: 'all', query: '', guide: null, step: 0,
    events: load('oldify-events', []), addingEv: false,
    gEvents: load('oldify-gcal', []), gOn: !!load('oldify-gcal-on', false) && gcal.gcalReady(), gDeletes: load('oldify-gcal-del', []), gSync: load('oldify-gcal-time', 0), gBusy: false,
    meds: load('oldify-meds', []), medLog: load('oldify-meds-log', {}), medForm: null,
    family: load('oldify-family', []), famForm: null, editFam: null, invite: null, inviteBusy: false,
    msg: '',
    browser: null,
    share: null, // { status, url, stop } while sharing the screen
    showInstall: !isStandalone() && Date.now() > (load('oldify-install-later', 0) || 0)
  };
  // Give every family member a stable id (older saved lists may not have one).
  let changedIds = false;
  st.family.forEach((f) => { if (!f.id) { f.id = 'f' + Math.random().toString(36).slice(2) + Date.now().toString(36); changedIds = true; } });
  if (changedIds) store('oldify-family', st.family);
  const syncCloud = () => { if (uid) helperApi.syncOwnerData(uid, { family: st.family, events: st.events }); };
  syncCloud();
  // Watch each not-yet-claimed family member so the Family tab updates the moment someone accepts their invite.
  const watchedLinks = new Set();
  function watchPendingLinks() {
    if (!uid) return;
    st.family.forEach((f) => {
      if (f.helperUid || watchedLinks.has(f.id)) return;
      watchedLinks.add(f.id);
      helperApi.watchFamilyLink(uid, f.id, (helperUid, helperName) => {
        const match = st.family.find((x) => x.id === f.id); if (!match) return;
        match.helperUid = helperUid; match.helperName = helperName;
        store('oldify-family', st.family); flash(helperName + ' has signed in to help you.'); 
      });
    });
  }
  watchPendingLinks();
  // Keep only the last two weeks of the medicine log.
  Object.keys(st.medLog).sort().slice(0, -14).forEach((d) => delete st.medLog[d]);
  const saveMeds = () => { store('oldify-meds', st.meds); store('oldify-meds-log', st.medLog); if (uid) helperApi.syncMeds(uid, st.meds, st.medLog); };
  if (uid && st.meds.length) helperApi.syncMeds(uid, st.meds, st.medLog);
  const takenFor = (m, day, t) => (st.medLog[day] || {})[m.id + '@' + t];
  const doses = () => dosesToday(st.meds, takenFor);
  const logAlert = (kind, text, familyIds) => { if (uid) helperApi.logAlert(uid, { kind, text, familyIds }); };

  let msgTimer;
  const flash = (m) => { st.msg = m; draw(); clearTimeout(msgTimer); msgTimer = setTimeout(() => { st.msg = ''; const t = root.querySelector('.toast'); if (t) t.remove(); }, 5000); };
  const go = (patch) => { Object.assign(st, patch); draw(); window.scrollTo(0, 0); };
  const say = (t) => { try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(t)); } catch {} };
  const smsLink = (phone, body) => 'sms:' + phone.replace(/[^\d+]/g, '') + (/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?') + 'body=' + encodeURIComponent(body);

  function upcoming() {
    const now = Date.now() - 60 * 60 * 1000;
    return st.events.concat(st.gOn ? st.gEvents : []).filter((e) => new Date(e.when).getTime() >= now).sort((a, b) => (a.when < b.when ? -1 : 1));
  }
  function fmt(when, allDay) {
    const d = new Date(when);
    return {
      mon: d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase(),
      day: d.getDate(),
      long: d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) + (allDay ? ', all day' : ' at ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }))
    };
  }
  // Reminders fire while Oldify is open: one hour before each appointment.
  const timers = [];
  function scheduleReminders() {
    timers.splice(0).forEach(clearTimeout);
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    upcoming().filter((e) => !e.allDay).forEach((e) => {
      const ms = new Date(e.when).getTime() - 60 * 60 * 1000 - Date.now();
      if (ms > 0 && ms < 2 ** 31 - 1) timers.push(setTimeout(() => (window.oldifyNotify || ((t, b) => new Notification(t, { body: b })))('Coming up in 1 hour', e.title + (e.place ? ' at ' + e.place : '')), ms));
    });
  }

  // Medicine reminders fire while Oldify is open, at each dose time.
  const medTimers = [];
  function scheduleMedReminders() {
    medTimers.splice(0).forEach(clearTimeout);
    doses().filter((d) => d.status === 'later' || (d.status === 'due' && d.at > Date.now())).forEach((d) => {
      const ms = d.at - Date.now();
      if (ms > 0 && ms < 2 ** 31 - 1) medTimers.push(setTimeout(() => {
        const what = d.med.name + (d.med.dose ? ', ' + d.med.dose : '');
        if ('Notification' in window && Notification.permission === 'granted') (window.oldifyNotify || ((t, b) => new Notification(t, { body: b })))('Time for your medicine', what);
        flash('Time for your medicine: ' + what);
      }, ms));
    });
  }
  const medWhat = (m) => esc(m.name) + (m.dose ? ' <small>(' + esc(m.dose) + ')</small>' : '');
  function medCard() {
    const ds = doses();
    if (!ds.length) return '';
    const due = ds.filter((d) => d.status === 'due');
    const left = ds.filter((d) => d.status === 'later');
    const missed = ds.filter((d) => d.status === 'missed');
    if (due.length) return `<section class="medcard due" aria-label="Medicine"><h2>Time for your medicine</h2>${due.map((d) => `<div class="dose"><div><strong>${medWhat(d.med)}</strong><br><small>${timeLabel(d.time)}</small></div><button class="primary" data-took="${esc(d.med.id)}@${d.time}">Took it</button></div>`).join('')}</section>`;
    if (missed.length) return `<button class="medcard missed" data-tab="meds"><strong>You may have missed ${esc(missed[missed.length - 1].med.name)}</strong><br><small>Was due at ${timeLabel(missed[missed.length - 1].time)}. Tap to mark it taken.</small></button>`;
    if (left.length) return `<button class="medcard" data-tab="meds"><small>NEXT MEDICINE</small><br><strong>${esc(left[0].med.name)}</strong> at ${timeLabel(left[0].time)}</button>`;
    return `<button class="medcard done" data-tab="meds"><strong>All of today’s medicine is taken.</strong></button>`;
  }
  function medsView() {
    const ds = doses();
    const f = st.medForm;
    const cal = (m) => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const today = dayKey(new Date()).replace(/-/g, '');
      if (isIOS || /Macintosh/.test(navigator.userAgent)) {
        const x = (t) => String(t).replace(/[\\,;]/g, (c) => '\\' + c);
        const evs = m.times.flatMap((t) => { const hm = t.replace(':', '') + '00'; return ['BEGIN:VEVENT', 'UID:' + m.id + '-' + t.replace(':', '') + '@oldify', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), 'DTSTART:' + today + 'T' + hm, 'DURATION:PT15M', 'RRULE:FREQ=DAILY', 'SUMMARY:' + x('Take ' + m.name + (m.dose ? ', ' + m.dose : '')), 'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:' + x('Take ' + m.name), 'END:VALARM', 'END:VEVENT']; });
        const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Oldify//EN', ...evs, 'END:VCALENDAR'].join('\r\n');
        return `<a class="button secondary" download="${esc(m.name.replace(/[^\w ]+/g, '').trim() || 'medicine')}.ics" href="data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}">Remind me even when Oldify is closed</a>`;
      }
      return m.times.map((t) => { const hm = t.replace(':', '') + '00'; const end = String(Number(t.slice(0, 2))).padStart(2, '0') + String(Math.min(59, Number(t.slice(3)) + 15)).padStart(2, '0') + '00';
        return `<a class="button secondary" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Take ' + m.name + (m.dose ? ', ' + m.dose : ''))}&dates=${today}T${hm}/${today}T${end}&ctz=${encodeURIComponent(tz)}&recur=${encodeURIComponent('RRULE:FREQ=DAILY')}&details=${encodeURIComponent('Added from Oldify')}">Daily ${timeLabel(t)} reminder in Google Calendar</a>`; }).join('');
    };
    return `
      <h1>My medicine</h1>
      <p>Oldify reminds you at each time while Oldify is open. Tap <strong>Took it</strong> when you take a dose${st.family.some((x) => x.helperUid) ? ', and your family helpers can see it' : ''}.</p>
      ${ds.length ? `<h2>Today</h2>${ds.map((d) => `<div class="dose ${d.status}"><div><strong>${medWhat(d.med)}</strong><br><small>${timeLabel(d.time)} · ${d.status === 'taken' ? 'Taken at ' + new Date(d.taken).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : d.status === 'due' ? 'Take it now' : d.status === 'missed' ? 'Not taken yet' : 'Later today'}</small></div>${d.status === 'taken' ? `<button class="link" data-untook="${esc(d.med.id)}@${d.time}">Undo</button>` : `<button class="${d.status === 'later' ? 'secondary' : 'primary'}" data-took="${esc(d.med.id)}@${d.time}">Took it</button>`}</div>`).join('')}` : ''}
      ${st.meds.length ? `<h2>My medicines</h2>${st.meds.map((m) => `<div class="event"><div style="flex:1"><strong>${medWhat(m)}</strong><br><small>Every day at ${m.times.map(timeLabel).join(', ')}</small>
        <div class="row small-row">${cal(m)}</div><button class="link" data-delmed="${esc(m.id)}">Remove ${esc(m.name)}</button></div></div>`).join('')}` : '<p>No medicine added yet.</p>'}
      ${f ? `<section class="form">
          <h2>Add a medicine</h2>
          <label>Medicine name<input id="mName" placeholder="For example: Metformin" value="${esc(f.name)}"></label>
          <label>How much? (optional)<input id="mDose" placeholder="For example: 1 pill" value="${esc(f.dose)}"></label>
          ${f.times.map((t, i) => `<label>${f.times.length > 1 ? 'Time ' + (i + 1) : 'What time?'}<input type="time" data-mtime="${i}" value="${t}"></label>`).join('')}
          ${f.times.length < 4 ? '<button class="link" id="mMore">+ I take it more than once a day</button>' : ''}
          <div class="row"><button class="secondary" id="mCancel">Cancel</button><button class="primary" id="mSave">Save it</button></div>
        </section>` : '<button class="primary" id="mAdd">+ Add a medicine</button>'}`;
  }

  function header() {
    return `<header class="bar"><div class="logo">Oldify</div>${st.share ? '<button class="pill sharing" data-tab="family">Sharing screen</button>' : '<div class="pill">Signed in</div>'}</header>`;
  }
  function nav() {
    const tabs = [['home', 'Home'], ['check', 'Check'], ['help', 'Help'], ['cal', 'Calendar'], ['family', 'Family']];
    return `<nav class="tabs" aria-label="Main">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}" ${st.tab === k ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
  }

  function detectBrowser() {
    const ua = navigator.userAgent;
    if (isIOS) return /CriOS/.test(ua) ? 'chrome' : /GSA/.test(ua) ? 'google' : /FxiOS|EdgiOS/.test(ua) ? 'other' : 'safari';
    if (/Android/.test(ua)) return /SamsungBrowser/.test(ua) ? 'samsung' : /Chrome/.test(ua) ? 'chrome' : 'other';
    return /Edg\//.test(ua) ? 'edge' : /Chrome/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'other';
  }
  const isAndroid = /Android/.test(navigator.userAgent);
  const BROWSERS = isIOS ? [['safari', 'Safari'], ['chrome', 'Chrome'], ['google', 'Google app'], ['other', 'Another one']]
    : isAndroid ? [['chrome', 'Chrome'], ['samsung', 'Samsung Internet'], ['other', 'Another one']]
    : [['chrome', 'Chrome'], ['edge', 'Edge'], ['safari', 'Safari'], ['other', 'Another one']];
  function installSteps(b) {
    const share = 'the <strong>Share</strong> button (a square with an arrow pointing up)';
    if (isIOS) {
      if (b === 'safari') return [`Tap ${share}. It’s at the bottom of the screen, or next to the web address.`, 'Scroll down and tap <strong>Add to Home Screen</strong>.', 'Tap <strong>Add</strong>. Then open Oldify from its blue shield icon.'];
      if (b === 'chrome') return [`Tap ${share} next to the web address at the top.`, 'Scroll down and tap <strong>Add to Home Screen</strong>.', 'Tap <strong>Add</strong>. Then open Oldify from its blue shield icon.', 'Don’t see Add to Home Screen? Use the Safari steps instead.'];
      if (b === 'google') return ['The Google app can’t add apps to your Home Screen, so open Oldify in Safari first.', 'Tap the <strong>Share</strong> or <strong>•••</strong> button and choose <strong>Open in Safari</strong>.', 'Then tap Safari above for the next steps.'];
      return [`Look for ${share} and tap it.`, 'Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.', 'Can’t find it? Open this page in Safari and use the Safari steps.'];
    }
    if (isAndroid) {
      if (b === 'samsung') return ['Tap the <strong>≡</strong> menu at the bottom.', 'Tap <strong>Add page to</strong>, then <strong>Home screen</strong>.', 'Tap <strong>Add</strong>. Then open Oldify from its new icon.'];
      if (b === 'chrome') return ['Tap the <strong>⋮</strong> menu at the top right.', 'Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.', 'Tap <strong>Install</strong> or <strong>Add</strong>. Then open Oldify from its new icon.'];
      return ['Open your browser’s menu.', 'Look for <strong>Add to Home screen</strong> or <strong>Install</strong>.', 'Can’t find it? Open this page in Chrome and use the Chrome steps.'];
    }
    if (b === 'chrome' || b === 'edge') return ['Look at the right end of the web address bar for a small <strong>Install</strong> icon (a screen with a down arrow) and click it.', 'No icon? Open the <strong>⋮</strong> or <strong>…</strong> menu and choose <strong>Install Oldify</strong> (sometimes under Cast, save and share or Apps).', 'Click <strong>Install</strong>. Oldify opens in its own window.'];
    if (b === 'safari') return ['Click <strong>File</strong> in the menu bar at the top.', 'Click <strong>Add to Dock</strong>.', 'Click <strong>Add</strong>. Oldify appears in your Dock.'];
    return ['Open your browser’s menu.', 'Look for <strong>Install</strong> or <strong>Add to Home Screen</strong>.', 'Can’t find it? Open this page in Chrome and use the Chrome steps.'];
  }

  function installCard() {
    if (!st.showInstall) return '';
    const b = st.browser || detectBrowser();
    const showPrompt = installPrompt && (b === detectBrowser());
    return `<section class="install" aria-label="Add Oldify to your Home Screen">
      <h2>${isIOS || isAndroid ? 'Put Oldify on your Home Screen' : 'Install Oldify on this computer'}</h2>
      <p>Then it opens like a real app with its own icon, and it can send you warnings and reminders.</p>
      <div style="font-weight:700">Which browser are you using?</div>
      <div class="chips">${BROWSERS.map(([k, l]) => `<button data-browser="${k}" aria-pressed="${b === k}" class="${b === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${showPrompt ? '<button class="primary" id="installNow">Add Oldify now</button><p class="small">Or do it yourself:</p>' : ''}
      <ol>${installSteps(b).map((x) => `<li>${x}</li>`).join('')}</ol>
      <button class="link" id="installLater">Not now</button>
    </section>`;
  }

  function homeView() {
    const next = upcoming()[0];
    return medCard() + installCard() + `
      <section class="hero"><h1>Hello, ${esc(name || 'friend')}</h1><p>Oldify is here to help you stay safe and get things done.</p></section>
      ${next ? `<button class="nextup" data-tab="cal"><span class="date"><b>${fmt(next.when, next.allDay).mon}</b><strong>${fmt(next.when, next.allDay).day}</strong></span><span><small>NEXT UP</small><br><strong>${esc(next.title)}</strong><br>${esc(fmt(next.when, next.allDay).long)}</span></button>` : ''}
      <div class="tiles">
        <button data-tab="check"><span class="ico">?</span>Is this real?</button>
        <button data-tab="help"><span class="ico">i</span>Help me do something</button>
        <button data-tab="pay"><span class="ico">$</span>About to pay someone?</button>
        <button data-tab="meds"><span class="ico">+</span>My medicine</button>
        <button data-tab="cal"><span class="ico">#</span>My calendar</button>
        <button data-tab="family"><span class="ico">+</span>My family</button>
        <button id="toggleBig" aria-pressed="${st.big}" class="${st.big ? 'dark' : ''}"><span class="ico">A</span>${st.big ? 'Easy mode is on' : 'Turn on easy mode'}</button>
        <button id="signout"><span class="ico">&gt;</span>Sign out</button>
      </div>`;
  }

  function checkView() {
    const v = st.verdict;
    const helper = st.family.find((f) => gets(f, 'scam')) || st.family[0];
    return `
      <h1>Is this real?</h1>
      <label for="msg">Paste or type the message, email or website you’re not sure about.</label>
      <textarea id="msg" rows="6">${esc(st.text)}</textarea>
      <button class="primary" id="runCheck">Check it for me</button>
      ${v ? `<section class="verdict ${v.kind}" role="status"><h2>${v.title}</h2><p>${v.sub}</p>${v.reasons.map((r) => `<div class="reason">${esc(r)}</div>`).join('')}</section>` : ''}
      ${v && v.kind !== 'ok' && helper ? `<a class="button secondary" data-alert="scam" data-alert-ids="${esc(helper.id)}" data-alert-text="${esc(st.text.slice(0, 300))}" href="${smsLink(helper.phone, 'Hi ' + helper.name + ', I got this message. Is it a scam?\n\n' + st.text.slice(0, 300))}">Ask ${esc(helper.name)} about it</a>` : ''}
      ${v && v.kind !== 'ok' && /pay|gift ?card|bitcoin|crypto|wire|zelle|venmo|cash app|\$\d/.test(st.text.toLowerCase()) ? '<button class="secondary" data-tab="pay">They want money? Check before you pay</button>' : ''}
      <p class="small">Oldify checks for common scam signs. It can’t be sure, so when in doubt, don’t act.</p>`;
  }

  function payView() {
    const p = st.pay, v = st.payResult;
    const moneyFam = st.family.filter((f) => gets(f, 'money'));
    const opt = (list, cur) => '<option value="">Choose one</option>' + list.map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${l}</option>`).join('');
    const howLabel = (PAY_HOW.find(([k]) => k === p.how) || [, ''])[1];
    const alertText = v ? `Oldify money alert: I'm about to pay ${p.to || 'someone'} ${p.amount ? money(p.amount) : ''} by ${howLabel.toLowerCase()}.` + (v.kind === 'ok' ? ' Just letting you know.' : ' Oldify says it might be a scam. Can you call me before I do anything?') : '';
    return `
      <h1>About to pay someone?</h1>
      <p>Answer a few questions before you send money. Oldify checks for scam signs and can tell your family.</p>
      <label>Who are you paying?<input id="pTo" placeholder="Name or company" value="${esc(p.to)}"></label>
      <label>How much?<input id="pAmt" type="number" inputmode="decimal" min="0" placeholder="0" value="${esc(p.amount)}"></label>
      <label>How are you paying?<select id="pHow">${opt(PAY_HOW, p.how)}</select></label>
      <label>How did this start?<select id="pWho">${opt(PAY_WHO, p.who)}</select></label>
      <fieldset class="choice"><legend>Did they…</legend>
        <label class="check"><input type="checkbox" id="pRush" ${p.rush ? 'checked' : ''}><span>Say it’s urgent or I must pay today</span></label>
        <label class="check"><input type="checkbox" id="pSecret" ${p.secret ? 'checked' : ''}><span>Tell me to keep it secret or not tell my bank</span></label>
      </fieldset>
      <button class="primary" id="payCheck">Check before I pay</button>
      ${v ? `<section class="verdict ${v.kind}" role="status"><h2>${v.title}</h2><p>${v.sub}</p>${v.reasons.map((r) => `<div class="reason">${esc(r)}</div>`).join('')}</section>
        ${moneyFam.length && (v.kind !== 'ok' || v.big) ? `<a class="button primary-link" data-alert="pay" data-alert-ids="${esc(moneyFam.map((f) => f.id).join(','))}" data-alert-text="${esc(alertText)}" href="${smsLink(moneyFam.map((f) => f.phone).join(','), alertText)}">Tell ${esc(moneyFam.map((f) => f.name).join(' and '))}</a>` : ''}
        ${!moneyFam.length && (v.kind !== 'ok' || v.big) ? `<p class="small">Nobody gets money alerts yet. Add a family helper and choose “Big payments” so you can tell them here.</p>` : ''}
        ${v.kind !== 'ok' ? '<p class="small">If you already paid, call your bank right away using the number on the back of your card.</p>' : ''}` : ''}`;
  }

  function helpView() {
    if (st.guide !== null) {
      const g = GUIDES[st.guide];
      const last = st.step === g.steps.length - 1;
      const helpP = st.family.find((f) => gets(f, 'help'));
      return `
        <div class="step">${esc(g.title)} · Step ${st.step + 1} of ${g.steps.length}</div>
        <div class="progress"><div style="width:${Math.round(((st.step + 1) / g.steps.length) * 100)}%"></div></div>
        <p class="bigstep">${esc(g.steps[st.step])}</p>
        <button class="secondary" id="speak">Read it out loud</button>
        <div class="row"><button class="secondary" id="prev">Back</button><button class="primary" id="next">${last ? 'I did it!' : 'Next step'}</button></div>
        ${helpP ? `<a class="button link-btn" data-alert="help" data-alert-ids="${esc(helpP.id)}" data-alert-text="${esc(g.title)}" href="${smsLink(helpP.phone, 'Hi ' + helpP.name + ', can you help me? I’m stuck on: ' + g.title)}">Still stuck? Text ${esc(helpP.name)}</a>` : ''}`;
    }
    const norm = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '');
    const q = norm(st.query).trim();
    const list = GUIDES.map((g, i) => ({ ...g, i })).filter((g) => (st.topic === 'all' || g.topic === st.topic) && (!q || norm(g.title + ' ' + g.steps.join(' ')).includes(q)));
    return `
      <h1>What do you need help with?</h1>
      <label for="hq">Type what you want to do, or pick a topic.</label>
      <input id="hq" type="search" value="${esc(st.query)}" placeholder="For example: photo, Wi-Fi, pills">
      <div class="chips">${Object.entries(TOPICS).map(([k, l]) => `<button data-topic="${k}" aria-pressed="${st.topic === k}" class="${st.topic === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${list.length ? list.map((g) => `<button class="guide" data-guide="${g.i}"><strong>${esc(g.title)}</strong><small>${TOPICS[g.topic]} · ${g.steps.length} steps</small></button>`).join('') : '<p>No guide for that yet. Try another word, or text a family helper.</p>'}`;
  }

  // Add-to-calendar links (one hour long).
  const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  function googleCalLink(e) {
    const a = new Date(e.when), b = new Date(a.getTime() + 60 * 60 * 1000);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title) + '&dates=' + stamp(a) + '/' + stamp(b) + (e.place ? '&location=' + encodeURIComponent(e.place) : '') + '&details=' + encodeURIComponent('Added from Oldify');
  }
  function icsLink(e) {
    const a = new Date(e.when), b = new Date(a.getTime() + 60 * 60 * 1000);
    const x = (t) => String(t).replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, ' ');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Oldify//EN', 'BEGIN:VEVENT', 'UID:' + e.id + '@oldify', 'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(a), 'DTEND:' + stamp(b), 'SUMMARY:' + x(e.title), e.place ? 'LOCATION:' + x(e.place) : '', 'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:' + x(e.title), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
    return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
  }
  const calButtons = (e) => `<div class="row small-row"><a class="button secondary" target="_blank" rel="noopener" href="${googleCalLink(e)}">Add to Google Calendar</a><a class="button secondary" download="${esc(e.title.replace(/[^\w ]+/g, '').trim() || 'appointment')}.ics" href="${icsLink(e)}">Add to iPhone Calendar</a></div>`;

  function googleBox() {
    if (!gcal.gcalReady()) return '';
    if (!st.gOn) return `<section class="form"><h2>Google Calendar</h2><p>See your Google Calendar here, and send Oldify appointments there automatically.</p><p class="small">Your calendar stays between your device and Google. <a href="./privacy/" target="_blank">Privacy policy</a></p><button class="primary" id="gConnect" ${st.gBusy ? 'disabled' : ''}>${st.gBusy ? 'Connecting…' : 'Connect Google Calendar'}</button></section>`;
    const when = st.gSync ? new Date(st.gSync).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
    const waiting = st.gDeletes.length + st.events.filter((e) => !e.gid && new Date(e.when).getTime() >= Date.now()).length;
    return `<section class="gbox"><div><strong>Google Calendar connected</strong><br><small>Syncs on its own. ${st.gBusy ? 'Syncing…' : when ? 'Last synced at ' + when : 'Not synced yet'}${waiting && !st.gBusy ? ` · ${waiting} change${waiting > 1 ? 's' : ''} waiting` : ''}</small></div>
      <div class="row small-row"><button class="secondary" id="gSync" ${st.gBusy ? 'disabled' : ''}>Sync now</button><button class="link" id="gOff">Disconnect</button></div></section>`;
  }
  function saveCal() {
    store('oldify-events', st.events); store('oldify-gcal', st.gEvents); store('oldify-gcal-del', st.gDeletes); store('oldify-gcal-time', st.gSync);
  }
  // fromTap: a button was pressed, so Google may show its sign-in window.
  const softDraw = () => { if (!st.addingEv && !st.famForm) draw(); };
  async function runSync(fromTap, firstTime, quietTap) {
    if (st.gBusy) return;
    st.gBusy = true; if (st.tab === 'cal') softDraw();
    try {
      if (!gcal.hasToken()) {
        if (!fromTap) throw Object.assign(new Error(''), { quiet: true });
        await gcal.loadGoogle(); await gcal.signIn(firstTime);
      }
      if (firstTime) { st.gOn = true; store('oldify-gcal-on', true); }
      st.gEvents = await gcal.sync(st.events, st.gDeletes);
      st.gSync = Date.now(); saveCal(); scheduleReminders();
      st.gBusy = false; if (fromTap && !quietTap) flash(firstTime ? 'Google Calendar is connected.' : 'Your calendar is up to date.'); else if (st.tab === 'cal' || st.tab === 'home') softDraw();
    } catch (err) {
      st.gBusy = false; saveCal();
      if (err.quiet) { if (st.tab === 'cal') softDraw(); return; }
      if (quietTap && st.tab === 'cal') { draw(); return; }
      flash(err.message || 'Couldn’t sync with Google Calendar.');
    }
  }

  function calView() {
    const evs = upcoming();
    const notifOk = 'Notification' in window && Notification.permission === 'granted';
    const tellFam = st.family.filter((f) => gets(f, 'appt'));
    return `
      <h1>My calendar</h1>
      <p>${notifOk ? 'Oldify reminds you 1 hour before each appointment while Oldify is open.' : 'Turn on notifications to get reminders.'}</p>
      ${googleBox()}
      ${evs.length ? evs.map((e) => { const f = fmt(e.when, e.allDay); return `<div class="event"><span class="date"><b>${f.mon}</b><strong>${f.day}</strong></span><div>${e.google ? '<span class="gtag">Google Calendar</span><br>' : ''}<strong>${esc(e.title)}</strong><br>${esc(f.long)}${e.place ? '<br>' + esc(e.place) : ''}<div class="row small-row">${e.place && !/video/i.test(e.place) ? `<a class="button secondary" target="_blank" rel="noopener" href="https://maps.google.com/?q=${encodeURIComponent(e.place)}">Directions</a>` : ''}<button class="secondary" data-del="${esc(e.id)}">Remove</button></div>${st.gOn ? '' : calButtons(e)}${tellFam.length ? `<a class="button primary-link" data-alert="appt" data-alert-ids="${esc(tellFam.map((f) => f.id).join(','))}" data-alert-text="${esc(e.title + ' on ' + f.long + (e.place ? ' at ' + e.place : ''))}" href="${smsLink(tellFam.map((f) => f.phone).join(','), 'Reminder: I have ' + e.title + ' on ' + f.long + (e.place ? ' at ' + e.place : '') + '.')}">Tell my family</a>` : ''}</div></div>`; }).join('') : '<p>No appointments yet.</p>'}
      ${evs.length && st.family.length && !tellFam.length ? '<p class="small">To use Tell my family, go to Family and let someone get appointment reminders.</p>' : ''}
      ${st.addingEv ? `
        <section class="form">
          <h2>Add an appointment</h2>
          <label>What is it?<input id="evTitle" placeholder="For example: Dr. Patel, eye checkup"></label>
          <label>Day<input id="evDate" type="date"></label>
          <label>Time<input id="evTime" type="time" value="09:00"></label>
          <label>Where? (optional)<input id="evPlace" placeholder="Clinic name or address, or Video visit"></label>
          <div class="row"><button class="secondary" id="evCancel">Cancel</button><button class="primary" id="evSave">Save it</button></div>
        </section>` : `<button class="primary" id="evAdd">+ Add an appointment</button>`}`;
  }

  const ALERTS = [['scam', 'Scam warnings'], ['money', 'Big payments'], ['appt', 'Appointment reminders'], ['help', 'When I ask for help']];
  const blankForm = () => ({ name: '', phone: '', rel: '', mode: 'all', alerts: { scam: true, money: true, appt: false, help: true }, screen: false, loc: false });
  const permsOf = (f) => f.perms || { mode: 'all', alerts: {}, screen: true, loc: true };
  const gets = (f, k) => { const p = permsOf(f); return p.mode === 'all' || !!p.alerts[k]; };
  function summary(f) {
    const p = permsOf(f);
    const a = p.mode === 'all' ? 'All alerts' : (ALERTS.filter(([k]) => p.alerts[k]).map(([, l]) => l).join(', ') || 'No alerts');
    const see = [p.screen && 'your screen', p.loc && 'your location'].filter(Boolean);
    return `Gets: ${a}<br>Can see: ${see.length ? see.join(' and ') : 'nothing'}`;
  }
  function famForm() {
    const f = st.famForm;
    const chk = (id, on, label) => `<label class="check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
    return `<section class="form">
      <h2>${st.editFam === null ? 'Add a family helper' : 'Change what ' + esc(f.name) + ' gets'}</h2>
      <label>Their name<input id="fName" value="${esc(f.name)}"></label>
      <label>Their phone number<input id="fPhone" type="tel" placeholder="(555) 123-4567" value="${esc(f.phone)}"></label>
      <label>How are they related?<input id="fRel" placeholder="Daughter, son, neighbor" value="${esc(f.rel)}"></label>
      <fieldset class="choice"><legend>Which alerts should they get?</legend>
        <label class="check"><input type="radio" name="fMode" value="all" ${f.mode === 'all' ? 'checked' : ''}><span><strong>All alerts</strong></span></label>
        <label class="check"><input type="radio" name="fMode" value="some" ${f.mode === 'some' ? 'checked' : ''}><span><strong>Only some</strong></span></label>
        ${f.mode === 'some' ? `<div class="sub">${ALERTS.map(([k, l]) => chk('fa-' + k, f.alerts[k], l)).join('')}</div>` : ''}
      </fieldset>
      <fieldset class="choice"><legend>What can they see?</legend>
        ${chk('fScreen', f.screen, 'My screen, so they can help me <small>(works on computers)</small>')}
        ${chk('fLoc', f.loc, 'My location')}
      </fieldset>
      <div class="row"><button class="secondary" id="fCancel">Cancel</button><button class="primary" id="fSave">Save</button></div>
    </section>`;
  }
  function shareBox() {
    const who = st.family.filter((f) => permsOf(f).screen);
    const names = who.map((f) => f.name).join(' and ');
    if (!canShareScreen()) return `<section class="form"><h2>Show my screen</h2><p>Phones can’t share the screen from Oldify. Instead, video call ${names ? esc(names) : 'your helper'} on FaceTime (iPhone) or Google Meet (Android) and tap <strong>Share screen</strong> during the call.</p><p class="small">On a computer, Oldify can share your screen by itself.</p></section>`;
    if (!who.length) return `<section class="form"><h2>Share my screen</h2><p>Nobody can see your screen yet. Tap “Change what they get” and check “My screen” for someone you trust.</p></section>`;
    const sh = st.share;
    if (!sh) return `<section class="form"><h2>Share my screen</h2><p>Let ${esc(names)} see your screen so they can help you. They can only watch. They can’t click or type.</p><button class="primary" id="shareStart">Share my screen</button></section>`;
    const msg = 'Hi! Can you help me? Open this link to see my screen: ' + sh.url;
    const status = sh.status === 'connected' ? `${esc(names)} can see your screen now.` : sh.status === 'starting' ? 'Getting ready…' : `Send the link below, then wait for ${esc(names)} to open it.`;
    return `<section class="live" role="status"><h2>${sh.status === 'connected' ? 'Your screen is being shared' : 'Ready to share'}</h2><p>${status}</p>
      ${sh.url ? `<div class="linkbox">${esc(sh.url)}</div>
      <div class="row"><button class="secondary" id="shareCopy">Copy link</button><a class="button secondary" href="mailto:?subject=${encodeURIComponent('Can you help me?')}&body=${encodeURIComponent(msg)}">Email it</a></div>
      <a class="button secondary" href="${smsLink(who.map((f) => f.phone).join(','), msg)}">Text it to ${esc(names)}</a>` : ''}
      <button class="danger" id="shareStop">Stop sharing</button></section>`;
  }
  function inviteBox(f) {
    if (uid === undefined || uid === null) return '<p class="small">Sign-in isn’t finished yet, so accounts can’t be set up.</p>';
    if (f.helperUid) return `<div class="helperstatus"><span class="gtag">Has their own Oldify account</span><button class="link" data-unlink="${esc(f.id)}">Remove their account</button></div>`;
    if (st.invite && st.invite.familyId === f.id) {
      const msg = 'Hi ' + f.name + ', sign in to Oldify here to help me: ' + st.invite.url;
      return `<section class="form"><p>Send this link to ${esc(f.name)}. It lets them sign in and see your appointments and alerts.</p><div class="linkbox">${esc(st.invite.url)}</div>
        <div class="row small-row"><a class="button secondary" href="${smsLink(f.phone, msg)}">Text it</a><button class="secondary" id="inviteCopy">Copy link</button></div>
        <button class="link" id="inviteDone">Done</button></section>`;
    }
    return `<button class="link" data-invite="${esc(f.id)}" ${st.inviteBusy ? 'disabled' : ''}>${st.inviteBusy ? 'Making the link…' : 'Give ' + esc(f.name) + ' their own Oldify account'}</button>`;
  }
  function familyView() {
    return `
      <h1>My family helpers</h1>
      <p>Add the people you trust and choose what each one gets.</p>
      ${st.family.map((f, i) => `<div class="person"><span class="avatar">${esc(f.name.charAt(0).toUpperCase())}</span><div><strong>${esc(f.name)}</strong><br><small>${esc(f.rel)} · ${esc(f.phone)}</small><br><small>${summary(f)}</small></div></div>
        <div class="row"><a class="button secondary" href="tel:${esc(f.phone.replace(/[^\d+]/g, ''))}">Call</a><a class="button secondary" href="${smsLink(f.phone, 'Hi ' + f.name + ', can you help me with something?')}">Text for help</a></div>
        ${st.editFam === i ? '' : `<button class="link" data-editfam="${i}">Change what ${esc(f.name)} gets</button>`}
        ${inviteBox(f)}`).join('')}
      ${st.famForm ? famForm() : `<button class="primary" id="fAdd">+ Add a family helper</button>`}
      ${st.family.length ? shareBox() : ''}
      ${st.family.length ? `<section class="form"><h2>My location</h2><p>Send a map link showing where you are right now to everyone who can see your location.</p><button class="primary" id="sendLoc">Send where I am</button></section>` : ''}`;
  }

  function draw() {
    document.body.classList.toggle('big', st.big);
    const views = { meds: medsView, home: homeView, pay: payView, check: checkView, help: helpView, cal: calView, family: familyView };
    root.innerHTML = header() + `<div class="content">${views[st.tab]()}</div>` + (st.msg ? `<div class="toast" role="status">${esc(st.msg)}</div>` : '') + nav();
    bind();
  }

  function bind() {
    const $ = (id) => document.getElementById(id);
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { go({ tab: b.dataset.tab, guide: null, step: 0, addingEv: false }); if (b.dataset.tab === 'cal' && st.gOn && (!gcal.hasToken() || Date.now() - st.gSync > 60000)) runSync(true, false, true); }));
    root.querySelectorAll('[data-browser]').forEach((x) => x.addEventListener('click', () => { st.browser = x.dataset.browser; draw(); }));
    on('installLater', () => { store('oldify-install-later', Date.now() + 3 * 24 * 60 * 60 * 1000); st.showInstall = false; draw(); });
    on('installNow', async () => { if (!installPrompt) return; installPrompt.prompt(); const r = await installPrompt.userChoice; installPrompt = null; if (r.outcome === 'accepted') { st.showInstall = false; flash('Oldify was added to your Home Screen.'); } else draw(); });
    on('toggleBig', () => { st.big = !st.big; store('oldify-big', st.big); draw(); });
    on('signout', onSignOut);
    const readPay = () => { if (!$('pTo')) return; Object.assign(st.pay, { to: $('pTo').value.trim(), amount: $('pAmt').value, how: $('pHow').value, who: $('pWho').value, rush: $('pRush').checked, secret: $('pSecret').checked }); };
    root.querySelectorAll('#pTo,#pAmt,#pHow,#pWho,#pRush,#pSecret').forEach((el) => el.addEventListener('change', readPay));
    on('payCheck', () => {
      readPay();
      if (!st.pay.how || !st.pay.who) return flash('Please choose how you’re paying and how this started.');
      st.payResult = checkPay({ ...st.pay, amount: Number(st.pay.amount) || 0 }); draw();
      document.querySelector('.verdict')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    on('runCheck', () => { st.text = $('msg').value; st.verdict = checkText(st.text); draw(); });
    const hq = $('hq');
    if (hq) hq.addEventListener('input', () => { st.query = hq.value; const pos = hq.selectionStart; draw(); const n = $('hq'); n.focus(); n.setSelectionRange(pos, pos); });
    root.querySelectorAll('[data-topic]').forEach((b) => b.addEventListener('click', () => { st.topic = b.dataset.topic; draw(); }));
    root.querySelectorAll('[data-guide]').forEach((b) => b.addEventListener('click', () => go({ guide: +b.dataset.guide, step: 0 })));
    on('speak', () => say(GUIDES[st.guide].steps[st.step]));
    on('prev', () => go(st.step === 0 ? { guide: null } : { step: st.step - 1 }));
    on('next', () => { const g = GUIDES[st.guide]; if (st.step < g.steps.length - 1) go({ step: st.step + 1 }); else { go({ guide: null, step: 0 }); flash('Well done! You can come back any time.'); } });
    on('evAdd', () => go({ addingEv: true }));
    const readMed = () => { const f = st.medForm; if (!f || !$('mName')) return; f.name = $('mName').value; f.dose = $('mDose').value; root.querySelectorAll('[data-mtime]').forEach((x) => { f.times[+x.dataset.mtime] = x.value; }); };
    on('mAdd', () => { st.medForm = { name: '', dose: '', times: ['08:00'] }; draw(); $('mName')?.focus(); });
    on('mMore', () => { readMed(); st.medForm.times.push('20:00'); draw(); });
    on('mCancel', () => { st.medForm = null; draw(); });
    on('mSave', () => {
      readMed(); const f = st.medForm;
      const name = f.name.trim(), times = [...new Set(f.times.filter(Boolean))].sort();
      if (!name || !times.length) return flash('Please type the medicine name and a time.');
      st.meds.push({ id: 'm' + Date.now().toString(36), name, dose: f.dose.trim(), times });
      st.medForm = null; saveMeds(); scheduleMedReminders(); draw(); flash('Saved. Oldify will remind you at ' + times.map(timeLabel).join(' and ') + '.');
    });
    root.querySelectorAll('[data-delmed]').forEach((b) => b.addEventListener('click', () => {
      const m = st.meds.find((x) => x.id === b.dataset.delmed); if (!m || !confirm('Remove ' + m.name + '?')) return;
      st.meds = st.meds.filter((x) => x !== m); saveMeds(); if (uid) helperApi.removeMed(uid, m.id); scheduleMedReminders(); draw();
    }));
    root.querySelectorAll('[data-took]').forEach((b) => b.addEventListener('click', () => {
      const day = dayKey(new Date()); (st.medLog[day] = st.medLog[day] || {})[b.dataset.took] = Date.now();
      saveMeds(); draw(); flash('Got it. Marked as taken.');
    }));
    root.querySelectorAll('[data-untook]').forEach((b) => b.addEventListener('click', () => {
      const day = dayKey(new Date()); if (st.medLog[day]) delete st.medLog[day][b.dataset.untook];
      saveMeds(); draw();
    }));
    on('gConnect', () => runSync(true, true));
    on('gSync', () => runSync(true, false));
    on('gOff', () => { gcal.disconnect(); st.gOn = false; st.gEvents = []; store('oldify-gcal-on', false); saveCal(); draw(); flash('Google Calendar is disconnected. Your Oldify appointments stay here.'); });
    on('evCancel', () => go({ addingEv: false }));
    on('evSave', () => {
      const title = $('evTitle').value.trim(), date = $('evDate').value, time = $('evTime').value;
      if (!title || !date || !time) return flash('Please type what it is, the day and the time.');
      st.events.push({ id: String(Date.now()), title, when: date + 'T' + time, place: $('evPlace').value.trim() });
      store('oldify-events', st.events); scheduleReminders(); go({ addingEv: false }); flash('Saved to your calendar.');
      syncCloud();
      if (st.gOn) runSync(true, false, true);
    });
    root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.del, ev = st.events.concat(st.gEvents).find((e) => e.id === id);
      if (ev && ev.gid && st.gOn) st.gDeletes.push(ev.gid);
      st.events = st.events.filter((e) => e.id !== id); st.gEvents = st.gEvents.filter((e) => e.id !== id);
      saveCal(); scheduleReminders(); draw(); syncCloud();
      if (st.gOn) runSync(true, false, true);
    }));
    const readForm = () => {
      const f = st.famForm; if (!f || !$('fName')) return;
      f.name = $('fName').value; f.phone = $('fPhone').value; f.rel = $('fRel').value;
      const m = root.querySelector('input[name=fMode]:checked'); if (m) f.mode = m.value;
      ALERTS.forEach(([k]) => { const c = $('fa-' + k); if (c) f.alerts[k] = c.checked; });
      f.screen = $('fScreen').checked; f.loc = $('fLoc').checked;
    };
    on('fAdd', () => { st.famForm = blankForm(); st.editFam = null; draw(); });
    root.querySelectorAll('[data-editfam]').forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.editfam, f = st.family[i], p = permsOf(f);
      st.editFam = i; st.famForm = { name: f.name, phone: f.phone, rel: f.rel, mode: p.mode, alerts: { ...blankForm().alerts, ...p.alerts }, screen: !!p.screen, loc: !!p.loc }; draw();
    }));
    root.querySelectorAll('[data-invite]').forEach((b) => b.addEventListener('click', async () => {
      const f = st.family.find((x) => x.id === b.dataset.invite); if (!f || st.inviteBusy) return;
      st.inviteBusy = true; draw();
      try { const { url } = await helperApi.createInvite(uid, name, f); st.invite = { familyId: f.id, url }; }
      catch { flash('Couldn’t make the link. Check your internet and try again.'); }
      st.inviteBusy = false; draw();
    }));
    on('inviteCopy', async () => { try { await navigator.clipboard.writeText(st.invite.url); flash('Link copied. Paste it in a text or email.'); } catch { flash('Couldn’t copy. Select the link and copy it yourself.'); } });
    on('inviteDone', () => { st.invite = null; draw(); });
    root.querySelectorAll('[data-unlink]').forEach((b) => b.addEventListener('click', async () => {
      const f = st.family.find((x) => x.id === b.dataset.unlink); if (!f) return;
      try { await helperApi.unlinkHelper(uid, f.id, f.helperUid); } catch {}
      f.helperUid = null; f.helperName = null; store('oldify-family', st.family); syncCloud(); draw();
      flash('Their account no longer sees your appointments.');
    }));
    root.querySelectorAll('input[name=fMode]').forEach((r) => r.addEventListener('change', () => { readForm(); draw(); }));
    on('fCancel', () => { st.famForm = null; st.editFam = null; draw(); });
    on('fSave', () => {
      readForm(); const f = st.famForm;
      const name = f.name.trim(), phone = f.phone.trim(), rel = f.rel.trim() || 'Family';
      if (!name || phone.replace(/\D/g, '').length < 10) return flash('Please type their name and a 10-number phone number.');
      if (f.mode === 'some' && !ALERTS.some(([k]) => f.alerts[k])) return flash('Pick at least one alert, or choose All alerts.');
      const existing = st.editFam === null ? null : st.family[st.editFam];
      const person = { id: (existing && existing.id) || ('f' + Math.random().toString(36).slice(2) + Date.now().toString(36)), name, phone, rel, perms: { mode: f.mode, alerts: { ...f.alerts }, screen: f.screen, loc: f.loc }, helperUid: existing ? existing.helperUid : null, helperName: existing ? existing.helperName : null };
      if (st.editFam === null) st.family.push(person); else st.family[st.editFam] = person;
      store('oldify-family', st.family); const was = st.editFam; st.famForm = null; st.editFam = null; draw();
      flash(was === null ? name + ' was added.' : 'Saved what ' + name + ' gets.');
      syncCloud(); watchPendingLinks();
    });
    on('shareStart', async () => {
      st.share = { status: 'starting', url: '', stop: () => {} }; draw();
      try {
        const { startShare } = await import('./share.js');
        const h = await startShare({ onState: (s) => {
          if (!st.share) return;
          if (s === 'stopped') { st.share = null; flash('Screen sharing stopped.'); return; }
          if (s === 'connected' || s === 'failed') { st.share.status = s; if (s === 'failed') flash('The connection didn’t work. Stop and try sharing again.'); draw(); }
        } });
        st.share = { status: 'waiting', url: h.url, stop: h.stop }; draw();
      } catch (e) {
        st.share = null;
        flash(e && e.name === 'NotAllowedError' ? 'Sharing was cancelled. Tap Share my screen to try again.' : 'Couldn’t start sharing. Please try again.');
      }
    });
    on('shareStop', () => { if (st.share) st.share.stop(); });
    on('shareCopy', async () => { try { await navigator.clipboard.writeText(st.share.url); flash('Link copied. Paste it in a message to your helper.'); } catch { flash('Couldn’t copy. Select the link and copy it yourself.'); } });
    on('sendLoc', () => {
      if (!st.family.some((f) => permsOf(f).loc)) return flash('Nobody can see your location yet. Tap “Change what they get” to allow it.');
      if (!navigator.geolocation) return flash('This device can’t share location.');
      flash('Finding where you are…');
      navigator.geolocation.getCurrentPosition((p) => {
        const url = `https://maps.google.com/?q=${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`;
        location.href = smsLink(st.family.filter((f) => permsOf(f).loc).map((f) => f.phone).join(','), 'This is where I am right now: ' + url);
      }, () => flash('Location is blocked. Allow it in your browser settings, then try again.'), { timeout: 15000 });
    });
  }

  // Windows and Linux computers can't send texts or make calls. Help instead of doing nothing.
  const canPhone = /Android|iPhone|iPad|iPod|Macintosh|Mac OS X/.test(navigator.userAgent);
  root.addEventListener('click', (e) => {
    const al = e.target.closest && e.target.closest('[data-alert]');
    if (al) logAlert(al.dataset.alert, al.dataset.alertText || '', (al.dataset.alertIds || '').split(',').filter(Boolean));
  });
  root.addEventListener('click', async (e) => {
    const a = e.target.closest && e.target.closest('a[href^="sms:"],a[href^="tel:"]');
    if (!a || canPhone) return;
    e.preventDefault();
    const href = decodeURIComponent(a.getAttribute('href'));
    const nums = href.replace(/^(sms|tel):/, '').split(/[?&]/)[0];
    const who = st.family.filter((f) => nums.includes(f.phone.replace(/[^\d+]/g, ''))).map((f) => f.name + ' (' + f.phone + ')').join(', ') || nums;
    if (href.startsWith('tel:')) return flash('Calls need a phone. Call ' + who + ' from your phone.');
    const body = (href.split(/[?&]body=/)[1] || '');
    try { await navigator.clipboard.writeText(body); flash('Texting needs a phone. The message is copied, so you can paste it in a text or email to ' + who + '.'); }
    catch { flash('Texting needs a phone. Send this to ' + who + ' from your phone.'); }
  });

  scheduleReminders();
  scheduleMedReminders();
  // Refresh medicine status each minute, and set up the next day's reminders after midnight.
  let medDay = dayKey(new Date());
  setInterval(() => {
    if (dayKey(new Date()) !== medDay) { medDay = dayKey(new Date()); scheduleMedReminders(); }
    if (st.meds.length && (st.tab === 'home' || st.tab === 'meds') && !st.medForm && !st.famForm && !st.addingEv && !root.querySelector('input:focus,textarea:focus')) draw();
  }, 60 * 1000);
  draw();
  if (st.gOn) { gcal.loadGoogle().catch(() => {}); runSync(false); }
  // Keep syncing on its own: every 5 minutes, and whenever Oldify is opened again.
  setInterval(() => { if (st.gOn && gcal.hasToken()) runSync(false); }, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && st.gOn && Date.now() - st.gSync > 60000) runSync(false); });
}
