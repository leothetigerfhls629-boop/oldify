// Two-way Google Calendar sync, run in the browser. Google events show in Oldify,
// and Oldify appointments are copied to the person's Google Calendar.
import { GOOGLE_CLIENT_ID } from './google-config.js';

const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const DAYS = 180;
export const gcalReady = () => !!GOOGLE_CLIENT_ID && !GOOGLE_CLIENT_ID.includes('PASTE');

let token = null, expires = 0;
try { const t = JSON.parse(sessionStorage.getItem('oldify-gtoken')); if (t && t.expires > Date.now()) ({ token, expires } = t); } catch {}
export const hasToken = () => !!token && Date.now() < expires;
export function forget() { token = null; expires = 0; sessionStorage.removeItem('oldify-gtoken'); }

let gis;
export function loadGoogle() {
  if (window.google && window.google.accounts) return Promise.resolve();
  return gis || (gis = new Promise((ok, fail) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = ok; s.onerror = () => { gis = null; fail(new Error('Couldn’t reach Google. Check your internet.')); };
    document.head.appendChild(s);
  }));
}
// Must be called from a tap, because Google opens a small sign-in window.
export function signIn(firstTime) {
  return new Promise((ok, fail) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID, scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return fail(new Error('Google sign-in was cancelled.'));
        if (window.google.accounts.oauth2.hasGrantedAllScopes && !window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return fail(new Error('Please check the box to let Oldify see and edit your calendar events.'));
        token = r.access_token; expires = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000;
        sessionStorage.setItem('oldify-gtoken', JSON.stringify({ token, expires })); ok();
      },
      error_callback: () => fail(new Error('Google sign-in was closed before it finished.'))
    });
    client.requestAccessToken({ prompt: firstTime ? 'consent' : '' });
  });
}
export function disconnect() {
  if (token && window.google && window.google.accounts) try { window.google.accounts.oauth2.revoke(token, () => {}); } catch {}
  forget();
}

async function call(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  if (r.status === 401) { forget(); throw Object.assign(new Error('Google needs you to sign in again. Tap Sync now.'), { relogin: true }); }
  if (r.status === 404 || r.status === 410) return null;
  if (!r.ok) throw new Error('Google Calendar had a problem (' + r.status + '). Try again in a minute.');
  return r.status === 204 ? null : r.json();
}
const pad = (n) => String(n).padStart(2, '0');
const toLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const body = (e) => {
  const a = new Date(e.when), b = new Date(a.getTime() + 60 * 60 * 1000);
  return JSON.stringify({ summary: e.title, location: e.place || undefined, start: { dateTime: a.toISOString() }, end: { dateTime: b.toISOString() }, extendedProperties: { private: { oldifyId: e.id } } });
};

export async function pushEvent(e) { const r = await call(API, { method: 'POST', body: body(e) }); return r && r.id; }
export async function deleteEvent(gid) { await call(API + '/' + encodeURIComponent(gid), { method: 'DELETE' }); }

// events: Oldify's own list (changed in place). deletes: Google ids waiting to be removed.
// Returns the Google-only events to show.
export async function sync(events, deletes) {
  for (const gid of deletes.splice(0)) await deleteEvent(gid);
  const now = Date.now() - 60 * 60 * 1000;
  for (const e of events) if (!e.gid && new Date(e.when).getTime() >= now) e.gid = await pushEvent(e);

  const min = new Date(now).toISOString(), max = new Date(Date.now() + DAYS * 864e5).toISOString();
  let items = [], page = '';
  do {
    const r = await call(`${API}?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${encodeURIComponent(min)}&timeMax=${encodeURIComponent(max)}${page ? '&pageToken=' + page : ''}`);
    items = items.concat((r && r.items) || []); page = r && r.nextPageToken;
  } while (page);

  const byGid = new Map(items.map((g) => [g.id, g]));
  // Oldify events that were moved, renamed or deleted in Google Calendar.
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]; if (!e.gid) continue;
    const t = new Date(e.when).getTime();
    const g = byGid.get(e.gid);
    if (!g) { if (t >= now && t <= Date.now() + DAYS * 864e5) events.splice(i, 1); continue; }
    if (g.start && g.start.dateTime) e.when = toLocal(new Date(g.start.dateTime));
    if (g.summary) e.title = g.summary;
    e.place = g.location || '';
  }
  const mine = new Set(events.map((e) => e.gid).filter(Boolean));
  return items.filter((g) => g.status !== 'cancelled' && !mine.has(g.id)).map((g) => ({
    id: 'g-' + g.id, gid: g.id, google: true,
    title: g.summary || '(No title)', place: g.location || '',
    allDay: !(g.start && g.start.dateTime),
    when: g.start && g.start.dateTime ? toLocal(new Date(g.start.dateTime)) : ((g.start && g.start.date) || '') + 'T00:00'
  }));
}
