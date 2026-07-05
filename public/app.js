'use strict';

// ---------- type metadata ----------
const TYPES = {
  skill:   { label: 'Skills',        singular: 'Skill',        glyph: '✶' },
  website: { label: 'Websites',      singular: 'Website',      glyph: '◍' },
  design:  { label: 'Design styles', singular: 'Design style', glyph: '❖' },
  prompt:  { label: 'Prompts',       singular: 'Prompt',       glyph: '❝' },
  other:   { label: 'Other',         singular: 'Other',        glyph: '✧' },
};
const TYPE_ORDER = ['skill', 'website', 'design', 'prompt', 'other'];

// ---------- state ----------
let items = [];
const filters = { type: 'all', search: '', tag: null };
let editingId = null;

// ---------- elements ----------
const $ = (sel) => document.querySelector(sel);
const grid = $('#grid');
const emptyEl = $('#empty');
const typeFilters = $('#type-filters');
const tagCloud = $('#tag-cloud');
const searchInput = $('#search');
const activeFilter = $('#active-filter');
const modal = $('#modal');
const form = $('#form');
const modalTitle = $('#modal-title');
const modeNote = $('#mode-note');
const importFile = $('#import-file');

// ---------- helpers ----------
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function prettyUrl(url) {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

function fmtDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return '';
  }
}

async function api(method, url, body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.hidden = true; }, 2200);
}

// ---------- storage ----------
// Two modes. With the local server running, everything goes through its JSON
// API and lands in data.json. On a static host (GitHub Pages) there is no API,
// so the catalog seeds from data.json and edits live in this browser's
// localStorage — the export/import buttons move data between the two.
const LS_KEY = 'ai-treasures-items';
let staticMode = false;

function toList(value) {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function newId() {
  return (crypto.randomUUID && crypto.randomUUID()) ||
    'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

// Mirrors normalizeItem in server.js so static mode behaves identically.
function normalizeLocal(input, existing) {
  existing = existing || {};
  const now = new Date().toISOString();
  return {
    id: existing.id || newId(),
    type: TYPE_ORDER.includes(input.type) ? input.type : (existing.type || 'other'),
    title: String(input.title != null ? input.title : existing.title || '').trim(),
    url: String(input.url != null ? input.url : existing.url || '').trim(),
    description: String(input.description != null ? input.description : existing.description || ''),
    body: String(input.body != null ? input.body : existing.body || ''),
    tags: input.tags !== undefined ? toList(input.tags) : (existing.tags || []),
    projects: input.projects !== undefined ? toList(input.projects) : (existing.projects || []),
    favorite: input.favorite !== undefined ? !!input.favorite : (existing.favorite || false),
    createdAt: existing.createdAt || now,
    updatedAt: now,
  };
}

function saveLocal() {
  localStorage.setItem(LS_KEY, JSON.stringify(items));
}

const store = {
  async load() {
    try {
      items = await api('GET', 'api/items');
      return;
    } catch (err) {
      staticMode = true;
    }
    modeNote.hidden = false;
    const saved = localStorage.getItem(LS_KEY);
    if (saved) {
      try {
        items = JSON.parse(saved) || [];
        return;
      } catch (e) { /* corrupt — fall through to the seed */ }
    }
    try {
      const res = await fetch('data.json');
      items = res.ok ? await res.json() : [];
    } catch (e) {
      items = [];
    }
  },

  async create(payload) {
    if (!staticMode) {
      const created = await api('POST', 'api/items', payload);
      items.push(created);
      return created;
    }
    const item = normalizeLocal(payload);
    items.push(item);
    saveLocal();
    return item;
  },

  async update(id, payload) {
    if (!staticMode) {
      const updated = await api('PUT', `api/items/${id}`, payload);
      items = items.map((it) => (it.id === id ? updated : it));
      return updated;
    }
    const idx = items.findIndex((it) => it.id === id);
    if (idx === -1) throw new Error('Not found.');
    items[idx] = normalizeLocal(payload, items[idx]);
    saveLocal();
    return items[idx];
  },

  async remove(id) {
    if (!staticMode) {
      await api('DELETE', `api/items/${id}`);
    }
    items = items.filter((it) => it.id !== id);
    if (staticMode) saveLocal();
  },

  async replaceAll(next) {
    if (!staticMode) {
      items = await api('PUT', 'api/items', next);
      return;
    }
    items = next.map((it) => {
      const item = normalizeLocal(it, { id: it.id, createdAt: it.createdAt });
      if (it.updatedAt) item.updatedAt = it.updatedAt;
      return item;
    });
    saveLocal();
  },
};

// ---------- export / import ----------
function exportJSON() {
  if (!items.length) { toast('Nothing to export yet.'); return; }
  const blob = new Blob([JSON.stringify(items, null, 2) + '\n'], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ai-treasures.json';
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Exported ai-treasures.json');
}

async function importJSON(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch (e) {
    toast('That file is not valid JSON.');
    return;
  }
  if (!Array.isArray(parsed)) { toast('Expected a JSON array of treasures.'); return; }
  const valid = parsed.filter((it) => it && typeof it === 'object' && String(it.title || '').trim());
  if (!valid.length) { toast('No treasures found in that file.'); return; }
  const n = items.length;
  if (!confirm(`Replace your ${n} treasure${n === 1 ? '' : 's'} with the ${valid.length} in this file?`)) return;
  try {
    await store.replaceAll(valid);
    filters.tag = null;
    render();
    toast(`Imported ${valid.length} treasure${valid.length === 1 ? '' : 's'}.`);
  } catch (err) {
    toast(err.message);
  }
}

// ---------- data ----------
async function load() {
  await store.load();
  render();
}

// ---------- filtering ----------
function matchesSearch(it, q) {
  if (!q) return true;
  const hay = [it.title, it.description, it.body, ...(it.tags || []), ...(it.projects || []), it.url]
    .join(' ').toLowerCase();
  return q.split(/\s+/).every((word) => hay.includes(word));
}

function visibleItems() {
  const q = filters.search.trim().toLowerCase();
  return items
    .filter((it) => filters.type === 'all' || it.type === filters.type)
    .filter((it) => !filters.tag || (it.tags || []).includes(filters.tag))
    .filter((it) => matchesSearch(it, q))
    .sort((a, b) => {
      if (!!b.favorite !== !!a.favorite) return b.favorite ? 1 : -1;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
}

// ---------- rendering ----------
function renderTypeFilters() {
  const counts = { all: items.length };
  for (const t of TYPE_ORDER) counts[t] = items.filter((it) => it.type === t).length;

  const row = (key, label, glyph) => `
    <button class="filter ${filters.type === key ? 'is-active' : ''}" data-type="${key}">
      <span><span class="glyph">${glyph || '✦'}</span> ${label}</span>
      <span class="count">${counts[key] || 0}</span>
    </button>`;

  typeFilters.innerHTML =
    row('all', 'All treasures', '✦') +
    TYPE_ORDER.map((t) => row(t, TYPES[t].label, TYPES[t].glyph)).join('');
}

function renderTagCloud() {
  const counts = {};
  for (const it of items) for (const tag of it.tags || []) counts[tag] = (counts[tag] || 0) + 1;
  const tags = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
  if (!tags.length) {
    tagCloud.innerHTML = '<span class="muted">no tags yet</span>';
    return;
  }
  tagCloud.innerHTML = tags
    .map((t) => `<button class="tag-chip ${filters.tag === t ? 'is-active' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`)
    .join('');
}

function renderActiveFilter() {
  if (!filters.tag) { activeFilter.hidden = true; return; }
  activeFilter.hidden = false;
  activeFilter.innerHTML = `filtering by tag <b>${esc(filters.tag)}</b><span class="x">✕ clear</span>`;
}

function cardHTML(it) {
  const t = TYPES[it.type] || TYPES.other;
  const tags = (it.tags || []).map((tg) =>
    `<button class="chip chip--tag" data-tag="${esc(tg)}">${esc(tg)}</button>`).join('');
  const projects = (it.projects || []).map((p) =>
    `<span class="chip chip--project">${esc(p)}</span>`).join('');

  return `
  <article class="card" data-id="${it.id}" data-type="${it.type}">
    <div class="card__top">
      <span class="badge"><span class="glyph">${t.glyph}</span>${esc(t.singular)}</span>
      <button class="star ${it.favorite ? 'is-on' : ''}" data-act="fav" title="Toggle favorite">✦</button>
    </div>
    <h3 class="card__title">${esc(it.title)}</h3>
    ${it.url ? `<a class="card__link" href="${esc(it.url)}" target="_blank" rel="noreferrer">${esc(prettyUrl(it.url))} ↗</a>` : ''}
    ${it.description ? `<p class="card__desc">${esc(it.description)}</p>` : ''}
    ${it.body ? `<div class="card__body"><pre>${esc(it.body)}</pre><button class="copy" data-act="copy">copy</button></div>` : ''}
    ${tags ? `<div class="chips">${tags}</div>` : ''}
    ${projects ? `<div class="chips">${projects}</div>` : ''}
    <div class="card__actions">
      <button class="link-btn" data-act="edit">edit</button>
      <button class="link-btn link-btn--danger" data-act="del">delete</button>
      <span class="card__date">${fmtDate(it.updatedAt)}</span>
    </div>
  </article>`;
}

function render() {
  renderTypeFilters();
  renderTagCloud();
  renderActiveFilter();
  const list = visibleItems();
  grid.innerHTML = list.map(cardHTML).join('');
  emptyEl.hidden = list.length > 0;
  if (list.length === 0 && items.length > 0) {
    emptyEl.textContent = 'No treasures match this filter.';
  } else {
    emptyEl.textContent = 'Nothing here yet — gather your first treasure.';
  }
}

// ---------- modal ----------
function openForm(item) {
  editingId = item ? item.id : null;
  modalTitle.textContent = item ? 'Edit treasure' : 'New treasure';
  form.reset();
  if (item) {
    form.type.value = item.type;
    form.title.value = item.title || '';
    form.url.value = item.url || '';
    form.tags.value = (item.tags || []).join(', ');
    form.projects.value = (item.projects || []).join(', ');
    form.description.value = item.description || '';
    form.body.value = item.body || '';
    form.favorite.checked = !!item.favorite;
  } else if (filters.type !== 'all') {
    form.type.value = filters.type;
  }
  modal.hidden = false;
  setTimeout(() => form.title.focus(), 50);
}

function closeForm() {
  modal.hidden = true;
  editingId = null;
}

async function submitForm(e) {
  e.preventDefault();
  const payload = {
    type: form.type.value,
    title: form.title.value,
    url: form.url.value,
    tags: form.tags.value,
    projects: form.projects.value,
    description: form.description.value,
    body: form.body.value,
    favorite: form.favorite.checked,
  };
  if (!payload.title.trim()) { toast('A title is needed.'); return; }
  try {
    if (editingId) {
      await store.update(editingId, payload);
      toast('Saved.');
    } else {
      await store.create(payload);
      toast('Treasure added.');
    }
    closeForm();
    render();
  } catch (err) {
    toast(err.message);
  }
}

// ---------- card actions ----------
async function onGridClick(e) {
  const tagBtn = e.target.closest('[data-tag]');
  if (tagBtn) {
    filters.tag = filters.tag === tagBtn.dataset.tag ? null : tagBtn.dataset.tag;
    render();
    return;
  }

  const actBtn = e.target.closest('[data-act]');
  if (!actBtn) return;
  const card = e.target.closest('.card');
  const id = card && card.dataset.id;
  const item = items.find((it) => it.id === id);
  if (!item) return;

  const act = actBtn.dataset.act;
  if (act === 'edit') {
    openForm(item);
  } else if (act === 'del') {
    if (!confirm(`Delete “${item.title}”? This cannot be undone.`)) return;
    try {
      await store.remove(id);
      render();
      toast('Deleted.');
    } catch (err) {
      toast(err.message);
    }
  } else if (act === 'fav') {
    try {
      await store.update(id, { favorite: !item.favorite });
      render();
    } catch (err) {
      toast(err.message);
    }
  } else if (act === 'copy') {
    copyText(item.body);
  }
}

function copyText(text) {
  const done = () => toast('Copied to clipboard.');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy.'); }
  document.body.removeChild(ta);
}

// ---------- wiring ----------
$('#add-btn').addEventListener('click', () => openForm(null));
grid.addEventListener('click', onGridClick);
form.addEventListener('submit', submitForm);

$('#export-btn').addEventListener('click', exportJSON);
$('#import-btn').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', () => {
  const file = importFile.files[0];
  importFile.value = '';
  if (file) importJSON(file);
});

typeFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-type]');
  if (!btn) return;
  filters.type = btn.dataset.type;
  render();
});

tagCloud.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tag]');
  if (!btn) return;
  filters.tag = filters.tag === btn.dataset.tag ? null : btn.dataset.tag;
  render();
});

activeFilter.addEventListener('click', () => { filters.tag = null; render(); });

searchInput.addEventListener('input', (e) => {
  filters.search = e.target.value;
  render();
});
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && searchInput.value) {
    e.stopPropagation();
    searchInput.value = '';
    filters.search = '';
    render();
  }
});

modal.addEventListener('click', (e) => {
  if (e.target.hasAttribute('data-close')) closeForm();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden) { closeForm(); return; }
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (e.key === '/' && modal.hidden && !typing) {
    e.preventDefault();
    searchInput.focus();
  }
});

load();
