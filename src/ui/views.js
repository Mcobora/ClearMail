/**
 * Pure HTML template renderers for all ClearMail views.
 * Every untrusted string is escaped via escapeHtml/escapeAttr.
 */

import { CATEGORY_PALETTE } from '../data/defaults.js';
import { escapeAttr, escapeHtml, getInitials, hashColorIndex, sanitizeUrl } from '../services/escape.js';
import { detectEmailSubscription, getSenderKey } from '../services/subscription.js';
import { categorizeEmail } from '../services/categorizer.js';
import { summarizeCategoryGroup, summarizeEmail } from '../services/summarizer.js';
import { icons } from './icons.js';

export function getColorVars(colorKey) {
  const found = CATEGORY_PALETTE.find((c) => c.key === colorKey) || CATEGORY_PALETTE[0];
  return { fg: found.fg, bg: found.bg };
}

export function formatRelativeTime(isoDate) {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'Now';
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function renderAvatar(name, sizeClass = '') {
  const idx = hashColorIndex(name, CATEGORY_PALETTE.length);
  const swatch = CATEGORY_PALETTE[idx];
  return `<div class="avatar ${sizeClass}" style="background:${swatch.bg};color:${swatch.fg};">${escapeHtml(getInitials(name))}</div>`;
}

export function renderCategoryChip(category) {
  if (!category) return '';
  const { fg, bg } = getColorVars(category.colorKey);
  return `<span class="chip chip-cat" style="background:${bg};color:${fg};">${escapeHtml(category.name)}</span>`;
}

function renderMethodBadge(sub) {
  if (sub.oneClick) return `<span class="method-badge oneclick">${icons.bolt} One-Click</span>`;
  if (sub.method === 'link') return `<span class="method-badge link">${escapeHtml(sub.label || 'Link')}</span>`;
  if (sub.method === 'mailto') return `<span class="method-badge mailto">Mailto</span>`;
  return `<span class="method-badge">Manual</span>`;
}

function getSummaryForEmail(state, email, modeOverride) {
  const mode = modeOverride || state.settings.summaryMode || 'balanced';
  const cacheKey = `${email.id}:${mode}`;
  if (state.summaryCache.has(cacheKey)) return state.summaryCache.get(cacheKey);
  const result = summarizeEmail(email, mode);
  state.summaryCache.set(cacheKey, result);
  return result;
}

/* ===========================
   DIGEST VIEW
   =========================== */
export function renderDigest(state, subscriptions) {
  const activeEmails = state.emails.filter((e) => !e.archived);
  const unreadEmails = activeEmails.filter((e) => !e.read);
  const activeSubs = subscriptions.filter((s) => s.status === 'active');
  const unsubbed = subscriptions.filter((s) => s.status === 'unsubscribed');
  const weeklyCut = unsubbed.reduce((acc, s) => acc + s.weeklyRate, 0);

  let totalTimeSavedSec = 0;
  const allActions = [];
  for (const email of activeEmails) {
    const sum = getSummaryForEmail(state, email);
    totalTimeSavedSec += sum.timeSavedSec;
    for (const act of sum.actions) {
      allActions.push(act);
    }
  }
  const minsSaved = Math.max(1, Math.round(totalTimeSavedSec / 60));

  const noisySubs = activeSubs
    .filter((s) => s.isHighVolume || s.isIgnored)
    .slice(0, 5);

  const catCards = state.categories.map((cat) => {
    const catEmails = activeEmails.filter((e) => e.categoryId === cat.id);
    if (catEmails.length === 0) return '';
    const rollup = summarizeCategoryGroup(cat, catEmails);
    const { fg } = getColorVars(cat.colorKey);
    return `
      <button class="digest-cat-row" data-action="jump-category" data-category-id="${escapeAttr(cat.id)}">
        <div class="digest-cat-top">
          <div class="digest-cat-title">
            <span class="cat-dot" style="background:${fg};"></span>
            <span>${escapeHtml(cat.name)}</span>
          </div>
          <span class="digest-cat-count">${rollup.unreadCount} unread / ${catEmails.length}</span>
        </div>
        <p class="digest-cat-summary">${escapeHtml(rollup.text)}</p>
        <div class="digest-cat-footer">
          <span>Top senders: ${escapeHtml(rollup.highlights.join(', '))}</span>
          <span>${rollup.actionCount > 0 ? `${rollup.actionCount} action item${rollup.actionCount === 1 ? '' : 's'}` : 'Open category →'}</span>
        </div>
      </button>`;
  }).filter(Boolean).join('');

  const actionRows = allActions.length > 0
    ? allActions.slice(0, 6).map((act) => {
        const done = Boolean(state.completedActions[act.id]);
        return `
          <li class="action-item ${done ? 'done' : ''}">
            <input type="checkbox" class="checkbox" data-action="toggle-task" data-task-id="${escapeAttr(act.id)}" ${done ? 'checked' : ''} aria-label="Mark action item done" />
            <div class="action-body">
              <div class="action-text">${escapeHtml(act.text)}</div>
              <div class="action-meta">${escapeHtml(act.sender)}${act.due ? ` · <strong>${escapeHtml(act.due)}</strong>` : ''}</div>
            </div>
            <button class="btn btn-ghost btn-sm" data-action="open-email" data-email-id="${escapeAttr(act.emailId)}">View</button>
          </li>`;
      }).join('')
    : `<div class="empty-state" style="padding:28px 16px;"><p style="margin:0;">No urgent deadlines or follow-ups detected.</p></div>`;

  const noisyRows = noisySubs.length > 0
    ? noisySubs.map((sub) => `
        <div class="noisy-row">
          ${renderAvatar(sub.name, 'avatar-sm')}
          <div class="noisy-info">
            <div class="noisy-name">${escapeHtml(sub.name)}</div>
            <div class="noisy-meta">~${sub.weeklyRate}/wk · ${sub.readRate}% read</div>
          </div>
          <button class="btn btn-danger-soft btn-sm" data-action="prompt-unsubscribe" data-sender-key="${escapeAttr(sub.key)}">Unsubscribe</button>
        </div>`).join('')
    : `<div class="empty-state" style="padding:24px 16px;"><p style="margin:0;">Inbox subscriptions look tidy right now.</p></div>`;

  return `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Morning Digest</h1>
          <p class="page-subtitle">Your inbox grouped, summarized, and scanned for noisy subscriptions.</p>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-secondary" data-action="nav" data-view="subscriptions">
            ${icons.unsub} Manage Subscriptions (${activeSubs.length})
          </button>
          <button class="btn btn-primary" data-action="nav" data-view="inbox">
            ${icons.inbox} Open Categorized Inbox
          </button>
        </div>
      </div>

      <section class="digest-stats" aria-label="Inbox overview metrics">
        <div class="stat-block">
          <span class="stat-label">Unread messages</span>
          <span class="stat-value">${unreadEmails.length}</span>
          <span class="stat-note">of ${activeEmails.length} active emails</span>
        </div>
        <div class="stat-block">
          <span class="stat-label">Active subscriptions</span>
          <span class="stat-value">${activeSubs.length}</span>
          <span class="stat-note">${noisySubs.length} high-volume or unread</span>
        </div>
        <div class="stat-block">
          <span class="stat-label">Reading time saved</span>
          <span class="stat-value">${minsSaved}m</span>
          <span class="stat-note">via ${escapeHtml(state.settings.summaryMode)} summaries</span>
        </div>
        <div class="stat-block">
          <span class="stat-label">Weekly noise cut</span>
          <span class="stat-value">${weeklyCut > 0 ? weeklyCut.toFixed(0) : '0'}</span>
          <span class="stat-note">${unsubbed.length} sender${unsubbed.length === 1 ? '' : 's'} unsubscribed</span>
        </div>
      </section>

      <div class="digest-grid">
        <section>
          <div class="section-heading">
            <h2>Category summaries</h2>
            <button class="btn btn-ghost btn-sm" data-action="nav" data-view="categories">Edit rules</button>
          </div>
          <div class="digest-category-list">
            ${catCards || `<div class="surface empty-state"><h3>Inbox is empty</h3><p>Import .eml/.mbox files or reset the sample inbox in Settings.</p></div>`}
          </div>
        </section>

        <aside class="digest-side-stack">
          <section class="surface">
            <div class="card-header">
              <h2>Action items</h2>
              <span class="nav-badge">${allActions.filter((a) => !state.completedActions[a.id]).length} open</span>
            </div>
            <ul class="action-list">${actionRows}</ul>
          </section>

          <section class="surface">
            <div class="card-header">
              <h2>Noisiest subscriptions</h2>
              <button class="btn btn-ghost btn-sm" data-action="nav" data-view="subscriptions">See all</button>
            </div>
            <div class="noisy-list">${noisyRows}</div>
          </section>
        </aside>
      </div>
    </div>
  `;
}

/* ===========================
   INBOX VIEW (2-PANE)
   =========================== */
export function renderInbox(state, filteredEmails, subscriptions) {
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const subMap = new Map(subscriptions.map((s) => [s.key, s]));
  const selectedEmail = filteredEmails.find((e) => e.id === state.selectedEmailId)
    || filteredEmails[0]
    || null;

  const filterChips = [
    `<button class="chip-filter ${state.activeCategory === 'all' ? 'active' : ''}" data-action="filter-category" data-category-id="all">All</button>`,
    `<button class="chip-filter ${state.activeCategory === 'unread' ? 'active' : ''}" data-action="filter-category" data-category-id="unread">Unread</button>`,
    `<button class="chip-filter ${state.activeCategory === 'subscriptions' ? 'active' : ''}" data-action="filter-category" data-category-id="subscriptions">Subscribed</button>`,
    ...state.categories.map((cat) => `
      <button class="chip-filter ${state.activeCategory === cat.id ? 'active' : ''}" data-action="filter-category" data-category-id="${escapeAttr(cat.id)}">${escapeHtml(cat.name)}</button>
    `),
  ].join('');

  const listItems = filteredEmails.length > 0
    ? filteredEmails.map((email) => {
        const cat = catMap.get(email.categoryId);
        const subInfo = subMap.get(getSenderKey(email));
        const isSelected = selectedEmail && email.id === selectedEmail.id;
        const summary = state.settings.showSummaryInList ? getSummaryForEmail(state, email, 'short') : null;
        const preview = summary ? summary.tldr : String(email.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        return `
          <button class="email-row ${email.read ? '' : 'unread'} ${isSelected ? 'selected' : ''}" data-action="select-email" data-email-id="${escapeAttr(email.id)}">
            <div class="email-row-top">
              <div class="email-sender-wrap">
                ${email.read ? '' : '<span class="unread-dot" aria-label="Unread"></span>'}
                <span class="email-sender">${escapeHtml(email.fromName)}</span>
              </div>
              <span class="email-time">${escapeHtml(formatRelativeTime(email.date))}</span>
            </div>
            <div class="email-subject">${escapeHtml(email.subject)}</div>
            <div class="email-preview ${state.settings.showSummaryInList ? 'summary-mode' : ''}">${escapeHtml(preview)}</div>
            <div class="email-row-meta">
              ${renderCategoryChip(cat)}
              ${subInfo ? `<span class="sub-pill">${subInfo.status === 'unsubscribed' ? 'Unsubscribed' : 'Subscription'}</span>` : ''}
              ${email.starred ? `<span style="color:var(--warning);display:inline-flex;">${icons.starFilled.replace('<svg ', '<svg width="12" height="12" ')}</span>` : ''}
            </div>
          </button>`;
      }).join('')
    : `<div class="empty-state">${icons.inbox}<h3>No matching emails</h3><p>Try clearing your search or switching category filters.</p></div>`;

  const readingHtml = selectedEmail
    ? renderReadingPane(state, selectedEmail, catMap, subMap)
    : `<div class="empty-state" style="height:100%;">${icons.mailOpen}<h3>Select an email</h3><p>Choose a message from the list to view its summary, category, and subscription controls.</p></div>`;

  return `
    <div class="inbox-layout ${state.mobileReadingOpen ? 'reading-open' : ''}">
      <section class="inbox-list-pane" aria-label="Email list">
        <div class="inbox-toolbar">
          <div class="inbox-toolbar-top">
            <div class="inbox-title">
              <span>${state.activeCategory === 'archived' ? 'Archive' : 'Inbox'}</span>
              <span class="nav-badge">${filteredEmails.length}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button class="btn btn-ghost btn-sm" data-action="mark-all-read" title="Mark visible emails read">${icons.check} Read all</button>
            </div>
          </div>
          <div class="filter-strip">${filterChips}</div>
          <div class="inbox-controls-row">
            <select class="inline-select" data-action="sort-change" aria-label="Sort emails">
              <option value="newest" ${state.sortBy === 'newest' ? 'selected' : ''}>Sort: Newest</option>
              <option value="unread" ${state.sortBy === 'unread' ? 'selected' : ''}>Sort: Unread first</option>
              <option value="priority" ${state.sortBy === 'priority' ? 'selected' : ''}>Sort: Priority</option>
              <option value="sender" ${state.sortBy === 'sender' ? 'selected' : ''}>Sort: Sender A–Z</option>
            </select>
            <button class="toggle-link" data-action="toggle-list-summary">
              ${icons.sparkles.replace('<svg ', '<svg width="13" height="13" ')}
              ${state.settings.showSummaryInList ? 'Summary preview' : 'Snippet preview'}
            </button>
          </div>
        </div>
        <div class="email-list">${listItems}</div>
      </section>

      <section class="reading-pane" aria-label="Email reader">
        ${readingHtml}
      </section>
    </div>
  `;
}

function renderReadingPane(state, email, catMap, subMap) {
  const mode = state.emailSummaryModes[email.id] || state.settings.summaryMode || 'balanced';
  const summary = getSummaryForEmail(state, email, mode);
  const detectedSub = detectEmailSubscription(email);
  const subGroup = subMap.get(getSenderKey(email));
  const fullDate = new Date(email.date).toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });

  const catOptions = state.categories.map((cat) =>
    `<option value="${escapeAttr(cat.id)}" ${email.categoryId === cat.id ? 'selected' : ''}>${escapeHtml(cat.name)}</option>`
  ).join('');

  const subBanner = subGroup || detectedSub.isSubscription
    ? `
      <div class="sub-banner">
        <div class="sub-banner-info">
          ${renderMethodBadge(subGroup || detectedSub)}
          <span>
            ${subGroup?.status === 'unsubscribed'
              ? `You unsubscribed from <strong>${escapeHtml(email.fromName)}</strong>.`
              : subGroup?.status === 'muted'
                ? `<strong>${escapeHtml(email.fromName)}</strong> is muted.`
                : `Subscription detected · ~${subGroup?.weeklyRate ?? 1}/wk (${subGroup?.readRate ?? (email.read ? 100 : 0)}% read)`}
          </span>
        </div>
        <div class="sub-banner-actions">
          ${subGroup?.status === 'unsubscribed'
            ? `<button class="btn btn-secondary btn-sm" data-action="set-sub-status" data-sender-key="${escapeAttr(getSenderKey(email))}" data-status="active">Restore</button>`
            : `<button class="btn btn-danger-soft btn-sm" data-action="prompt-unsubscribe" data-sender-key="${escapeAttr(getSenderKey(email))}">${icons.unsub} Unsubscribe</button>`}
        </div>
      </div>`
    : '';

  const bulletsHtml = mode !== 'short' && summary.bullets.length > 0
    ? `<ul class="summary-bullets">${summary.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
    : '';

  const actionsHtml = summary.actions.length > 0
    ? `
      <div class="summary-actions-box">
        <div class="summary-actions-title">Extracted action items</div>
        ${summary.actions.map((a) => `<div style="font-size:13px;color:var(--text-primary);">• ${escapeHtml(a.text)}${a.due ? ` <span class="method-badge">${escapeHtml(a.due)}</span>` : ''}</div>`).join('')}
      </div>`
    : '';

  const safeBody = escapeHtml(email.body || '').replace(/\n/g, '<br />');
  const headersRows = Object.entries(email.headers || {}).map(([k, v]) => `
    <tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>
  `).join('');

  return `
    <div class="reading-toolbar">
      <div class="reading-toolbar-group">
        <button class="btn btn-ghost btn-sm back-to-list-btn" data-action="close-reading">${icons.back} Back</button>
        <select class="select" style="height:30px;width:auto;min-width:150px;font-size:12.5px;" data-action="recategorize-email" data-email-id="${escapeAttr(email.id)}" aria-label="Change email category">
          ${catOptions}
        </select>
        <button class="btn btn-ghost btn-sm" data-action="create-sender-rule" data-email-id="${escapeAttr(email.id)}" title="Always assign this sender to this category">Always rule</button>
      </div>
      <div class="reading-toolbar-group">
        <button class="btn btn-ghost btn-icon btn-sm" data-action="toggle-star" data-email-id="${escapeAttr(email.id)}" title="Star message" aria-label="Star message" style="${email.starred ? 'color:var(--warning);' : ''}">
          ${email.starred ? icons.starFilled : icons.star}
        </button>
        <button class="btn btn-ghost btn-icon btn-sm" data-action="toggle-read" data-email-id="${escapeAttr(email.id)}" title="${email.read ? 'Mark unread' : 'Mark read'}" aria-label="Toggle read status">
          ${icons.mailOpen}
        </button>
        <button class="btn btn-ghost btn-icon btn-sm" data-action="toggle-archive" data-email-id="${escapeAttr(email.id)}" title="${email.archived ? 'Move to inbox' : 'Archive'}" aria-label="Archive email">
          ${icons.archive}
        </button>
      </div>
    </div>

    <article class="reading-content">
      <h1 class="reading-subject">${escapeHtml(email.subject)}</h1>

      <div class="reading-sender-row">
        <div class="reading-sender-info">
          ${renderAvatar(email.fromName)}
          <div>
            <div class="reading-sender-name">${escapeHtml(email.fromName)}</div>
            <div class="reading-sender-email">&lt;${escapeHtml(email.fromEmail)}&gt; to ${escapeHtml(email.toEmail)}</div>
          </div>
        </div>
        <span class="reading-date">${escapeHtml(fullDate)}</span>
      </div>

      ${subBanner}

      <section class="summary-panel" aria-label="Email summary">
        <div class="summary-header">
          <span class="summary-label">${icons.sparkles.replace('<svg ', '<svg width="14" height="14" ')} Summary · ${escapeHtml(summary.intent)}</span>
          <div class="summary-controls">
            <select class="inline-select" data-action="email-summary-mode" data-email-id="${escapeAttr(email.id)}" aria-label="Summary length">
              <option value="short" ${mode === 'short' ? 'selected' : ''}>Short</option>
              <option value="balanced" ${mode === 'balanced' ? 'selected' : ''}>Balanced</option>
              <option value="detailed" ${mode === 'detailed' ? 'selected' : ''}>Detailed</option>
            </select>
            ${state.settings.llmEnabled && state.settings.llmApiKey
              ? `<button class="btn btn-secondary btn-sm" data-action="llm-resummarize" data-email-id="${escapeAttr(email.id)}">${icons.refresh} AI Refresh</button>`
              : ''}
          </div>
        </div>
        <p class="summary-tldr">${escapeHtml(summary.tldr)}</p>
        ${bulletsHtml}
        ${actionsHtml}
        <div class="summary-meta-bar">
          <span>${summary.originalWords} words → ${summary.summaryWords} words</span>
          <span>~${summary.timeSavedSec}s saved</span>
          <span>Engine: ${escapeHtml(summary.engine)}</span>
        </div>
      </section>

      <div class="email-body">${safeBody}</div>

      <details class="headers-drawer">
        <summary>Inspection &amp; RFC Subscription Headers</summary>
        <table class="headers-table">
          <tbody>
            <tr><td>Detected subscription</td><td>${detectedSub.isSubscription ? `Yes (${escapeHtml(detectedSub.source)})` : 'No'}</td></tr>
            <tr><td>One-click RFC 8058</td><td>${detectedSub.oneClick ? 'Supported' : 'Not advertised'}</td></tr>
            <tr><td>Unsubscribe URL</td><td>${detectedSub.httpsUrl ? escapeHtml(detectedSub.httpsUrl) : 'None'}</td></tr>
            <tr><td>Unsubscribe mailto</td><td>${detectedSub.mailtoUrl ? escapeHtml(detectedSub.mailtoUrl) : 'None'}</td></tr>
            ${headersRows || '<tr><td>Raw headers</td><td>No extra headers present</td></tr>'}
          </tbody>
        </table>
      </details>
    </article>
  `;
}

/* ===========================
   SUBSCRIPTIONS VIEW
   =========================== */
export function renderSubscriptions(state, subscriptions) {
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const query = state.searchQuery.trim().toLowerCase();

  let list = subscriptions.filter((sub) => {
    if (query) {
      const hay = `${sub.name} ${sub.email} ${sub.domain}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    switch (state.subFilter) {
      case 'active': return sub.status === 'active';
      case 'high-volume': return sub.status === 'active' && sub.isHighVolume;
      case 'ignored': return sub.status === 'active' && sub.isIgnored;
      case 'muted': return sub.status === 'muted';
      case 'unsubscribed': return sub.status === 'unsubscribed';
      case 'kept': return sub.status === 'kept';
      default: return true;
    }
  });

  list = [...list].sort((a, b) => {
    if (state.subSort === 'read-rate') return a.readRate - b.readRate;
    if (state.subSort === 'recent') return new Date(b.lastDate) - new Date(a.lastDate);
    if (state.subSort === 'name') return a.name.localeCompare(b.name);
    return b.weeklyRate - a.weeklyRate || b.count - a.count;
  });

  const activeCount = subscriptions.filter((s) => s.status === 'active').length;
  const oneClickCount = subscriptions.filter((s) => s.status === 'active' && s.oneClick).length;
  const unsubCount = subscriptions.filter((s) => s.status === 'unsubscribed').length;
  const weeklyCut = subscriptions.filter((s) => s.status === 'unsubscribed' || s.status === 'muted').reduce((acc, s) => acc + s.weeklyRate, 0);

  const selectedCount = state.selectedSubKeys.size;
  const allVisibleSelected = list.length > 0 && list.every((s) => state.selectedSubKeys.has(s.key));

  const filters = [
    ['active', 'Active'],
    ['all', 'All'],
    ['high-volume', 'High volume'],
    ['ignored', 'Rarely read'],
    ['kept', 'Kept'],
    ['muted', 'Muted'],
    ['unsubscribed', 'Unsubscribed'],
  ].map(([val, label]) => `
    <button class="chip-filter ${state.subFilter === val ? 'active' : ''}" data-action="sub-filter" data-value="${val}">${label}</button>
  `).join('');

  const rows = list.length > 0
    ? list.map((sub) => {
        const checked = state.selectedSubKeys.has(sub.key);
        const cat = catMap.get(sub.categoryId);
        const meterClass = sub.readRate <= 25 ? 'low' : sub.readRate < 60 ? 'mid' : '';
        return `
          <tr>
            <td style="width:36px;">
              <input type="checkbox" class="checkbox" data-action="toggle-sub-select" data-sender-key="${escapeAttr(sub.key)}" ${checked ? 'checked' : ''} aria-label="Select ${escapeAttr(sub.name)}" />
            </td>
            <td>
              <div class="sub-sender-cell">
                ${renderAvatar(sub.name, 'avatar-sm')}
                <div style="min-width:0;">
                  <div class="sub-sender-name">${escapeHtml(sub.name)}</div>
                  <div class="sub-sender-addr">${escapeHtml(sub.email)}</div>
                </div>
              </div>
            </td>
            <td>${renderCategoryChip(cat)}</td>
            <td>
              <div style="font-weight:600;font-family:var(--font-mono);font-size:12px;">~${sub.weeklyRate}/wk</div>
              <div style="font-size:11px;color:var(--text-muted);">${sub.count} msg · ${escapeHtml(formatRelativeTime(sub.lastDate))}</div>
            </td>
            <td>
              <div class="read-meter">
                <div class="read-track"><div class="read-fill ${meterClass}" style="width:${Math.max(4, sub.readRate)}%;"></div></div>
                <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary);min-width:30px;">${sub.readRate}%</span>
              </div>
            </td>
            <td>${renderMethodBadge(sub)}</td>
            <td>
              <div class="sub-actions-cell">
                <button class="btn btn-ghost btn-sm" data-action="view-sender-emails" data-sender-key="${escapeAttr(sub.key)}" title="View emails from sender">View</button>
                ${sub.status === 'unsubscribed'
                  ? `<span class="chip" style="background:var(--success-soft);color:var(--success);">Unsubscribed</span>`
                  : sub.status === 'muted'
                    ? `<button class="btn btn-secondary btn-sm" data-action="set-sub-status" data-sender-key="${escapeAttr(sub.key)}" data-status="active">Unmute</button>`
                    : `
                      <button class="btn btn-ghost btn-sm" data-action="set-sub-status" data-sender-key="${escapeAttr(sub.key)}" data-status="kept" title="Mark as wanted">${sub.status === 'kept' ? 'Kept' : 'Keep'}</button>
                      <button class="btn btn-danger-soft btn-sm" data-action="prompt-unsubscribe" data-sender-key="${escapeAttr(sub.key)}">Unsubscribe</button>
                    `}
              </div>
            </td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="7"><div class="empty-state">${icons.shield}<h3>No subscriptions match this filter</h3><p>Switch to "All" or import your own .eml/.mbox files to inspect senders.</p></div></td></tr>`;

  const bulkBar = selectedCount > 0
    ? `
      <div class="bulk-bar" role="region" aria-label="Bulk subscription actions">
        <span class="bulk-bar-count">${selectedCount} sender${selectedCount === 1 ? '' : 's'} selected</span>
        <div class="bulk-bar-actions">
          <button class="btn btn-danger btn-sm" data-action="bulk-unsubscribe">${icons.unsub} Unsubscribe selected</button>
          <button class="btn btn-secondary btn-sm" data-action="bulk-sub-status" data-status="muted">${icons.mute} Mute</button>
          <button class="btn btn-secondary btn-sm" data-action="bulk-sub-status" data-status="kept">Keep</button>
          <button class="btn btn-ghost btn-sm" style="color:var(--bg-surface);" data-action="clear-sub-selection">Cancel</button>
        </div>
      </div>`
    : '';

  return `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Subscriptions</h1>
          <p class="page-subtitle">Automatically discovered from RFC List-Unsubscribe headers and email bodies.</p>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-secondary" data-action="export-gmail-xml">
            ${icons.download} Export Gmail Filters
          </button>
          <button class="btn btn-secondary" data-action="export-unsub-log">
            ${icons.download} Export Unsub Log
          </button>
        </div>
      </div>

      <section class="sub-stats">
        <div class="stat-block">
          <span class="stat-label">Active subscriptions</span>
          <span class="stat-value">${activeCount}</span>
          <span class="stat-note">tracked across your inbox</span>
        </div>
        <div class="stat-block">
          <span class="stat-label">One-click ready</span>
          <span class="stat-value">${oneClickCount}</span>
          <span class="stat-note">support RFC 8058 POST</span>
        </div>
        <div class="stat-block">
          <span class="stat-label">Unsubscribed</span>
          <span class="stat-value">${unsubCount}</span>
          <span class="stat-note">stopped from cluttering</span>
        </div>
        <div class="stat-block">
          <span class="stat-label">Emails cut / week</span>
          <span class="stat-value">~${weeklyCut.toFixed(0)}</span>
          <span class="stat-note">estimated volume saved</span>
        </div>
      </section>

      <div class="sub-toolbar">
        <div class="filter-strip">${filters}</div>
        <select class="select" style="width:auto;min-width:170px;height:32px;font-size:12.5px;" data-action="sub-sort" aria-label="Sort subscriptions">
          <option value="volume" ${state.subSort === 'volume' ? 'selected' : ''}>Sort: Highest volume</option>
          <option value="read-rate" ${state.subSort === 'read-rate' ? 'selected' : ''}>Sort: Lowest read rate</option>
          <option value="recent" ${state.subSort === 'recent' ? 'selected' : ''}>Sort: Most recent</option>
          <option value="name" ${state.subSort === 'name' ? 'selected' : ''}>Sort: Sender A–Z</option>
        </select>
      </div>

      <div class="sub-table-wrap">
        <table class="sub-table">
          <thead>
            <tr>
              <th><input type="checkbox" class="checkbox" data-action="toggle-sub-select-all" ${allVisibleSelected ? 'checked' : ''} aria-label="Select all visible subscriptions" /></th>
              <th>Sender</th>
              <th>Category</th>
              <th>Frequency</th>
              <th>Read rate</th>
              <th>Method</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>

      ${bulkBar}
    </div>
  `;
}

/* ===========================
   CATEGORIES & RULES VIEW
   =========================== */
export function renderCategories(state) {
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const testResult = state.ruleTestInput.sender || state.ruleTestInput.subject
    ? categorizeEmail({
        fromName: state.ruleTestInput.sender,
        fromEmail: state.ruleTestInput.sender,
        subject: state.ruleTestInput.subject,
        body: '',
        headers: {},
      }, state.rules, state.categories)
    : null;

  const catRows = state.categories.map((cat) => {
    const count = state.emails.filter((e) => !e.archived && e.categoryId === cat.id).length;
    const { fg } = getColorVars(cat.colorKey);
    return `
      <div class="cat-manage-row">
        <div class="cat-manage-left">
          <span class="swatch-dot" style="background:${fg};"></span>
          <div>
            <div style="font-weight:600;font-size:13.5px;">${escapeHtml(cat.name)}</div>
            <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(cat.description || 'Custom category')}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="nav-badge">${count}</span>
          ${cat.system ? '' : `<button class="btn btn-ghost btn-icon btn-sm" data-action="delete-category" data-category-id="${escapeAttr(cat.id)}" title="Delete category" aria-label="Delete ${escapeAttr(cat.name)}">${icons.trash}</button>`}
        </div>
      </div>`;
  }).join('');

  const ruleRows = state.rules.map((rule) => {
    const cat = catMap.get(rule.categoryId);
    return `
      <div class="rule-row">
        <div style="min-width:0;flex:1;">
          <div class="rule-desc" style="${rule.enabled ? '' : 'opacity:0.5;text-decoration:line-through;'}">${escapeHtml(rule.label || rule.pattern)}</div>
          <div class="rule-expr">if ${escapeHtml(rule.field)} contains "${escapeHtml(rule.pattern)}" → ${cat ? escapeHtml(cat.name) : escapeHtml(rule.categoryId)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="checkbox" class="checkbox" data-action="toggle-rule" data-rule-id="${escapeAttr(rule.id)}" ${rule.enabled ? 'checked' : ''} aria-label="Toggle rule ${escapeAttr(rule.label)}" />
          <button class="btn btn-ghost btn-icon btn-sm" data-action="delete-rule" data-rule-id="${escapeAttr(rule.id)}" title="Delete rule" aria-label="Delete rule">${icons.trash}</button>
        </div>
      </div>`;
  }).join('');

  const catOptions = state.categories.map((cat) =>
    `<option value="${escapeAttr(cat.id)}">${escapeHtml(cat.name)}</option>`
  ).join('');

  const paletteOptions = CATEGORY_PALETTE.map((p) =>
    `<option value="${escapeAttr(p.key)}">${escapeHtml(p.label)}</option>`
  ).join('');

  return `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Categories &amp; Rules</h1>
          <p class="page-subtitle">Define how incoming mail is grouped and labeled automatically.</p>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-primary" data-action="rerun-rules">
            ${icons.refresh} Re-run Rules on Inbox
          </button>
        </div>
      </div>

      <div class="two-col-grid">
        <section class="surface cat-list-card">
          <div class="card-header">
            <h2>Categories</h2>
            <span class="nav-badge">${state.categories.length}</span>
          </div>
          <div>${catRows}</div>
          <form class="card-body" style="border-top:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:10px;" data-form="add-category">
            <div style="font-size:12.5px;font-weight:600;color:var(--text-secondary);">Create custom category</div>
            <div style="display:grid;grid-template-columns:1fr 130px;gap:8px;">
              <input class="input" name="name" placeholder="e.g. Travel & Flights" required />
              <select class="select" name="colorKey">${paletteOptions}</select>
            </div>
            <button type="submit" class="btn btn-secondary btn-sm" style="align-self:flex-start;">${icons.plus} Add category</button>
          </form>
        </section>

        <section>
          <div class="surface rule-list-card">
            <div class="card-header">
              <h2>Auto-categorization rules</h2>
              <span class="nav-badge">${state.rules.filter((r) => r.enabled).length} active</span>
            </div>
            <div>${ruleRows || `<div class="empty-state" style="padding:24px;"><p>No rules yet. Add one below.</p></div>`}</div>
            <form class="card-body" style="border-top:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:10px;" data-form="add-rule">
              <div style="font-size:12.5px;font-weight:600;color:var(--text-secondary);">Add rule</div>
              <div style="display:grid;grid-template-columns:120px 1fr 1fr;gap:8px;">
                <select class="select" name="field" aria-label="Match field">
                  <option value="sender">Sender</option>
                  <option value="domain">Domain</option>
                  <option value="subject">Subject</option>
                  <option value="body">Body</option>
                  <option value="any">Any text</option>
                </select>
                <input class="input" name="pattern" placeholder="e.g. stripe.com" required />
                <select class="select" name="categoryId" aria-label="Target category">${catOptions}</select>
              </div>
              <input class="input" name="label" placeholder="Optional label (e.g. Payment processors)" />
              <button type="submit" class="btn btn-secondary btn-sm" style="align-self:flex-start;">${icons.plus} Add rule</button>
            </form>
          </div>

          <div class="surface tester-box">
            <div style="font-size:13.5px;font-weight:600;">Test your rules</div>
            <div class="tester-grid">
              <input class="input" id="rule-test-sender" placeholder="Sender (e.g. billing@acme.com)" value="${escapeAttr(state.ruleTestInput.sender)}" data-action="rule-test-change" />
              <input class="input" id="rule-test-subject" placeholder="Subject line (e.g. Monthly invoice)" value="${escapeAttr(state.ruleTestInput.subject)}" data-action="rule-test-change" />
            </div>
            ${testResult ? `
              <div class="tester-result">
                <span>Matched category: ${renderCategoryChip(catMap.get(testResult.categoryId))}</span>
                <span style="font-size:12px;color:var(--text-muted);">${testResult.matchedRule ? `via rule "${escapeHtml(testResult.matchedRule.label || testResult.matchedRule.pattern)}"` : 'via heuristic fallback'}</span>
              </div>` : ''}
          </div>
        </section>
      </div>
    </div>
  `;
}

/* ===========================
   IMPORT & SETTINGS VIEW
   =========================== */
export function renderImportSettings(state) {
  const serverBadge = state.serverOnline
    ? `<span class="chip" style="background:var(--success-soft);color:var(--success);">Local server connected · Live RFC 8058 proxy active</span>`
    : `<span class="chip" style="background:var(--warning-soft);color:var(--warning);">Static mode · Safe simulated POST + real links</span>`;

  return `
    <div class="page-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Import &amp; Settings</h1>
          <p class="page-subtitle">Bring in real exported emails, configure summarization, and connect your mailbox workflow.</p>
        </div>
        <div>${serverBadge}</div>
      </div>

      <div class="settings-grid">
        <section class="surface">
          <div class="card-header">
            <h2>Import real emails</h2>
            <span class="method-badge">.eml · .mbox · .json</span>
          </div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:14px;">
            <label class="dropzone" id="import-dropzone" for="import-file-input">
              ${icons.upload}
              <h3>Drop .eml, .mbox, or .json files here</h3>
              <p>Parsed privately in your browser. Detects List-Unsubscribe headers, categorizes, and summarizes automatically.</p>
              <input id="import-file-input" type="file" accept=".eml,.mbox,.json,.txt" multiple hidden />
            </label>
            <div style="font-size:12.5px;color:var(--text-secondary);">
              <strong>Tip for Gmail users:</strong> Export any label or your whole inbox via <em>Google Takeout → Mail</em> as an <code>.mbox</code> file and drop it above — no OAuth app setup required.
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-secondary btn-sm" data-action="export-data-json">${icons.download} Export ClearMail JSON</button>
              <button class="btn btn-secondary btn-sm" data-action="export-gmail-xml">${icons.download} Export Gmail Filter XML</button>
            </div>
          </div>
        </section>

        <section class="surface">
          <div class="card-header">
            <h2>Summarization engine</h2>
          </div>
          <form class="card-body" style="display:flex;flex-direction:column;gap:12px;" data-form="save-settings">
            <div class="field">
              <label class="field-label" for="setting-summary-mode">Default summary length</label>
              <select class="select" id="setting-summary-mode" name="summaryMode">
                <option value="short" ${state.settings.summaryMode === 'short' ? 'selected' : ''}>Short (1-line TL;DR)</option>
                <option value="balanced" ${state.settings.summaryMode === 'balanced' ? 'selected' : ''}>Balanced (TL;DR + 3 bullets)</option>
                <option value="detailed" ${state.settings.summaryMode === 'detailed' ? 'selected' : ''}>Detailed (up to 5 bullets)</option>
              </select>
            </div>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
              <input type="checkbox" class="checkbox" name="archiveOnUnsubscribe" ${state.settings.archiveOnUnsubscribe ? 'checked' : ''} />
              Archive past emails when unsubscribing
            </label>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
              <input type="checkbox" class="checkbox" name="llmEnabled" ${state.settings.llmEnabled ? 'checked' : ''} />
              Enable optional external OpenAI-compatible AI summary refresh
            </label>
            <div class="field">
              <label class="field-label" for="setting-llm-url">API Base URL</label>
              <input class="input" id="setting-llm-url" name="llmBaseUrl" value="${escapeAttr(state.settings.llmBaseUrl)}" placeholder="https://api.openai.com/v1" />
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div class="field">
                <label class="field-label" for="setting-llm-model">Model</label>
                <input class="input" id="setting-llm-model" name="llmModel" value="${escapeAttr(state.settings.llmModel)}" placeholder="gpt-4o-mini" />
              </div>
              <div class="field">
                <label class="field-label" for="setting-llm-key">API Key (stored locally)</label>
                <input class="input" id="setting-llm-key" type="password" name="llmApiKey" value="${escapeAttr(state.settings.llmApiKey)}" placeholder="sk-..." autocomplete="off" />
              </div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm" style="align-self:flex-start;">Save settings</button>
          </form>
        </section>

        <section class="surface">
          <div class="card-header">
            <h2>Live Gmail / IMAP roadmap</h2>
          </div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:10px;font-size:13px;color:var(--text-secondary);">
            <p style="margin:0;">ClearMail runs fully offline-first using your browser storage and the optional local Node server (<code>npm start</code>) for live RFC 8058 one-click unsubscribe POST requests.</p>
            <div class="code-block">git clone &lt;your-repo-url&gt;\ncd clearmail\nnpm start\n# Open http://localhost:4173</div>
            <p style="margin:0;">To sync live Gmail directly without Takeout exports, add a Google Cloud OAuth 2.0 Web Client ID with the read-only <code>gmail.readonly</code> scope and import via the Gmail REST API.</p>
          </div>
        </section>

        <section class="surface">
          <div class="card-header">
            <h2>Data &amp; preferences</h2>
          </div>
          <div class="card-body">
            <div class="settings-row">
              <div>
                <div class="settings-row-title">Appearance</div>
                <div class="settings-row-desc">Switch between calm light paper and dark charcoal theme.</div>
              </div>
              <button class="btn btn-secondary btn-sm" data-action="toggle-theme">
                ${state.theme === 'dark' ? `${icons.sun} Light mode` : `${icons.moon} Dark mode`}
              </button>
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-row-title">Reset sample inbox</div>
                <div class="settings-row-desc">Restores the 24 curated sample emails, default rules, and categories.</div>
              </div>
              <button class="btn btn-secondary btn-sm" data-action="reset-demo">Reset demo</button>
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-row-title">Clear all local messages</div>
                <div class="settings-row-desc">Removes all emails before importing a clean archive.</div>
              </div>
              <button class="btn btn-danger-soft btn-sm" data-action="clear-all-emails">Clear inbox</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;
}

export function renderUnsubscribeModal(sub, state) {
  const safeHttps = sanitizeUrl(sub.httpsUrl);
  const methodDesc = sub.oneClick
    ? state.serverOnline
      ? 'This sender advertises <strong>RFC 8058 One-Click</strong>. ClearMail will send a verified POST request via the local Node server.'
      : 'This sender advertises <strong>RFC 8058 One-Click</strong>. In static demo mode this action updates your tracker locally; run <code>npm start</code> for live server-side POST requests.'
    : sub.httpsUrl
      ? 'This sender provides an unsubscribe webpage link. Open it in a new tab or mark them unsubscribed here.'
      : sub.mailtoUrl
        ? 'This sender uses a <strong>mailto:</strong> unsubscribe address. Click below to open your email client pre-addressed.'
        : 'No automated unsubscribe header was found. You can mute this sender and export a Gmail auto-archive filter.';

  return `
    <div class="modal-overlay" data-action="close-modal-backdrop">
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="unsub-modal-title">
        <div class="modal-header">
          <div>
            <h2 class="modal-title" id="unsub-modal-title">Unsubscribe from ${escapeHtml(sub.name)}</h2>
            <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">${escapeHtml(sub.email)} · ~${sub.weeklyRate} emails/week</div>
          </div>
          <button class="btn btn-ghost btn-icon btn-sm" data-action="close-modal" aria-label="Close modal">${icons.x}</button>
        </div>
        <div class="modal-body">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${renderMethodBadge(sub)}
            <span style="font-size:12px;color:var(--text-muted);">${sub.count} message${sub.count === 1 ? '' : 's'} in inbox · ${sub.readRate}% read</span>
          </div>
          <p style="margin:0;line-height:1.55;">${methodDesc}</p>
          ${safeHttps ? `<div class="code-block">${escapeHtml(safeHttps)}</div>` : ''}
          ${sub.mailtoUrl ? `<div class="code-block">${escapeHtml(sub.mailtoUrl)}</div>` : ''}
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-primary);cursor:pointer;">
            <input type="checkbox" class="checkbox" id="modal-archive-past" ${state.settings.archiveOnUnsubscribe ? 'checked' : ''} />
            Also archive all ${sub.count} existing email${sub.count === 1 ? '' : 's'} from this sender
          </label>
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" data-action="close-modal">Cancel</button>
          ${sub.httpsUrl && !sub.oneClick && safeHttps
            ? `<a class="btn btn-secondary" href="${escapeAttr(safeHttps)}" target="_blank" rel="noopener noreferrer">${icons.external} Open Link</a>`
            : ''}
          ${sub.mailtoUrl && !sub.oneClick
            ? `<a class="btn btn-secondary" href="${escapeAttr(sub.mailtoUrl)}">${icons.mail} Send Mailto</a>`
            : ''}
          <button class="btn btn-danger" data-action="confirm-unsubscribe" data-sender-key="${escapeAttr(sub.key)}">
            ${icons.unsub} ${sub.oneClick ? 'One-Click Unsubscribe' : 'Mark Unsubscribed'}
          </button>
        </div>
      </div>
    </div>
  `;
}
