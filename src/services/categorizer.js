/**
 * Rule-based email categorization engine + Gmail Filter XML generator.
 */

import { detectEmailSubscription } from './subscription.js';

export function matchRule(email, rule) {
  if (!rule || !rule.enabled || !rule.pattern) return false;
  const pattern = String(rule.pattern).trim().toLowerCase();
  if (!pattern) return false;

  const sender = `${email.fromName || ''} ${email.fromEmail || ''}`.toLowerCase();
  const domain = (String(email.fromEmail || '').match(/@([^>\s]+)/)?.[1] || '').toLowerCase();
  const subject = String(email.subject || '').toLowerCase();
  const body = String(email.body || '').toLowerCase();

  switch (rule.field) {
    case 'domain':
      return domain === pattern || domain.endsWith(`.${pattern}`) || domain.includes(pattern);
    case 'sender':
      return sender.includes(pattern);
    case 'subject':
      return subject.includes(pattern);
    case 'body':
      return body.includes(pattern);
    case 'any':
    default:
      return sender.includes(pattern) || subject.includes(pattern) || body.includes(pattern);
  }
}

/**
 * Assigns a categoryId and priority to an email based on ordered user rules,
 * falling back to lightweight heuristic classification.
 */
export function categorizeEmail(email, rules = [], categories = []) {
  const validCatIds = new Set(categories.map((c) => c.id));
  const fallbackId = validCatIds.has('notifications')
    ? 'notifications'
    : categories[0]?.id || 'work';

  // 1. User & default rules in order
  for (const rule of rules) {
    if (matchRule(email, rule) && validCatIds.has(rule.categoryId)) {
      return {
        categoryId: rule.categoryId,
        matchedRule: rule,
        priority: rule.priority || inferPriority(email, rule.categoryId),
      };
    }
  }

  // 2. Fallback heuristic detection
  const text = `${email.subject || ''} ${email.body || ''}`.toLowerCase();
  const sub = detectEmailSubscription(email);

  if (/\b(invoice|receipt|payment received|order confirmation|billing|statement|charged \$|total due)\b/i.test(text) && validCatIds.has('receipts')) {
    return { categoryId: 'receipts', matchedRule: null, priority: inferPriority(email, 'receipts') };
  }
  if (/\b(% off|flash sale|limited time|promo code|discount|black friday|save \$|free shipping|deal of the)\b/i.test(text) && validCatIds.has('promotions')) {
    return { categoryId: 'promotions', matchedRule: null, priority: 'low' };
  }
  if (sub.isSubscription && validCatIds.has('newsletters')) {
    return { categoryId: 'newsletters', matchedRule: null, priority: 'low' };
  }
  if (/\b(security alert|password|verification code|2fa|sign-in|flight|reservation|tracking number|shipped)\b/i.test(text) && validCatIds.has('notifications')) {
    return { categoryId: 'notifications', matchedRule: null, priority: 'high' };
  }

  return {
    categoryId: validCatIds.has('personal') && !sub.isSubscription ? 'personal' : fallbackId,
    matchedRule: null,
    priority: inferPriority(email, fallbackId),
  };
}

export function inferPriority(email, categoryId) {
  const text = `${email.subject || ''} ${email.body || ''}`.toLowerCase();
  if (/\b(urgent|asap|action required|due today|overdue|security alert|verify your|flight delayed|expiring today|deadline)\b/i.test(text)) {
    return 'high';
  }
  if (categoryId === 'work' || categoryId === 'personal' || categoryId === 'receipts') {
    return 'normal';
  }
  if (categoryId === 'promotions' || categoryId === 'social') {
    return 'low';
  }
  return 'normal';
}

export function recategorizeAll(emails, rules, categories, respectManual = true) {
  let changed = 0;
  const updated = emails.map((email) => {
    if (respectManual && email.manualCategory) return email;
    const result = categorizeEmail(email, rules, categories);
    if (result.categoryId !== email.categoryId || result.priority !== email.priority) {
      changed += 1;
      return { ...email, categoryId: result.categoryId, priority: result.priority };
    }
    return email;
  });
  return { emails: updated, changed };
}

/**
 * Generates a valid Gmail Filter XML file users can import directly into
 * Gmail Settings -> Filters and Blocked Addresses -> Import filters.
 */
export function generateGmailFilterXml({ subscriptions = [], rules = [], categories = [] }) {
  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const escapeXml = (s) => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

  const entries = [];
  const now = new Date().toISOString();

  // Archive + label rules for unsubscribed or muted senders
  for (const sub of subscriptions) {
    if (sub.status === 'unsubscribed' || sub.status === 'muted') {
      entries.push(`  <entry>
    <category term="filter"></category>
    <title>ClearMail: ${escapeXml(sub.status)} — ${escapeXml(sub.name)}</title>
    <updated>${now}</updated>
    <apps:property name="from" value="${escapeXml(sub.email)}"/>
    <apps:property name="shouldArchive" value="true"/>
    <apps:property name="shouldMarkAsRead" value="true"/>
    <apps:property name="label" value="ClearMail/${escapeXml(sub.status === 'unsubscribed' ? 'Unsubscribed' : 'Muted')}"/>
  </entry>`);
    }
  }

  // Category labeling filters from enabled rules
  for (const rule of rules.filter((r) => r.enabled)) {
    const label = catNameById.get(rule.categoryId) || rule.categoryId;
    const propName = rule.field === 'subject'
      ? 'subject'
      : rule.field === 'sender' || rule.field === 'domain'
        ? 'from'
        : 'hasTheWord';
    entries.push(`  <entry>
    <category term="filter"></category>
    <title>ClearMail rule: ${escapeXml(rule.label || rule.pattern)}</title>
    <updated>${now}</updated>
    <apps:property name="${propName}" value="${escapeXml(rule.pattern)}"/>
    <apps:property name="label" value="${escapeXml(label)}"/>
  </entry>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:apps="http://schemas.google.com/apps/2006">
  <title>ClearMail Exported Filters</title>
  <updated>${now}</updated>
${entries.join('\n')}
</feed>
`;
}
