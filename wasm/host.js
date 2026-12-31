import { createApp } from './bridge.js';

const PALETTE_KEY = 'obol.palette';
const VALID_PALETTES = new Set([
  'attic-vellum',
  'prussian-folio',
  'celadon-mint',
  'corinth-obsidian',
  'byzantine-plum',
  'nautilus-slate',
]);

function resolveInitialPalette() {
  try {
    const saved = localStorage.getItem(PALETTE_KEY);
    if (saved && VALID_PALETTES.has(saved)) return saved;
  } catch { /* ignore storage errors */ }
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'corinth-obsidian' : 'attic-vellum';
}

function applyPalette(name) {
  if (!name || !VALID_PALETTES.has(name)) return;
  document.documentElement.dataset.palette = name;
  try {
    localStorage.setItem(PALETTE_KEY, name);
  } catch { /* ignore storage errors */ }
}

const initialPalette = resolveInitialPalette();
applyPalette(initialPalette);

const root = document.getElementById('root');
let app = null;
let syncPollTimer = null;

function patch(parent, next) {
  let node = parent.firstChild;
  for (const fresh of [...next.childNodes]) {
    if (!node) {
      parent.append(fresh);
      continue;
    }
    const sibling = node.nextSibling;
    if (
      node.nodeName !== fresh.nodeName ||
      node.dataset?.key !== fresh.dataset?.key ||
      node.type !== fresh.type
    ) {
      node.replaceWith(fresh);
    } else if (node.nodeType === Node.TEXT_NODE) {
      if (node.data !== fresh.data) node.data = fresh.data;
    } else if (!node.isEqualNode(fresh)) {
      for (const attr of [...node.attributes]) {
        if (!fresh.hasAttribute(attr.name)) node.removeAttribute(attr.name);
      }
      for (const attr of fresh.attributes) {
        if (node.getAttribute(attr.name) !== attr.value) {
          node.setAttribute(attr.name, attr.value);
        }
      }
      patch(node, fresh);
      if (node instanceof HTMLInputElement && node !== document.activeElement) {
        if (node.type === 'checkbox') {
          node.checked = fresh.checked;
        } else {
          node.value = fresh.value;
        }
      } else if (node instanceof HTMLSelectElement && node !== document.activeElement) {
        node.value = fresh.value;
      }
    }
    node = sibling;
  }
  while (node) {
    const sibling = node.nextSibling;
    node.remove();
    node = sibling;
  }
}

function applyFrame(frame) {
  if (frame.palette) {
    applyPalette(frame.palette);
  }
  if (frame.push_url && frame.push_url !== location.pathname) {
    history.pushState({}, '', frame.push_url);
    window.scrollTo(0, 0);
  }
  if (frame.html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = frame.html;
    patch(root, tpl.content);
  }
  if (frame.poll_ms && frame.poll_ms > 0) {
    if (!syncPollTimer) {
      syncPollTimer = setTimeout(() => {
        syncPollTimer = null;
        runRequest({ kind: 'sync_status', method: 'GET', path: '/api/v1/sync/status' });
      }, frame.poll_ms);
    }
  } else if (syncPollTimer) {
    clearTimeout(syncPollTimer);
    syncPollTimer = null;
  }
  for (const req of frame.requests || []) {
    runRequest(req);
  }
}

async function runRequest(req) {
  try {
    const init = {
      method: req.method || 'GET',
      mode: 'same-origin',
      cache: 'no-store',
      headers: { 'X-Obol-Client': 'web' },
    };
    if (req.body) {
      init.headers['Content-Type'] = 'application/json';
      init.body = req.body;
    }
    const resp = await fetch(req.path, init);
    const text = await resp.text();
    if (!resp.ok) {
      let msg = `HTTP ${resp.status}`;
      try {
        const parsed = JSON.parse(text);
        if (parsed.error) msg = parsed.error;
      } catch { /* ignore */ }
      applyFrame(app.dispatch({ action: 'response', kind: req.kind, ok: false, error: msg }));
      return;
    }
    applyFrame(app.dispatch({ action: 'response', kind: req.kind, ok: true, payload: text }));
  } catch (err) {
    applyFrame(app.dispatch({ action: 'response', kind: req.kind, ok: false, error: err.message || 'Network error' }));
  }
}

function send(action) {
  if (!app) return;
  applyFrame(app.dispatch(action));
}

root.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) {
    e.preventDefault();
    send({ action: 'navigate', path: nav.dataset.nav });
    window.scrollTo(0, 0);
    return;
  }
  const btn = e.target.closest('[data-action]');
  if (btn) {
    e.preventDefault();
    send({
      action: btn.dataset.action,
      value: btn.dataset.value || '',
      tx_id: Number(btn.dataset.tx || 0),
      index: Number(btn.dataset.index || 0),
      flag: btn.dataset.flag === 'true',
    });
    return;
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (root.querySelector('.sheet-backdrop, .editor-row, .bulk-bar, .cat-emoji-pop')) {
      send({ action: 'escape' });
    }
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLElement) {
    const row = e.target.closest('[role="button"][data-action]');
    if (row && e.target === row) {
      e.preventDefault();
      row.click();
      return;
    }
  }
  if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const tag = document.activeElement?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      const search = root.querySelector('.search-input');
      if (search) {
        e.preventDefault();
        search.focus();
      }
    }
  }
});

let searchTimer = null;
root.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (!el) return;
  const action = {
    action: el.dataset.input,
    value: el.value,
    index: Number(el.dataset.index || 0),
  };
  if (action.action === 'set_search') {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => send(action), 140);
  } else {
    send(action);
  }
});

root.addEventListener('change', (e) => {
  const fileEl = e.target.closest('[data-file]');
  if (fileEl && fileEl.files && fileEl.files[0]) {
    const file = fileEl.files[0];
    const actionName = fileEl.dataset.file;
    file.text().then((txt) => {
      send({ action: actionName, value: txt });
      fileEl.value = '';
    }).catch(() => { /* ignore */ });
    return;
  }
  const el = e.target.closest('[data-change]');
  if (!el) return;
  send({
    action: el.dataset.change,
    value: el.value,
    tx_id: Number(el.dataset.tx || 0),
    index: Number(el.dataset.index || 0),
    flag: el.type === 'checkbox' ? el.checked : (el.dataset.flag === 'true'),
  });
});

window.addEventListener('popstate', () => {
  send({ action: 'navigate', path: location.pathname });
});

async function boot() {
  const resp = await fetch('/assets/obol.wasm', { cache: 'no-store' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} loading obol.wasm`);
  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  app = createApp(instance);
  send({ action: 'init', path: location.pathname, value: initialPalette });
}

boot().catch((err) => {
  root.innerHTML = `<div class="boot">Could not start Obol (${String(err.message || err)}). Reload to try again.</div>`;
});
