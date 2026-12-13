// Shows a big warning on pages that look like scams, and answers the toolbar button.
(function () {
  if (window.top !== window) return;
  let result = oldifyCheckPage(document, location);
  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg && msg.type === 'oldify-check') { result = oldifyCheckPage(document, location); reply(result); }
  });
  const key = 'oldify-ok-' + location.hostname;
  if (result.level !== 'danger' || sessionStorage.getItem(key)) return;

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647';
  const root = host.attachShadow({ mode: 'closed' });
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  root.innerHTML = `<style>
    .bg{position:fixed;inset:0;background:rgba(20,10,0,.6);display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
    .box{background:#fff;max-width:560px;width:calc(100% - 40px);border-radius:22px;padding:28px;box-shadow:0 20px 60px rgba(0,0,0,.4);color:#1B1B1B;font-size:20px;line-height:1.45}
    .tag{display:inline-block;background:#B3261E;color:#fff;font-weight:700;border-radius:999px;padding:6px 14px;font-size:15px}
    h1{font-size:30px;margin:14px 0 8px;color:#7A2B00}
    p{margin:0 0 12px}
    .r{border-left:4px solid #7A2B00;padding:4px 0 4px 12px;margin:10px 0;color:#7A2B00}
    button{font:inherit;font-weight:700;width:100%;min-height:62px;border-radius:14px;cursor:pointer;margin-top:12px;font-size:20px}
    .go{background:#1F4FD1;color:#fff;border:none}
    .stay{background:#fff;color:#3D392F;border:2px solid #E9E3D6;font-size:16px;min-height:48px}
  </style>
  <div class="bg" role="alertdialog" aria-labelledby="t"><div class="box">
    <span class="tag">Oldify warning</span>
    <h1 id="t">This website may be a scam</h1>
    <p>Don’t type passwords, card numbers or codes here, and don’t call any number it shows.</p>
    ${result.reasons.map((r) => `<div class="r">${esc(r)}</div>`).join('')}
    <button class="go" id="leave">Get me out of here</button>
    <button class="stay" id="stay">I trust this site, let me stay</button>
  </div></div>`;
  root.getElementById('leave').onclick = () => { if (history.length > 1) history.back(); else location.href = 'https://www.google.com'; setTimeout(() => (location.href = 'https://www.google.com'), 800); };
  root.getElementById('stay').onclick = () => { sessionStorage.setItem(key, '1'); host.remove(); };
  document.documentElement.appendChild(host);
})();
