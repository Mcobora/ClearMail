/**
 * ClearMail main application controller.
 */

import { DEFAULT_CATEGORIES, DEFAULT_RULES, DEFAULT_SETTINGS, createSampleEmails } from '../data/defaults.js';
import { escapeAttr, escapeHtml } from '../services/escape.js';
import { aggregateSubscriptions, getSenderKey } from '../services/subscription.js';
import { generateGmailFilterXml, recategorizeAll } from '../services/categorizer.js';
import { summarizeWithExternalLLM } from '../services/summarizer.js';
import { parseEml, parseJsonEmails, parseMbox } from '../services/importer.js';
import { clearPersistedState, downloadFile, loadPersistedState, savePersistedState } from '../services/storage.js';
import { icons } from './icons.js';
import {
  getColorVars,
  renderCategories,
  renderDigest,
  renderImportSettings,
  renderInbox,
  renderSubscriptions,
  renderUnsubscribeModal,
} from './views.js';

function createInitialState() {
  const saved = loadPersistedState();
  const preferredDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  return {
    theme: saved?.theme || (preferredDark ? 'dark' : 'light'),
    view: 'digest', // digest | inbox | subscriptions | categories | settings
    activeCategory: 'all',
    selectedEmailId: null,
    mobileReadingOpen: false,
    sidebarOpen: false,
    searchQuery: '',
    sortBy: 'newest',
    subFilter: 'active',
    subSort: 'volume',
    selectedSubKeys: new Set(),
    ruleTestInput: { sender: '', subject: '' },
    emailSummaryModes: {},
    summaryCache: new Map(),
    modal: null,
    serverOnline: false,
    emails: Array.isArray(saved?.emails) ? saved.emails : createSampleEmails(),
    categories: Array.isArray(saved?.categories) && saved.categories.length > 0 ? saved.categories : [...DEFAULT_CATEGORIES],
    rules: Array.isArray(saved?.rules) ? saved.rules : [...DEFAULT_RULES],
    subscriptionPrefs: saved?.subscriptionPrefs && typeof saved.subscriptionPrefs === 'object' ? saved.subscriptionPrefs : {},
    completedActions: saved?.completedActions && typeof saved.completedActions === 'object' ? saved.completedActions : {},
    unsubscribeLog: Array.isArray(saved?.unsubscribeLog) ? saved.unsubscribeLog : [],
    settings: { ...DEFAULT_SETTINGS, ...(saved?.settings || {}) },
  };
}

const state = createInitialState();

const els = {
  app: document.getElementById('app'),
  sidebar: document.getElementById('sidebar'),
  backdrop: document.getElementById('sidebar-backdrop'),
  topbar: document.getElementById('topbar'),
  viewRoot: document.getElementById('view-root'),
  modalRoot: document.getElementById('modal-root'),
  toastRoot: document.getElementById('toast-root'),
};

function persist() {
  savePersistedState(state);
}

function showToast(message, actionLabel = null, onAction = null, durationMs = 4500) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.className = 'toast-action';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      onAction();
      toast.remove();
    });
    toast.appendChild(btn);
  }
  els.toastRoot.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 180ms ease';
    setTimeout(() => toast.remove(), 200);
  }, durationMs);
}

function getSubscriptions() {
  return aggregateSubscriptions(state.emails, state.subscriptionPrefs);
}

function getFilteredEmails(subscriptions) {
  const subKeys = new Set(subscriptions.map((s) => s.key));
  const query = state.searchQuery.trim().toLowerCase();

  const filtered = state.emails.filter((email) => {
    if (state.activeCategory === 'archived') {
      if (!email.archived) return false;
    } else if (email.archived) {
      return false;
    }

    if (state.activeCategory === 'unread' && email.read) return false;
    if (state.activeCategory === 'subscriptions' && !subKeys.has(getSenderKey(email))) return false;
    if (
      state.activeCategory !== 'all' &&
      state.activeCategory !== 'unread' &&
      state.activeCategory !== 'subscriptions' &&
      state.activeCategory !== 'archived' &&
      email.categoryId !== state.activeCategory
    ) {
      return false;
    }

    if (query) {
      const hay = `${email.fromName} ${email.fromEmail} ${email.subject} ${email.body}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const priorityRank = { high: 0, normal: 1, low: 2 };
  return [...filtered].sort((a, b) => {
    if (state.sortBy === 'unread' && a.read !== b.read) return a.read ? 1 : -1;
    if (state.sortBy === 'priority') {
      const diff = (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1);
      if (diff !== 0) return diff;
    }
    if (state.sortBy === 'sender') return a.fromName.localeCompare(b.fromName);
    return new Date(b.date) - new Date(a.date);
  });
}

function renderSidebar(subscriptions) {
  const activeEmails = state.emails.filter((e) => !e.archived);
  const unreadCount = activeEmails.filter((e) => !e.read).length;
  const archivedCount = state.emails.filter((e) => e.archived).length;
  const activeSubs = subscriptions.filter((s) => s.status === 'active').length;

  const catNav = state.categories.map((cat) => {
    const count = activeEmails.filter((e) => e.categoryId === cat.id).length;
    const { fg } = getColorVars(cat.colorKey);
    const isActive = state.view === 'inbox' && state.activeCategory === cat.id;
    return `
      <button class="nav-item ${isActive ? 'active' : ''}" data-action="jump-category" data-category-id="${escapeAttr(cat.id)}">
        <span class="cat-dot" style="background:${fg};"></span>
        <span class="nav-label">${escapeHtml(cat.name)}</span>
        <span class="nav-badge">${count}</span>
      </button>`;
  }).join('');

  els.sidebar.innerHTML = `
    <div class="brand">
      <div class="brand-mark">${icons.mail.replace('<svg ', '<svg width="18" height="18" ')}</div>
      <div>
        <div class="brand-name">ClearMail</div>
        <div class="brand-sub">Tidy Inbox &amp; Digest</div>
      </div>
    </div>

    <nav class="nav-group" aria-label="Workspace">
      <div class="nav-group-label">Workspace</div>
      <button class="nav-item ${state.view === 'digest' ? 'active' : ''}" data-action="nav" data-view="digest">
        ${icons.digest}<span class="nav-label">Digest</span>
      </button>
      <button class="nav-item ${state.view === 'inbox' && state.activeCategory === 'all' ? 'active' : ''}" data-action="jump-category" data-category-id="all">
        ${icons.inbox}<span class="nav-label">All Inbox</span>
        ${unreadCount > 0 ? `<span class="nav-badge">${unreadCount}</span>` : ''}
      </button>
      <button class="nav-item ${state.view === 'subscriptions' ? 'active' : ''}" data-action="nav" data-view="subscriptions">
        ${icons.unsub}<span class="nav-label">Subscriptions</span>
        ${activeSubs > 0 ? `<span class="nav-badge warn">${activeSubs}</span>` : ''}
      </button>
      <button class="nav-item ${state.view === 'inbox' && state.activeCategory === 'archived' ? 'active' : ''}" data-action="jump-category" data-category-id="archived">
        ${icons.archive}<span class="nav-label">Archive</span>
        ${archivedCount > 0 ? `<span class="nav-badge">${archivedCount}</span>` : ''}
      </button>
    </nav>

    <nav class="nav-group" aria-label="Categories">
      <div class="nav-group-label">Categories</div>
      ${catNav}
    </nav>

    <nav class="nav-group" aria-label="Configuration">
      <div class="nav-group-label">Manage</div>
      <button class="nav-item ${state.view === 'categories' ? 'active' : ''}" data-action="nav" data-view="categories">
        ${icons.sliders}<span class="nav-label">Rules &amp; Categories</span>
      </button>
      <button class="nav-item ${state.view === 'settings' ? 'active' : ''}" data-action="nav" data-view="settings">
        ${icons.settings}<span class="nav-label">Import &amp; Settings</span>
      </button>
    </nav>

    <div class="sidebar-footer">
      <div class="mode-indicator">
        <span class="status-dot ${state.serverOnline ? '' : 'local'}"></span>
        <span>${state.serverOnline ? 'Live RFC 8058 proxy ready' : 'Local browser mode'}</span>
      </div>
      <div class="sidebar-meta">
        <span>${state.emails.length} emails stored</span>
        <span>Private · Local</span>
      </div>
    </div>
  `;
}

function renderTopbar() {
  const placeholder = state.view === 'subscriptions'
    ? 'Filter subscriptions by sender or domain…'
    : 'Search emails, senders, or topics…';

  // Preserve search focus & cursor across re-renders
  const activeIsSearch = document.activeElement?.id === 'global-search';
  const selStart = activeIsSearch ? document.activeElement.selectionStart : null;

  els.topbar.innerHTML = `
    <button class="menu-btn" data-action="toggle-sidebar" aria-label="Open navigation menu">${icons.menu}</button>
    <div class="search-wrap">
      ${icons.search}
      <input id="global-search" class="search-input" type="search" value="${escapeAttr(state.searchQuery)}" placeholder="${placeholder}" aria-label="Search" />
      <span class="search-kbd">/</span>
    </div>
    <div class="topbar-actions">
      <button class="btn btn-secondary btn-sm hide-mobile" data-action="nav" data-view="settings">
        ${icons.upload} Import
      </button>
      <button class="btn btn-ghost btn-icon" data-action="toggle-theme" title="Toggle theme" aria-label="Toggle light/dark theme">
        ${state.theme === 'dark' ? icons.sun : icons.moon}
      </button>
    </div>
  `;

  if (activeIsSearch) {
    const input = document.getElementById('global-search');
    if (input) {
      input.focus();
      if (selStart != null) input.setSelectionRange(selStart, selStart);
    }
  }
}

function renderModal(subscriptions) {
  if (!state.modal) {
    els.modalRoot.innerHTML = '';
    return;
  }
  if (state.modal.type === 'unsubscribe') {
    const sub = subscriptions.find((s) => s.key === state.modal.senderKey);
    if (!sub) {
      state.modal = null;
      els.modalRoot.innerHTML = '';
      return;
    }
    els.modalRoot.innerHTML = renderUnsubscribeModal(sub, state);
  }
}

function render() {
  document.documentElement.setAttribute('data-theme', state.theme);
  els.app.classList.toggle('sidebar-open', state.sidebarOpen);

  const subscriptions = getSubscriptions();
  const filteredEmails = getFilteredEmails(subscriptions);

  if (state.view === 'inbox' && (!state.selectedEmailId || !filteredEmails.some((e) => e.id === state.selectedEmailId))) {
    state.selectedEmailId = filteredEmails[0]?.id || null;
  }

  renderSidebar(subscriptions);
  renderTopbar();

  els.viewRoot.classList.toggle('no-scroll', state.view === 'inbox');
  switch (state.view) {
    case 'inbox':
      els.viewRoot.innerHTML = renderInbox(state, filteredEmails, subscriptions);
      break;
    case 'subscriptions':
      els.viewRoot.innerHTML = renderSubscriptions(state, subscriptions);
      break;
    case 'categories':
      els.viewRoot.innerHTML = renderCategories(state);
      break;
    case 'settings':
      els.viewRoot.innerHTML = renderImportSettings(state);
      bindDropzone();
      break;
    case 'digest':
    default:
      els.viewRoot.innerHTML = renderDigest(state, subscriptions);
      break;
  }

  renderModal(subscriptions);
}

/* ===========================
   UNSUBSCRIBE EXECUTION
   =========================== */
async function performUnsubscribe(senderKey, archivePast = state.settings.archiveOnUnsubscribe) {
  const subs = getSubscriptions();
  const sub = subs.find((s) => s.key === senderKey);
  if (!sub) return;

  const prevPref = state.subscriptionPrefs[senderKey] || null;
  const previouslyArchivedIds = [];

  let resultMode = 'local-tracked';
  const isDemoDomain = (() => {
    try {
      const h = new URL(sub.httpsUrl || '').hostname.toLowerCase();
      return h.endsWith('.example') || h === 'example.com' || h === 'example.org';
    } catch {
      return false;
    }
  })();

  if (sub.oneClick && sub.httpsUrl && state.serverOnline && !isDemoDomain) {
    try {
      const res = await fetch('/api/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: sub.httpsUrl }),
      });
      const payload = await res.json().catch(() => ({}));
      if (res.ok && payload.ok) {
        resultMode = `rfc8058-http-${payload.status}`;
      } else {
        resultMode = 'rfc8058-fallback-tracked';
        showToast(`Server POST could not complete (${payload.error || `HTTP ${res.status}`}). Tracked locally for filter export.`);
      }
    } catch {
      resultMode = 'rfc8058-fallback-tracked';
    }
  } else if (sub.oneClick) {
    resultMode = isDemoDomain ? 'rfc8058-demo-simulated' : 'rfc8058-simulated';
  }

  state.subscriptionPrefs[senderKey] = {
    status: 'unsubscribed',
    unsubscribedAt: new Date().toISOString(),
    method: sub.method,
    resultMode,
  };

  state.unsubscribeLog.unshift({
    sender: sub.name,
    email: sub.email,
    method: sub.method,
    url: sub.httpsUrl || sub.mailtoUrl || null,
    resultMode,
    at: new Date().toISOString(),
  });

  if (archivePast) {
    for (const em of state.emails) {
      if (getSenderKey(em) === senderKey && !em.archived) {
        em.archived = true;
        em.read = true;
        previouslyArchivedIds.push(em.id);
      }
    }
  }

  state.selectedSubKeys.delete(senderKey);
  state.modal = null;
  persist();
  render();

  showToast(`Unsubscribed from ${sub.name}`, 'Undo', () => {
    if (prevPref) state.subscriptionPrefs[senderKey] = prevPref;
    else delete state.subscriptionPrefs[senderKey];
    for (const id of previouslyArchivedIds) {
      const em = state.emails.find((e) => e.id === id);
      if (em) em.archived = false;
    }
    state.unsubscribeLog.shift();
    persist();
    render();
  });
}

async function handleImportFiles(fileList) {
  if (!fileList || fileList.length === 0) return;
  let importedCount = 0;

  for (const file of fileList) {
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      let parsed = [];
      if (lower.endsWith('.json')) {
        parsed = parseJsonEmails(text, state.rules, state.categories);
      } else if (lower.endsWith('.mbox')) {
        parsed = parseMbox(text, state.rules, state.categories);
      } else {
        parsed = [parseEml(text, state.rules, state.categories)];
      }
      if (parsed.length > 0) {
        state.emails = [...parsed, ...state.emails];
        importedCount += parsed.length;
      }
    } catch {
      showToast(`Could not parse ${file.name}. Check file format.`);
    }
  }

  if (importedCount > 0) {
    state.summaryCache.clear();
    persist();
    showToast(`Imported ${importedCount} email${importedCount === 1 ? '' : 's'} — categorized & summarized.`);
    state.view = 'inbox';
    state.activeCategory = 'all';
    render();
  }
}

function bindDropzone() {
  const dz = document.getElementById('import-dropzone');
  const input = document.getElementById('import-file-input');
  if (!dz || !input) return;

  input.addEventListener('change', (e) => handleImportFiles(e.target.files));
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('dragover');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    handleImportFiles(e.dataTransfer?.files);
  });
}

/* ===========================
   EVENT DELEGATION
   =========================== */
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) {
    if (e.target === els.backdrop) {
      state.sidebarOpen = false;
      els.app.classList.remove('sidebar-open');
    }
    return;
  }

  const action = target.dataset.action;

  switch (action) {
    case 'toggle-sidebar':
      state.sidebarOpen = !state.sidebarOpen;
      els.app.classList.toggle('sidebar-open', state.sidebarOpen);
      break;
    case 'toggle-theme':
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      persist();
      render();
      break;
    case 'nav':
      state.view = target.dataset.view;
      state.sidebarOpen = false;
      state.mobileReadingOpen = false;
      els.viewRoot.scrollTop = 0;
      render();
      break;
    case 'jump-category':
      state.view = 'inbox';
      state.activeCategory = target.dataset.categoryId || 'all';
      state.sidebarOpen = false;
      state.mobileReadingOpen = false;
      els.viewRoot.scrollTop = 0;
      render();
      break;
    case 'filter-category':
      state.activeCategory = target.dataset.categoryId || 'all';
      state.mobileReadingOpen = false;
      render();
      break;
    case 'select-email': {
      const id = target.dataset.emailId;
      state.selectedEmailId = id;
      state.mobileReadingOpen = true;
      const email = state.emails.find((em) => em.id === id);
      if (email && !email.read) {
        email.read = true;
        persist();
      }
      render();
      break;
    }
    case 'open-email': {
      const id = target.dataset.emailId;
      state.view = 'inbox';
      state.activeCategory = 'all';
      state.selectedEmailId = id;
      state.mobileReadingOpen = true;
      const email = state.emails.find((em) => em.id === id);
      if (email) {
        email.read = true;
        persist();
      }
      render();
      break;
    }
    case 'close-reading':
      state.mobileReadingOpen = false;
      render();
      break;
    case 'toggle-list-summary':
      state.settings.showSummaryInList = !state.settings.showSummaryInList;
      persist();
      render();
      break;
    case 'mark-all-read': {
      const visible = getFilteredEmails(getSubscriptions());
      for (const em of visible) em.read = true;
      persist();
      showToast(`Marked ${visible.length} emails as read.`);
      render();
      break;
    }
    case 'toggle-star': {
      const email = state.emails.find((em) => em.id === target.dataset.emailId);
      if (email) {
        email.starred = !email.starred;
        persist();
        render();
      }
      break;
    }
    case 'toggle-read': {
      const email = state.emails.find((em) => em.id === target.dataset.emailId);
      if (email) {
        email.read = !email.read;
        persist();
        render();
      }
      break;
    }
    case 'toggle-archive': {
      const email = state.emails.find((em) => em.id === target.dataset.emailId);
      if (email) {
        email.archived = !email.archived;
        state.mobileReadingOpen = false;
        persist();
        showToast(email.archived ? 'Email archived.' : 'Moved back to inbox.', 'Undo', () => {
          email.archived = !email.archived;
          persist();
          render();
        });
        render();
      }
      break;
    }
    case 'create-sender-rule': {
      const email = state.emails.find((em) => em.id === target.dataset.emailId);
      if (email) {
        state.rules.unshift({
          id: `r-${Date.now()}`,
          label: `Always route ${email.fromName}`,
          field: 'sender',
          pattern: email.fromEmail.toLowerCase(),
          categoryId: email.categoryId,
          enabled: true,
        });
        const res = recategorizeAll(state.emails, state.rules, state.categories, false);
        state.emails = res.emails;
        persist();
        showToast(`Rule created for ${email.fromEmail}.`);
        render();
      }
      break;
    }
    case 'llm-resummarize': {
      const email = state.emails.find((em) => em.id === target.dataset.emailId);
      if (!email) break;
      showToast('Refreshing summary with configured AI endpoint…');
      summarizeWithExternalLLM(email, {
        apiBaseUrl: state.settings.llmBaseUrl,
        apiKey: state.settings.llmApiKey,
        model: state.settings.llmModel,
      })
        .then((res) => {
          const mode = state.emailSummaryModes[email.id] || state.settings.summaryMode || 'balanced';
          state.summaryCache.set(`${email.id}:${mode}`, res);
          showToast('AI summary updated.');
          render();
        })
        .catch((err) => showToast(`AI summary failed: ${err.message}`));
      break;
    }
    case 'prompt-unsubscribe':
      state.modal = { type: 'unsubscribe', senderKey: target.dataset.senderKey };
      renderModal(getSubscriptions());
      break;
    case 'close-modal':
      state.modal = null;
      els.modalRoot.innerHTML = '';
      break;
    case 'close-modal-backdrop':
      if (e.target === target) {
        state.modal = null;
        els.modalRoot.innerHTML = '';
      }
      break;
    case 'confirm-unsubscribe': {
      const archivePast = Boolean(document.getElementById('modal-archive-past')?.checked);
      performUnsubscribe(target.dataset.senderKey, archivePast);
      break;
    }
    case 'set-sub-status': {
      const key = target.dataset.senderKey;
      const status = target.dataset.status;
      state.subscriptionPrefs[key] = {
        ...(state.subscriptionPrefs[key] || {}),
        status,
      };
      persist();
      showToast(`Subscription marked as ${status}.`);
      render();
      break;
    }
    case 'view-sender-emails': {
      const key = target.dataset.senderKey;
      state.view = 'inbox';
      state.activeCategory = 'all';
      state.searchQuery = key;
      render();
      break;
    }
    case 'sub-filter':
      state.subFilter = target.dataset.value;
      render();
      break;
    case 'bulk-unsubscribe': {
      const keys = [...state.selectedSubKeys];
      for (const k of keys) {
        awaitLikeBulkUnsub(k);
      }
      state.selectedSubKeys.clear();
      persist();
      showToast(`Unsubscribed from ${keys.length} sender${keys.length === 1 ? '' : 's'}.`);
      render();
      break;
    }
    case 'bulk-sub-status': {
      const status = target.dataset.status;
      const count = state.selectedSubKeys.size;
      for (const k of state.selectedSubKeys) {
        state.subscriptionPrefs[k] = { ...(state.subscriptionPrefs[k] || {}), status };
      }
      state.selectedSubKeys.clear();
      persist();
      showToast(`Updated ${count} sender${count === 1 ? '' : 's'} to ${status}.`);
      render();
      break;
    }
    case 'clear-sub-selection':
      state.selectedSubKeys.clear();
      render();
      break;
    case 'delete-category': {
      const id = target.dataset.categoryId;
      state.categories = state.categories.filter((c) => c.id !== id);
      for (const em of state.emails) {
        if (em.categoryId === id) em.categoryId = 'notifications';
      }
      persist();
      showToast('Category deleted.');
      render();
      break;
    }
    case 'delete-rule':
      state.rules = state.rules.filter((r) => r.id !== target.dataset.ruleId);
      persist();
      showToast('Rule removed.');
      render();
      break;
    case 'rerun-rules': {
      const result = recategorizeAll(state.emails, state.rules, state.categories, false);
      state.emails = result.emails;
      state.summaryCache.clear();
      persist();
      showToast(`Re-ran rules across inbox (${result.changed} updated).`);
      render();
      break;
    }
    case 'export-gmail-xml': {
      const xml = generateGmailFilterXml({
        subscriptions: getSubscriptions(),
        rules: state.rules,
        categories: state.categories,
      });
      downloadFile('clearmail-gmail-filters.xml', xml, 'application/xml;charset=utf-8');
      showToast('Exported Gmail Filter XML.');
      break;
    }
    case 'export-unsub-log': {
      const json = JSON.stringify(state.unsubscribeLog, null, 2);
      downloadFile('clearmail-unsubscribe-log.json', json, 'application/json;charset=utf-8');
      showToast('Exported unsubscribe log.');
      break;
    }
    case 'export-data-json': {
      const json = JSON.stringify({
        exportedAt: new Date().toISOString(),
        emails: state.emails,
        categories: state.categories,
        rules: state.rules,
        subscriptionPrefs: state.subscriptionPrefs,
      }, null, 2);
      downloadFile('clearmail-export.json', json, 'application/json;charset=utf-8');
      showToast('Exported ClearMail JSON backup.');
      break;
    }
    case 'reset-demo':
      clearPersistedState();
      state.emails = createSampleEmails();
      state.categories = [...DEFAULT_CATEGORIES];
      state.rules = [...DEFAULT_RULES];
      state.subscriptionPrefs = {};
      state.completedActions = {};
      state.unsubscribeLog = [];
      state.summaryCache.clear();
      state.selectedSubKeys.clear();
      persist();
      showToast('Sample inbox restored.');
      render();
      break;
    case 'clear-all-emails':
      state.emails = [];
      state.selectedEmailId = null;
      state.summaryCache.clear();
      state.selectedSubKeys.clear();
      persist();
      showToast('Inbox cleared. Import .eml/.mbox files anytime.');
      render();
      break;
    default:
      break;
  }
});

function awaitLikeBulkUnsub(senderKey) {
  state.subscriptionPrefs[senderKey] = {
    status: 'unsubscribed',
    unsubscribedAt: new Date().toISOString(),
    method: 'bulk',
  };
  if (state.settings.archiveOnUnsubscribe) {
    for (const em of state.emails) {
      if (getSenderKey(em) === senderKey) {
        em.archived = true;
        em.read = true;
      }
    }
  }
}

document.addEventListener('change', (e) => {
  const t = e.target;
  const action = t.dataset?.action;
  if (!action) return;

  switch (action) {
    case 'toggle-task': {
      const taskId = t.dataset.taskId;
      state.completedActions[taskId] = t.checked;
      persist();
      render();
      break;
    }
    case 'sort-change':
      state.sortBy = t.value;
      render();
      break;
    case 'sub-sort':
      state.subSort = t.value;
      render();
      break;
    case 'recategorize-email': {
      const email = state.emails.find((em) => em.id === t.dataset.emailId);
      if (email) {
        email.categoryId = t.value;
        email.manualCategory = true;
        persist();
        const cat = state.categories.find((c) => c.id === t.value);
        showToast(`Moved to ${cat?.name || t.value}.`);
        render();
      }
      break;
    }
    case 'email-summary-mode': {
      state.emailSummaryModes[t.dataset.emailId] = t.value;
      render();
      break;
    }
    case 'toggle-sub-select': {
      const key = t.dataset.senderKey;
      if (t.checked) state.selectedSubKeys.add(key);
      else state.selectedSubKeys.delete(key);
      render();
      break;
    }
    case 'toggle-sub-select-all': {
      const subs = getSubscriptions().filter((s) => {
        if (state.subFilter === 'active') return s.status === 'active';
        if (state.subFilter === 'high-volume') return s.status === 'active' && s.isHighVolume;
        if (state.subFilter === 'ignored') return s.status === 'active' && s.isIgnored;
        if (state.subFilter === 'muted') return s.status === 'muted';
        if (state.subFilter === 'unsubscribed') return s.status === 'unsubscribed';
        if (state.subFilter === 'kept') return s.status === 'kept';
        return true;
      });
      if (t.checked) subs.forEach((s) => state.selectedSubKeys.add(s.key));
      else subs.forEach((s) => state.selectedSubKeys.delete(s.key));
      render();
      break;
    }
    case 'toggle-rule': {
      const rule = state.rules.find((r) => r.id === t.dataset.ruleId);
      if (rule) {
        rule.enabled = t.checked;
        persist();
        render();
      }
      break;
    }
    default:
      break;
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'global-search') {
    state.searchQuery = e.target.value;
    render();
  } else if (e.target.dataset?.action === 'rule-test-change') {
    const sender = document.getElementById('rule-test-sender')?.value || '';
    const subject = document.getElementById('rule-test-subject')?.value || '';
    const activeId = e.target.id;
    const pos = e.target.selectionStart;
    state.ruleTestInput = { sender, subject };
    render();
    const restored = document.getElementById(activeId);
    if (restored) {
      restored.focus();
      if (pos != null) restored.setSelectionRange(pos, pos);
    }
  }
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  const fd = new FormData(form);
  const kind = form.dataset.form;

  if (kind === 'add-category') {
    const name = String(fd.get('name') || '').trim();
    if (!name) return;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `cat-${Date.now()}`;
    if (state.categories.some((c) => c.id === id)) {
      showToast('A category with that name already exists.');
      return;
    }
    state.categories.push({ id, name, colorKey: String(fd.get('colorKey') || 'work'), system: false, description: 'Custom category' });
    persist();
    showToast(`Added category "${name}".`);
    render();
  } else if (kind === 'add-rule') {
    const pattern = String(fd.get('pattern') || '').trim();
    if (!pattern) return;
    state.rules.unshift({
      id: `r-${Date.now()}`,
      label: String(fd.get('label') || '').trim() || `Match "${pattern}"`,
      field: String(fd.get('field') || 'sender'),
      pattern,
      categoryId: String(fd.get('categoryId') || state.categories[0].id),
      enabled: true,
    });
    persist();
    showToast('Rule added. Click "Re-run Rules on Inbox" to apply.');
    render();
  } else if (kind === 'save-settings') {
    state.settings = {
      ...state.settings,
      summaryMode: String(fd.get('summaryMode') || 'balanced'),
      archiveOnUnsubscribe: fd.has('archiveOnUnsubscribe'),
      llmEnabled: fd.has('llmEnabled'),
      llmBaseUrl: String(fd.get('llmBaseUrl') || '').trim() || 'https://api.openai.com/v1',
      llmModel: String(fd.get('llmModel') || '').trim() || 'gpt-4o-mini',
      llmApiKey: String(fd.get('llmApiKey') || '').trim(),
    };
    state.summaryCache.clear();
    persist();
    showToast('Settings saved locally.');
    render();
  }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (e.key === 'Escape') {
    if (state.modal) {
      state.modal = null;
      els.modalRoot.innerHTML = '';
    } else if (state.sidebarOpen) {
      state.sidebarOpen = false;
      els.app.classList.remove('sidebar-open');
    }
    return;
  }

  if (e.key === '/' && !typing) {
    e.preventDefault();
    document.getElementById('global-search')?.focus();
    return;
  }

  if (typing || state.view !== 'inbox') return;

  const list = getFilteredEmails(getSubscriptions());
  if (list.length === 0) return;
  const idx = list.findIndex((em) => em.id === state.selectedEmailId);

  if (e.key === 'j') {
    const next = list[Math.min(list.length - 1, idx + 1)];
    if (next) {
      state.selectedEmailId = next.id;
      next.read = true;
      persist();
      render();
    }
  } else if (e.key === 'k') {
    const prev = list[Math.max(0, idx - 1)];
    if (prev) {
      state.selectedEmailId = prev.id;
      prev.read = true;
      persist();
      render();
    }
  } else if (e.key === 'e' && idx >= 0) {
    list[idx].archived = true;
    persist();
    showToast('Archived email.');
    render();
  } else if (e.key === 'u' && idx >= 0) {
    state.modal = { type: 'unsubscribe', senderKey: getSenderKey(list[idx]) };
    renderModal(getSubscriptions());
  }
});

// Probe optional local server health endpoint to enable live RFC 8058 POST proxying
async function probeServer() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data?.ok) {
        state.serverOnline = true;
        render();
      }
    }
  } catch {
    state.serverOnline = false;
  }
}

render();
probeServer();
