// The page a family helper opens to watch someone's screen.
import { watchShare } from './share.js';

const $ = (id) => document.getElementById(id);
const video = $('wvideo');
const set = (title, sub, pill) => { $('wtitle').textContent = title; $('wsub').textContent = sub; $('wpill').textContent = pill; };
const id = new URLSearchParams(location.search).get('room');

function onState(s) {
  if (s === 'connected') { set('You’re watching their screen', 'They can stop sharing at any time.', 'Live'); video.hidden = false; $('wfull').hidden = false; }
  else if (s === 'gone') set('This share has ended', 'Ask them to press “Share my screen” again and send you a new link.', 'Ended');
  else if (s === 'taken') set('Someone is already watching', 'Only one person can watch at a time. Ask them to share again and send a new link.', 'Busy');
  else if (s === 'stopped') { set('They stopped sharing', 'Thanks for helping! You can close this page.', 'Ended'); video.hidden = true; $('wfull').hidden = true; }
  else if (s === 'failed') set('Couldn’t connect', 'Some networks block this. Try again on a different Wi-Fi, or ask them to share again.', 'Problem');
  else if (s === 'disconnected') set('Connection lost', 'Waiting to reconnect…', 'Reconnecting');
}
$('wfull').addEventListener('click', () => (video.requestFullscreen || video.webkitEnterFullscreen || (() => {})).call(video));

if (!id) set('This link is missing a part', 'Ask them to send the share link again.', 'Problem');
else watchShare(id, video, onState).catch(() => set('Couldn’t open this share', 'Check your internet and reload the page.', 'Problem'));
