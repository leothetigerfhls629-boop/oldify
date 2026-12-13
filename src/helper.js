// Helper accounts: lets a family member sign in to their own Oldify account and see
// a read-only "Helping [Name]" screen for the person they help, kept in sync with
// Google Firestore. All of this is optional; Oldify works the same without it.
import { getApps, initializeApp } from 'firebase/app';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, onSnapshot,
  collection, query, orderBy, limit, addDoc, deleteField, deleteDoc
} from 'firebase/firestore';
import { firebaseConfig } from './firebase-config.js';

let _db;
function db() {
  if (_db) return _db;
  _db = getFirestore(getApps()[0] || initializeApp(firebaseConfig));
  if (import.meta.env.DEV && localStorage.getItem('oldify-emu')) { try { connectFirestoreEmulator(_db, 'localhost', 8080); } catch {} }
  return _db;
}
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---------- Owner's side: keep Firestore up to date with what's on this device ----------
let syncTimer;
export function syncOwnerData(uid, { family, events }) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    try {
      await setDoc(doc(db(), 'oldifyUsers', uid), { updatedAt: Date.now() }, { merge: true });
      for (const f of family) {
        await setDoc(doc(db(), 'oldifyUsers', uid, 'family', f.id), {
          name: f.name, phone: f.phone, rel: f.rel, perms: f.perms || null,
          helperUid: f.helperUid || null, helperName: f.helperName || null
        }, { merge: true });
      }
      for (const e of events) {
        await setDoc(doc(db(), 'oldifyUsers', uid, 'events', e.id), {
          title: e.title, when: e.when, place: e.place || '', allDay: !!e.allDay
        }, { merge: true });
      }
    } catch { /* offline or not set up yet: local copy still works fine */ }
  }, 1200);
}

// A short record of an alert sent to helpers, so they can see it on their screen too.
let medTimer;
export function syncMeds(uid, meds, log) {
  clearTimeout(medTimer);
  medTimer = setTimeout(async () => {
    try {
      const days = Object.keys(log).sort().slice(-3);
      for (const m of meds) {
        const taken = {};
        days.forEach((d) => { Object.entries(log[d] || {}).forEach(([k, ts]) => { const [id, t] = k.split('@'); if (id === m.id) (taken[d] = taken[d] || {})[t] = ts; }); });
        await setDoc(doc(db(), 'oldifyUsers', uid, 'meds', m.id), { name: m.name, dose: m.dose || '', times: m.times, taken });
      }
    } catch {}
  }, 1200);
}
export async function removeMed(uid, medId) {
  try { await deleteDoc(doc(db(), 'oldifyUsers', uid, 'meds', medId)); } catch {}
}

export async function logAlert(uid, { kind, text, familyIds }) {
  try { await addDoc(collection(db(), 'oldifyUsers', uid, 'alerts'), { kind, text, familyIds, createdAt: Date.now() }); } catch {}
}

// ---------- Invites ----------
// Returns { linkId, url }. Call this when the owner taps "Give them their own account".
export async function createInvite(ownerUid, ownerName, family) {
  const linkId = rnd();
  await setDoc(doc(db(), 'links', linkId), { ownerUid, ownerName, familyId: family.id, createdAt: Date.now() });
  await setDoc(doc(db(), 'oldifyUsers', ownerUid, 'family', family.id), { linkId, name: family.name, phone: family.phone, rel: family.rel, perms: family.perms || null, helperUid: family.helperUid || null, helperName: family.helperName || null }, { merge: true });
  const url = new URL(location.pathname, location.origin); url.searchParams.set('helper', linkId);
  return { linkId, url: url.toString() };
}

export async function peekInvite(linkId) {
  const snap = await getDoc(doc(db(), 'links', linkId));
  return snap.exists() ? snap.data() : null;
}

// Call once the helper is signed in. Links their account to the owner's family entry.
export async function claimInvite(linkId, helperUid, helperName) {
  const inv = await peekInvite(linkId);
  if (!inv) throw new Error('This invite link has expired or was already used.');
  await setDoc(doc(db(), 'oldifyUsers', inv.ownerUid, 'family', inv.familyId), {
    helperUid, helperName, claimedAt: Date.now()
  }, { merge: true });
  await setDoc(doc(db(), 'oldifyUsers', inv.ownerUid, 'helpers', helperUid), {
    familyId: inv.familyId, name: helperName, linkId, claimedAt: Date.now()
  });
  await setDoc(doc(db(), 'helperFor', helperUid), {
    owners: { [inv.ownerUid]: { ownerName: inv.ownerName, familyId: inv.familyId } }
  }, { merge: true });
  return inv;
}

// ---------- Helper's side ----------
export async function whoDoIHelp(helperUid) {
  const snap = await getDoc(doc(db(), 'helperFor', helperUid));
  return snap.exists() ? snap.data().owners || {} : {};
}

export function watchAsHelper(ownerUid, familyId, cbs) {
  const unsubs = [];
  unsubs.push(onSnapshot(collection(db(), 'oldifyUsers', ownerUid, 'events'),
    (s) => cbs.onEvents(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { if (e && e.code === 'permission-denied' && cbs.onDenied) cbs.onDenied(); }));
  unsubs.push(onSnapshot(query(collection(db(), 'oldifyUsers', ownerUid, 'alerts'), orderBy('createdAt', 'desc'), limit(20)),
    (s) => cbs.onAlerts(s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((a) => !a.familyIds || a.familyIds.includes(familyId))), () => {}));
  if (cbs.onMeds) unsubs.push(onSnapshot(collection(db(), 'oldifyUsers', ownerUid, 'meds'),
    (s) => cbs.onMeds(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}));
  return () => unsubs.forEach((u) => u());
}

// Watches one family member's doc so the owner's screen updates the moment a helper claims it.
export function watchFamilyLink(ownerUid, familyId, cb) {
  return onSnapshot(doc(db(), 'oldifyUsers', ownerUid, 'family', familyId), (snap) => {
    const d = snap.data();
    if (d && d.helperUid) cb(d.helperUid, d.helperName || '');
  }, () => {});
}

export async function unlinkHelper(ownerUid, familyId, helperUid) {
  await updateDoc(doc(db(), 'oldifyUsers', ownerUid, 'family', familyId), { helperUid: deleteField(), helperName: deleteField() }).catch(() => {});
  if (helperUid) await deleteDoc(doc(db(), 'oldifyUsers', ownerUid, 'helpers', helperUid)).catch(() => {});
}
