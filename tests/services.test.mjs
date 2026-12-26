import test from 'node:test';
import assert from 'node:assert/strict';

import {
  aggregateSubscriptions,
  detectEmailSubscription,
  parseListUnsubscribeHeader,
  supportsOneClick,
} from '../src/services/subscription.js';
import {
  categorizeEmail,
  generateGmailFilterXml,
  recategorizeAll,
} from '../src/services/categorizer.js';
import { summarizeCategoryGroup, summarizeEmail } from '../src/services/summarizer.js';
import { parseEml, parseMbox } from '../src/services/importer.js';
import { DEFAULT_CATEGORIES, DEFAULT_RULES, createSampleEmails } from '../src/data/defaults.js';

test('parseListUnsubscribeHeader extracts HTTPS and mailto entries', () => {
  const parsed = parseListUnsubscribeHeader(
    '<https://news.example/unsub?id=42>, <mailto:unsub@news.example?subject=stop>'
  );
  assert.equal(parsed.httpsUrl, 'https://news.example/unsub?id=42');
  assert.equal(parsed.mailtoUrl, 'mailto:unsub@news.example?subject=stop');
});

test('parseListUnsubscribeHeader rejects unsafe javascript URLs', () => {
  const parsed = parseListUnsubscribeHeader('<javascript:alert(1)>');
  assert.equal(parsed.httpsUrl, null);
  assert.equal(parsed.mailtoUrl, null);
});

test('supportsOneClick detects RFC 8058 header case-insensitively', () => {
  assert.equal(supportsOneClick({ 'list-unsubscribe-post': 'List-Unsubscribe=One-Click' }), true);
  assert.equal(supportsOneClick({}), false);
});

test('detectEmailSubscription finds body link when headers lack List-Unsubscribe', () => {
  const email = {
    fromEmail: 'roundup@forum.example',
    body: 'Hello! <a href="https://forum.example/optout">Unsubscribe from weekly forum roundups</a>',
    headers: { 'List-ID': 'roundup.forum.example' },
  };
  const info = detectEmailSubscription(email);
  assert.equal(info.isSubscription, true);
  assert.equal(info.method, 'link');
  assert.equal(info.httpsUrl, 'https://forum.example/optout');
});

test('aggregateSubscriptions groups sample inbox and tracks preferences', () => {
  const emails = createSampleEmails();
  const subs = aggregateSubscriptions(emails, {
    'briefing@morningledger.example': { status: 'unsubscribed' },
  });
  assert.ok(subs.length >= 8);
  const ledger = subs.find((s) => s.email === 'briefing@morningledger.example');
  assert.ok(ledger);
  assert.equal(ledger.oneClick, true);
  assert.equal(ledger.status, 'unsubscribed');
  assert.equal(ledger.count, 3);
});

test('categorizeEmail matches rules and falls back to heuristics', () => {
  const invoice = categorizeEmail(
    { fromName: 'Stripe', fromEmail: 'billing@stripe.example', subject: 'Invoice #991', body: 'Total due $20' },
    DEFAULT_RULES,
    DEFAULT_CATEGORIES
  );
  assert.equal(invoice.categoryId, 'receipts');

  const promo = categorizeEmail(
    { fromName: 'Shop', fromEmail: 'sales@shop.example', subject: 'Big news inside', body: 'Save 30% off with flash sale today!' },
    DEFAULT_RULES,
    DEFAULT_CATEGORIES
  );
  assert.equal(promo.categoryId, 'promotions');
});

test('recategorizeAll respects manualCategory override when requested', () => {
  const emails = [
    { id: '1', fromName: 'A', fromEmail: 'a@x.example', subject: 'Invoice #1', body: '', categoryId: 'personal', manualCategory: true, headers: {} },
  ];
  const kept = recategorizeAll(emails, DEFAULT_RULES, DEFAULT_CATEGORIES, true);
  assert.equal(kept.changed, 0);
  assert.equal(kept.emails[0].categoryId, 'personal');

  const forced = recategorizeAll(emails, DEFAULT_RULES, DEFAULT_CATEGORIES, false);
  assert.equal(forced.changed, 1);
  assert.equal(forced.emails[0].categoryId, 'receipts');
});

test('summarizeEmail returns TL;DR, bullets, and extracted action items', () => {
  const emails = createSampleEmails();
  const roadmap = emails.find((e) => e.id === 'em-01');
  const sum = summarizeEmail(roadmap, 'balanced');
  assert.ok(sum.tldr.length > 15);
  assert.ok(sum.bullets.length >= 2);
  assert.ok(sum.actions.length >= 1);
  assert.equal(sum.engine, 'built-in');

  const rollup = summarizeCategoryGroup(DEFAULT_CATEGORIES[0], [roadmap]);
  assert.ok(rollup.text.includes('Amara Osei'));
});

test('parseEml and parseMbox parse headers, bodies, and categorize automatically', () => {
  const rawEml = [
    'From: "Tech Weekly" <digest@techweekly.example>',
    'To: user@example.com',
    'Subject: Weekly Digest Issue #12',
    'Date: Wed, 24 Dec 2026 09:00:00 +0000',
    'List-Unsubscribe: <https://techweekly.example/unsub?u=1>',
    'List-Unsubscribe-Post: List-Unsubscribe=One-Click',
    '',
    'Top story: zero-dependency web apps are gaining adoption across small teams. Unsubscribe anytime.',
  ].join('\r\n');

  const parsed = parseEml(rawEml, DEFAULT_RULES, DEFAULT_CATEGORIES);
  assert.equal(parsed.fromName, 'Tech Weekly');
  assert.equal(parsed.fromEmail, 'digest@techweekly.example');
  assert.equal(parsed.categoryId, 'newsletters');
  assert.equal(detectEmailSubscription(parsed).oneClick, true);

  const rawMbox = `From sender@a.example Wed Dec 24 09:00:00 2026\n${rawEml}\n\nFrom b@b.example Thu Dec 25 09:00:00 2026\nFrom: Billing <bill@acme.example>\nSubject: Receipt #5\n\nThank you for your payment of $15.00.`;
  const list = parseMbox(rawMbox, DEFAULT_RULES, DEFAULT_CATEGORIES);
  assert.equal(list.length, 2);
  assert.equal(list[1].categoryId, 'receipts');
});

test('summarizeEmail handles decimals, domains, negative action lines, and deduplicates TLDR', () => {
  const emails = createSampleEmails();
  const invoice = emails.find((e) => e.id === 'em-04');
  const invSum = summarizeEmail(invoice, 'balanced');
  assert.ok(invSum.tldr.includes('$48.00'), `Expected $48.00 intact, got: ${invSum.tldr}`);
  assert.equal(invSum.actions.some((a) => /no action is needed/i.test(a.text)), false);

  const domainNotice = emails.find((e) => e.id === 'em-12');
  const domSum = summarizeEmail(domainNotice, 'balanced');
  assert.ok(domSum.tldr.includes('clearmail.app'), `Expected clearmail.app intact, got: ${domSum.tldr}`);

  const ledger = emails.find((e) => e.id === 'em-02');
  const ledgerSum = summarizeEmail(ledger, 'detailed');
  assert.equal(ledgerSum.bullets.includes(ledgerSum.tldr), false);
});

test('generateGmailFilterXml produces valid Atom filter XML', () => {
  const xml = generateGmailFilterXml({
    subscriptions: [{ name: 'Spammy Promo', email: 'deals@spam.example', status: 'unsubscribed' }],
    rules: DEFAULT_RULES.slice(0, 1),
    categories: DEFAULT_CATEGORIES,
  });
  assert.ok(xml.includes('<feed xmlns="http://www.w3.org/2005/Atom"'));
  assert.ok(xml.includes('deals@spam.example'));
  assert.ok(xml.includes('shouldArchive'));
});
