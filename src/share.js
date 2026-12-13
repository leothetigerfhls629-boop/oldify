// Screen sharing (computers only). The sharer's screen goes straight to the helper's browser
// with WebRTC. Firestore is only used to pass the connection details between the two.
import { getApps, initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, updateDoc, deleteDoc, collection, addDoc, onSnapshot } from 'firebase/firestore';
import { firebaseConfig } from './firebase-config.js';

export const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
export const MAX_AGE = 2 * 60 * 60 * 1000; // a share link works for 2 hours
export const canShareScreen = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !/Android|iPhone|iPad|iPod/.test(navigator.userAgent);

let _db;
export function db() {
  if (_db) return _db;
  _db = getFirestore(getApps()[0] || initializeApp(firebaseConfig));
  if (import.meta.env.DEV && localStorage.getItem('oldify-emu')) connectFirestoreEmulator(_db, 'localhost', 8080); // local testing only
  return _db;
}
const plain = (d) => ({ type: d.type, sdp: d.sdp });
function candidateQueue(pc) {
  const waiting = [];
  return {
    add(c) { if (pc.remoteDescription) pc.addIceCandidate(c).catch(() => {}); else waiting.push(c); },
    flush() { waiting.splice(0).forEach((c) => pc.addIceCandidate(c).catch(() => {})); }
  };
}

// Grandma's side.
export async function startShare({ onState }) {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
  const id = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
  const room = doc(db(), 'rooms', id);
  const pc = new RTCPeerConnection(ICE);
  const q = candidateQueue(pc);
  const unsubs = [];
  let stopped = false;
  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  pc.onicecandidate = (e) => { if (e.candidate) addDoc(collection(room, 'a'), e.candidate.toJSON()).catch(() => {}); };
  pc.onconnectionstatechange = () => onState(pc.connectionState);

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await setDoc(room, { offer: plain(offer), created: Date.now() });
  unsubs.push(onSnapshot(room, async (s) => {
    const d = s.data();
    if (d && d.answer && !pc.currentRemoteDescription) { await pc.setRemoteDescription(d.answer); q.flush(); }
  }));
  unsubs.push(onSnapshot(collection(room, 'b'), (s) => s.docChanges().forEach((c) => { if (c.type === 'added') q.add(c.doc.data()); })));

  async function stop() {
    if (stopped) return; stopped = true;
    unsubs.forEach((u) => u());
    stream.getTracks().forEach((t) => t.stop());
    pc.close();
    await updateDoc(room, { ended: true }).catch(() => {});
    deleteDoc(room).catch(() => {});
    onState('stopped');
  }
  // Pressing the browser's own "Stop sharing" bar ends it too.
  stream.getVideoTracks()[0].addEventListener('ended', stop);
  const url = new URL('watch/?room=' + id, location.origin + location.pathname).toString();
  return { id, url, stop };
}

// The helper's side.
export async function watchShare(id, video, onState) {
  const room = doc(db(), 'rooms', id);
  const snap = await getDoc(room);
  const d = snap.data();
  if (!d || d.ended || Date.now() - d.created > MAX_AGE) return onState('gone');
  if (d.answer) return onState('taken');
  const pc = new RTCPeerConnection(ICE);
  const q = candidateQueue(pc);
  pc.ontrack = (e) => { video.srcObject = e.streams[0]; video.play().catch(() => {}); };
  pc.onicecandidate = (e) => { if (e.candidate) addDoc(collection(room, 'b'), e.candidate.toJSON()).catch(() => {}); };
  pc.onconnectionstatechange = () => onState(pc.connectionState);
  await pc.setRemoteDescription(d.offer);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await updateDoc(room, { answer: plain(answer) });
  onSnapshot(collection(room, 'a'), (s) => s.docChanges().forEach((c) => { if (c.type === 'added') q.add(c.doc.data()); }));
  onSnapshot(room, (s) => { const x = s.data(); if (!x || x.ended) { pc.close(); onState('stopped'); } });
}
