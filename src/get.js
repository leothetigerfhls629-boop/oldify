// "Get Oldify" page: one Download button that installs Oldify the right way for each device.
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const iosBrowser = /CriOS/.test(ua) ? 'chrome' : /GSA/.test(ua) ? 'google' : /FxiOS|EdgiOS/.test(ua) ? 'other' : 'safari';
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const btn = document.getElementById('download');
const steps = document.getElementById('steps');
const note = document.getElementById('dlnote');
let prompt = null;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
window.addEventListener('appinstalled', () => { show('<h2>Oldify is installed!</h2><p>Open it from its blue shield icon.</p>'); btn.textContent = 'Open Oldify'; btn.onclick = () => (location.href = '../'); });

if (standalone) { btn.textContent = 'Open Oldify'; note.textContent = 'You already have Oldify.'; }

function show(html) { steps.innerHTML = html; steps.hidden = false; steps.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
const list = (items) => '<ol>' + items.map((x) => `<li>${x}</li>`).join('') + '</ol>';
const share = '<strong>Share</strong> button (a square with an arrow pointing up)';

function iosSteps() {
  if (iosBrowser === 'google' || iosBrowser === 'other') {
    return '<h2>First, open this page in Safari</h2>' + list([
      'Tap the <strong>Share</strong> or <strong>•••</strong> button and choose <strong>Open in Safari</strong>.',
      'Or open <strong>Safari</strong> and type <strong>leothetigerfhls629-boop.github.io/oldify/get</strong>.',
      'Then tap <strong>Download Oldify</strong> again.'
    ]);
  }
  return '<h2>Add Oldify to your iPhone</h2><p>Apple installs apps like Oldify from the Share menu. It takes 3 taps:</p>' + list([
    `Tap the ${share}${iosBrowser === 'chrome' ? ' next to the web address at the top' : ' at the bottom of the screen'}.`,
    'Scroll down and tap <strong>Add to Home Screen</strong>.',
    'Tap <strong>Add</strong>. Oldify’s blue shield icon appears on your Home Screen. Open it and sign in.'
  ]);
}

btn.addEventListener('click', async () => {
  if (standalone) { location.href = '../'; return; }
  if (prompt) {
    prompt.prompt();
    const r = await prompt.userChoice;
    prompt = null;
    if (r.outcome === 'accepted') show('<h2>Oldify is installing!</h2><p>Look for its blue shield icon, then open it and sign in.</p>');
    return;
  }
  if (isIOS) return show(iosSteps());
  if (isAndroid) return show('<h2>Add Oldify to your phone</h2>' + list([
    'Tap the browser’s <strong>⋮</strong> menu (top right in Chrome, or <strong>≡</strong> at the bottom in Samsung Internet).',
    'Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.',
    'Tap <strong>Install</strong>. Then open Oldify from its new icon and sign in.'
  ]));
  if (/Safari/.test(ua) && !/Chrome|Edg\//.test(ua)) return show('<h2>Add Oldify to your Mac</h2>' + list(['Click <strong>File</strong> in the menu bar.', 'Click <strong>Add to Dock</strong>, then <strong>Add</strong>.', 'Open Oldify from your Dock and sign in.']));
  return show('<h2>Install Oldify on this computer</h2>' + list([
    'Look at the right end of the address bar for a small <strong>Install</strong> icon and click it.',
    'No icon? Open the browser menu (<strong>⋮</strong> or <strong>…</strong>) and choose <strong>Install Oldify</strong>. It may be under <strong>Cast, save and share</strong> or <strong>Apps</strong>.',
    'Firefox can’t install apps. Open this page in Chrome or Edge instead.'
  ]));
});

// If the page styles didn't load (an old cached copy right after an update), reload once with fresh files.
window.addEventListener('load', () => {
  const styled = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim();
  if (styled || sessionStorage.getItem('oldify-css-retry')) return;
  sessionStorage.setItem('oldify-css-retry', '1');
  const u = new URL(location.href); u.searchParams.set('v', Date.now());
  location.replace(u.toString());
});
