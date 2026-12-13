// Shared medicine-schedule logic for the owner's screen and the helper's screen.
export const dayKey = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

export function timeLabel(t) {
  const [h, m] = t.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

// takenFor(med, day, time) returns the time it was taken (ms) or a falsy value.
export function dosesToday(meds, takenFor, now = new Date()) {
  const day = dayKey(now);
  const out = [];
  meds.forEach((m) => (m.times || []).forEach((t) => {
    const [h, mi] = t.split(':').map(Number);
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, mi);
    const taken = takenFor(m, day, t);
    const diff = now - at;
    const status = taken ? 'taken' : diff < -30 * 60 * 1000 ? 'later' : diff <= 2 * 60 * 60 * 1000 ? 'due' : 'missed';
    out.push({ med: m, time: t, at, taken, status, day });
  }));
  return out.sort((a, b) => a.at - b.at);
}
