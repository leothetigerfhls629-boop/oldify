// The screen a family helper sees after claiming an invite: a read-only view of the
// person they help, kept live with Firestore.
import { watchAsHelper } from './helper.js';
import { timeLabel, dosesToday } from './meds.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND_LABEL = { scam: 'Scam check', pay: 'Before paying', appt: 'Appointment', help: 'Asked for help' };

export function mountHelper(root, { helperName, ownerUid, ownerName, familyId, onSignOut }) {
  const st = { events: [], alerts: [], meds: [], denied: false };
  function fmt(when, allDay) {
    const d = new Date(when);
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + (allDay ? '' : ' at ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
  }
  function draw() {
    const now = Date.now() - 60 * 60 * 1000;
    const upcoming = st.events.filter((e) => new Date(e.when).getTime() >= now).sort((a, b) => (a.when < b.when ? -1 : 1));
    if (st.denied) {
      root.innerHTML = `<header class="bar"><div class="logo">Oldify</div></header><div class="content"><section class="hero"><h1>You’re no longer helping ${esc(ownerName)}</h1><p>${esc(ownerName)} turned off your access, so you can’t see their medicine, appointments or alerts anymore. If that was a mistake, ask them to send you a new link.</p></section><button class="secondary" id="hSignOut">Sign out</button></div>`;
      document.getElementById('hSignOut').addEventListener('click', onSignOut);
      return;
    }
    root.innerHTML = `
      <header class="bar"><div class="logo">Oldify</div><div class="pill helping">Helping</div></header>
      <div class="content">
        <section class="hero"><h1>Helping ${esc(ownerName)}</h1><p>You can see ${esc(ownerName)}’s medicine, appointments and the alerts they’ve sent you. You can’t change anything here.</p></section>
        ${(() => {
          const ds = dosesToday(st.meds, (m, day, t) => ((m.taken || {})[day] || {})[t]);
          if (!ds.length) return '';
          const word = { taken: 'Taken', due: 'Due now', missed: 'Missed', later: 'Later today' };
          return `<h2>Medicine today</h2>${ds.map((d) => `<div class="dose ${d.status}"><div><strong>${esc(d.med.name)}</strong>${d.med.dose ? ' <small>(' + esc(d.med.dose) + ')</small>' : ''}<br><small>${timeLabel(d.time)}</small></div><span class="dstat ${d.status}">${word[d.status]}${d.status === 'taken' ? ' at ' + new Date(d.taken).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''}</span></div>`).join('')}`;
        })()}
        <h2>Upcoming appointments</h2>
        ${upcoming.length ? upcoming.map((e) => `<div class="event"><span class="date"><b>${new Date(e.when).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</b><strong>${new Date(e.when).getDate()}</strong></span><div><strong>${esc(e.title)}</strong><br>${esc(fmt(e.when, e.allDay))}${e.place ? '<br>' + esc(e.place) : ''}</div></div>`).join('') : '<p>No appointments coming up.</p>'}
        <h2>Alerts sent to you</h2>
        ${st.alerts.length ? st.alerts.map((a) => `<div class="alertrow"><span class="gtag">${esc(KIND_LABEL[a.kind] || 'Alert')}</span><br>${esc(a.text)}<br><small>${new Date(a.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small></div>`).join('') : '<p>Nothing yet. You’ll see it here when they check a message, a payment, or ask for help.</p>'}
        <section class="form"><p class="small">Oldify doesn’t yet have ${esc(ownerName)}’s own phone number, so calling and texting them back from here isn’t built yet. Ask them to text or call you the usual way.</p></section>
        <button class="link" id="hSignOut">Sign out</button>
      </div>`;
    const b = document.getElementById('hSignOut'); if (b) b.addEventListener('click', onSignOut);
  }
  draw();
  const tick = setInterval(() => { if (st.meds.length) draw(); }, 60 * 1000);
  const unsub = watchAsHelper(ownerUid, familyId, {
    onEvents: (events) => { st.events = events; draw(); },
    onAlerts: (alerts) => { st.alerts = alerts; draw(); },
    onMeds: (meds) => { st.meds = meds; draw(); },
    onDenied: () => { st.denied = true; draw(); }
  });
  return () => { clearInterval(tick); unsub(); };
}
