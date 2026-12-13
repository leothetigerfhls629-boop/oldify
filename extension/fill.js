// Fills saved passwords on the right website and offers to save new ones.
(function () {
  if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
  const send = (m) => new Promise((r) => { try { chrome.runtime.sendMessage(m, (x) => r(chrome.runtime.lastError ? {} : x || {})); } catch { r({}); } });
  const danger = () => oldifyCheckPage(document, location).level === 'danger';
  const visible = (el) => el.offsetParent !== null && !el.disabled && !el.readOnly;
  const userFieldFor = (pw) => {
    const scope = pw.form || document;
    const fields = [...scope.querySelectorAll('input')].filter((i) => visible(i) && /^(text|email|tel|)$/.test(i.type) && !/search/i.test(i.name + i.id));
    const before = fields.filter((i) => i.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING);
    return before.pop() || fields.find((i) => /user|mail|login/i.test(i.name + i.id + i.autocomplete)) || null;
  };
  const setVal = (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    el.focus(); setter.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // A small box from Oldify, kept apart from the page's own styles.
  let box;
  function show(html, near, wire) {
    hide();
    box = document.createElement('div');
    box.style.cssText = 'all:initial;position:absolute;z-index:2147483646';
    const root = box.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      .c{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#fff;border:2px solid #1F4FD1;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.2);padding:12px;font-size:17px;color:#1B1B1B;max-width:360px;display:flex;flex-direction:column;gap:8px}
      b{color:#1F4FD1} button{font:inherit;font-weight:700;border-radius:10px;min-height:46px;cursor:pointer;padding:0 14px;text-align:left}
      .p{background:#1F4FD1;color:#fff;border:none}.s{background:#fff;color:#3D392F;border:2px solid #E9E3D6;font-size:15px;min-height:38px}
    </style><div class="c">${html}</div>`;
    if (near) { const r = near.getBoundingClientRect(); box.style.left = r.left + scrollX + 'px'; box.style.top = r.bottom + scrollY + 6 + 'px'; }
    else { box.style.position = 'fixed'; box.style.top = '16px'; box.style.right = '16px'; }
    document.documentElement.appendChild(box);
    wire(root);
  }
  function hide() { if (box) { box.remove(); box = null; } }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let lastField = null;
  async function offerFill(field) {
    if (danger()) return;
    const form = field.form || document;
    const pw = field.type === 'password' ? field : form.querySelector('input[type=password]');
    if (!pw || !visible(pw)) return;
    lastField = field;
    const r = await send({ type: 'logins' });
    if (lastField !== field) return;
    if (r.locked) return show('<span><b>Oldify</b> has passwords saved. Click the Oldify button in your toolbar and unlock it to fill them in.</span><button class="s" id="x">Not now</button>', field, (root) => (root.getElementById('x').onclick = hide));
    if (!r.items || !r.items.length) return;
    show('<span><b>Oldify:</b> sign in with</span>' + r.items.map((it, i) => `<button class="p" data-i="${i}">${esc(it.user || 'Saved password')}</button>`).join('') + '<button class="s" id="x">Not now</button>', field, (root) => {
      root.getElementById('x').onclick = hide;
      root.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => {
        const it = r.items[+b.dataset.i]; const u = userFieldFor(pw);
        if (u && it.user) setVal(u, it.user); setVal(pw, it.pass); hide();
      }));
    });
  }
  document.addEventListener('focusin', (e) => { const t = e.target; if (t instanceof HTMLInputElement && (t.type === 'password' || (t.form && t.form.querySelector('input[type=password]')))) offerFill(t); });
  document.addEventListener('mousedown', (e) => { if (box && !e.composedPath().includes(box)) hide(); });

  // Remember what was typed when a sign-in form is sent, then ask before saving.
  function captured(form) {
    const pw = [...(form || document).querySelectorAll('input[type=password]')].find((p) => p.value);
    if (!pw || danger()) return;
    const u = userFieldFor(pw);
    send({ type: 'offerSave', user: u ? u.value.trim() : '', pass: pw.value }).then((r) => { if (r.ok) setTimeout(askSave, 1500); });
  }
  document.addEventListener('submit', (e) => captured(e.target), true);
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button,input[type=submit]'); if (b && (b.type === 'submit' || /sign ?in|log ?in|continue|next/i.test(b.textContent || b.value))) captured(b.form); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.type === 'password') captured(e.target.form); }, true);

  let asked = false;
  async function askSave() {
    if (asked) return;
    const p = await send({ type: 'pending' });
    if (!p.site) return;
    asked = true;
    show(`<span><b>Save this password in Oldify?</b><br>${esc(p.site)}${p.user ? ' · ' + esc(p.user) : ''}</span><button class="p" id="y">Save password</button><button class="s" id="n">Not now</button>`, null, (root) => {
      root.getElementById('y').onclick = async () => { await send({ type: 'savePending' }); show('<span><b>Saved!</b> Next time, Oldify will fill it in for you.</span>', null, () => {}); setTimeout(hide, 3000); };
      root.getElementById('n').onclick = () => { send({ type: 'dropPending' }); hide(); };
    });
  }
  askSave();
})();
