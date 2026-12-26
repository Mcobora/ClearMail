/**
 * Subscription detection & RFC 2369 / RFC 8058 List-Unsubscribe parser.
 * Works purely on email headers + body text with zero external calls.
 */

import { sanitizeMailto, sanitizeUrl } from './escape.js';

/**
 * Extracts angle-bracketed entries or bare URLs/mailtos from a List-Unsubscribe header.
 * Example: "<https://example.com/unsub?id=1>, <mailto:unsub@example.com?subject=unsub>"
 */
export function parseListUnsubscribeHeader(headerValue) {
  if (!headerValue || typeof headerValue !== 'string') {
    return { httpsUrl: null, mailtoUrl: null, rawEntries: [] };
  }

  const angleMatches = [...headerValue.matchAll(/<([^>]+)>/g)].map((m) => m[1].trim());
  const rawEntries = angleMatches.length > 0
    ? angleMatches
    : headerValue.split(',').map((s) => s.trim()).filter(Boolean);

  let httpsUrl = null;
  let mailtoUrl = null;

  for (const entry of rawEntries) {
    if (!httpsUrl && /^https?:\/\//i.test(entry)) {
      httpsUrl = sanitizeUrl(entry);
    } else if (!mailtoUrl && /^mailto:/i.test(entry)) {
      mailtoUrl = sanitizeMailto(entry);
    }
  }

  return { httpsUrl, mailtoUrl, rawEntries };
}

/**
 * Checks whether an email supports RFC 8058 One-Click unsubscribe.
 */
export function supportsOneClick(headers = {}) {
  const postHeader = getHeaderCaseInsensitive(headers, 'List-Unsubscribe-Post');
  if (!postHeader) return false;
  return /List-Unsubscribe\s*=\s*One-Click/i.test(postHeader);
}

export function getHeaderCaseInsensitive(headers, targetName) {
  if (!headers || typeof headers !== 'object') return null;
  const lower = targetName.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower && v != null && String(v).trim() !== '') {
      return String(v).trim();
    }
  }
  return null;
}

/**
 * Attempts to locate an unsubscribe URL inside plain-text or HTML body content.
 */
export function detectBodyUnsubscribeUrl(body = '') {
  if (!body || typeof body !== 'string') return null;
  // HTML anchor containing unsubscribe/manage preferences text
  const anchorRegex = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([^<]*(?:unsubscribe|opt[\s-]?out|manage\s+preferences|email\s+preferences)[^<]*)<\/a>/i;
  const anchorMatch = body.match(anchorRegex);
  if (anchorMatch) {
    return sanitizeUrl(anchorMatch[1]);
  }
  // Plain-text URL near "unsubscribe"
  const plainRegex = /(?:unsubscribe|opt[\s-]?out|manage\s+preferences)[^\n]{0,60}?(https?:\/\/[^\s)>"']+)/i;
  const plainMatch = body.match(plainRegex);
  if (plainMatch) {
    return sanitizeUrl(plainMatch[1]);
  }
  return null;
}

/**
 * Computes full subscription metadata for a single email.
 */
export function detectEmailSubscription(email) {
  const headers = email.headers || {};
  const listUnsub = getHeaderCaseInsensitive(headers, 'List-Unsubscribe');
  const listId = getHeaderCaseInsensitive(headers, 'List-ID');
  const precedence = getHeaderCaseInsensitive(headers, 'Precedence');
  const autoSubmitted = getHeaderCaseInsensitive(headers, 'Auto-Submitted');
  const parsed = parseListUnsubscribeHeader(listUnsub);
  const oneClick = supportsOneClick(headers) && Boolean(parsed.httpsUrl);
  const bodyUrl = parsed.httpsUrl ? null : detectBodyUnsubscribeUrl(email.body);
  const bodyHasUnsubCopy = /\b(unsubscribe|opt[\s-]?out|manage\s+(?:your\s+)?(?:email\s+)?preferences|receiving this email because)\b/i.test(email.body || '');

  const isBulkHeader = /^(bulk|list|junk)$/i.test(precedence || '');
  const isSubscription = Boolean(
    parsed.httpsUrl ||
    parsed.mailtoUrl ||
    listId ||
    isBulkHeader ||
    bodyUrl ||
    (bodyHasUnsubCopy && /^(no-?reply|newsletter|updates|hello|digest|deals|marketing|news|team)/i.test(email.fromEmail || ''))
  );

  let method = 'none';
  let label = 'Manual';
  if (oneClick) {
    method = 'one-click';
    label = 'One-Click';
  } else if (parsed.httpsUrl) {
    method = 'link';
    label = 'Link';
  } else if (parsed.mailtoUrl) {
    method = 'mailto';
    label = 'Mailto';
  } else if (bodyUrl) {
    method = 'link';
    label = 'Body Link';
  }

  return {
    isSubscription,
    method,
    label,
    oneClick,
    httpsUrl: parsed.httpsUrl || bodyUrl || null,
    mailtoUrl: parsed.mailtoUrl || null,
    listId: listId || null,
    precedence: precedence || null,
    autoSubmitted: autoSubmitted || null,
    source: parsed.httpsUrl || parsed.mailtoUrl ? 'header' : bodyUrl ? 'body' : listId ? 'list-id' : isBulkHeader ? 'precedence' : 'none',
  };
}

export function getSenderKey(email) {
  return String(email.fromEmail || email.fromName || 'unknown').trim().toLowerCase();
}

export function getDomain(emailAddress) {
  const match = String(emailAddress || '').match(/@([^>\s]+)/);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Groups detected subscription emails by sender address and computes volume,
 * cadence per week, read rate, status, and best unsubscribe mechanism.
 */
export function aggregateSubscriptions(emails, subscriptionPrefs = {}) {
  const groups = new Map();

  for (const email of emails) {
    const sub = detectEmailSubscription(email);
    const key = getSenderKey(email);
    const pref = subscriptionPrefs[key];
    // Include if detected as subscription OR explicitly tracked by user
    if (!sub.isSubscription && !pref) continue;

    if (!groups.has(key)) {
      groups.set(key, {
        key,
        name: email.fromName || email.fromEmail,
        email: email.fromEmail,
        domain: getDomain(email.fromEmail),
        categoryId: email.categoryId,
        count: 0,
        readCount: 0,
        unreadCount: 0,
        lastDate: email.date,
        firstDate: email.date,
        method: sub.method,
        label: sub.label,
        oneClick: sub.oneClick,
        httpsUrl: sub.httpsUrl,
        mailtoUrl: sub.mailtoUrl,
        listId: sub.listId,
        emails: [],
        status: pref?.status || 'active', // active | kept | muted | unsubscribed
        unsubscribedAt: pref?.unsubscribedAt || null,
      });
    }

    const entry = groups.get(key);
    entry.count += 1;
    if (email.read) entry.readCount += 1;
    else entry.unreadCount += 1;
    entry.emails.push(email);

    if (new Date(email.date) > new Date(entry.lastDate)) {
      entry.lastDate = email.date;
      entry.categoryId = email.categoryId;
    }
    if (new Date(email.date) < new Date(entry.firstDate)) {
      entry.firstDate = email.date;
    }
    // Upgrade unsubscribe method if a newer/older email has a better RFC 8058 header
    if (sub.oneClick && !entry.oneClick) {
      entry.oneClick = true;
      entry.method = 'one-click';
      entry.label = 'One-Click';
      entry.httpsUrl = sub.httpsUrl;
    } else if (!entry.httpsUrl && sub.httpsUrl) {
      entry.httpsUrl = sub.httpsUrl;
      if (entry.method === 'none' || entry.method === 'mailto') {
        entry.method = 'link';
        entry.label = sub.label;
      }
    }
    if (!entry.mailtoUrl && sub.mailtoUrl) {
      entry.mailtoUrl = sub.mailtoUrl;
      if (entry.method === 'none') {
        entry.method = 'mailto';
        entry.label = 'Mailto';
      }
    }
    if (!entry.listId && sub.listId) entry.listId = sub.listId;
  }

  // Estimate weekly volume using observed date span (minimum 7-day window)
  const list = [...groups.values()].map((entry) => {
    const spanMs = Math.max(
      7 * 24 * 60 * 60 * 1000,
      new Date(entry.lastDate).getTime() - new Date(entry.firstDate).getTime()
    );
    const spanWeeks = spanMs / (7 * 24 * 60 * 60 * 1000);
    // Use baseline historical count hint if attached on email metadata for realistic cadence
    const cadenceHint = entry.emails.find((e) => typeof e.weeklyRate === 'number')?.weeklyRate;
    const weeklyRate = cadenceHint != null
      ? cadenceHint
      : Number(Math.max(0.5, entry.count / spanWeeks).toFixed(1));
    const readRate = entry.count > 0 ? Math.round((entry.readCount / entry.count) * 100) : 0;

    return {
      ...entry,
      weeklyRate,
      readRate,
      isHighVolume: weeklyRate >= 2.5 || entry.count >= 4,
      isIgnored: readRate <= 25 && entry.count >= 1,
    };
  });

  return list.sort((a, b) => b.weeklyRate - a.weeklyRate || b.count - a.count);
}
