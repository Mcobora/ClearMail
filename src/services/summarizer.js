/**
 * Smart client-side extractive email summarizer + optional BYO LLM API support.
 * Runs 100% locally with zero API keys by default.
 */

const STOPWORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for',
  'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his',
  'by', 'from', 'they', 'we', 'say', 'her', 'she', 'or', 'an', 'will', 'my',
  'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up', 'out', 'if',
  'about', 'who', 'get', 'which', 'go', 'me', 'when', 'make', 'can', 'like',
  'time', 'no', 'just', 'him', 'know', 'take', 'into', 'your', 'some', 'could',
  'them', 'see', 'other', 'than', 'then', 'now', 'only', 'come', 'its', 'over',
  'also', 'back', 'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well',
  'way', 'even', 'new', 'want', 'because', 'any', 'these', 'give', 'most', 'us',
  'is', 'are', 'was', 'were', 'been', 'being', 'has', 'had', 'did', 'may', 'hi',
  'hello', 'hey', 'dear', 'thanks', 'thank', 'regards', 'best', 'cheers', 'please',
]);

const NOISE_LINE_PATTERNS = [
  /^(hi|hello|hey|dear)\b[^.!?]{0,40}[,!]?$/i,
  /^good (?:morning|afternoon|evening)[,!\s]+(?:here (?:are|is)|welcome)/i,
  /^(best|regards|cheers|warmly|thanks|thank you|sincerely|talk soon)\b/i,
  /\bunsubscribe\b/i,
  /\bmanage (?:your )?(?:email )?preferences\b/i,
  /\bview (?:this email )?in (?:your )?browser\b/i,
  /\byou(?:'re| are) receiving this (?:email|message) because\b/i,
  /\bcopyright\s*(?:©|\(c\))?\s*\d{4}/i,
  /\ball rights reserved\b/i,
  /^[-_=]{4,}$/,
  /^\d+\s+[A-Z][a-z]+\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Way|Suite)\b/,
];

const ACTION_VERBS = /\b(please|kindly|need to|action required|due|deadline|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|end of|eod|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{1,2}\/\d{1,2})|confirm|review|approve|submit|reply|send|verify|renew|pay|complete|rsvp|schedule|update your)\b/i;

const NO_ACTION_PATTERN = /\bno (?:further )?action (?:is )?(?:needed|required|necessary)\b/i;

const KEY_SIGNAL = /(?:\$\d[\d,.]*|\d+%|https?:\/\/|\b\d{1,2}:\d{2}\s*(?:am|pm)?\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b|\bdeadline\b|\binvoice\b|\bconfirmed\b|\bshipped\b|\bdelayed\b|\breleased\b|\blaunched\b|\btotal\b|\bsave\b)/i;

function stripHtmlAndNoise(rawBody) {
  let text = String(rawBody || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"');

  const lines = text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0 && !NOISE_LINE_PATTERNS.some((rx) => rx.test(l)));

  return lines.join('\n');
}

function splitSentences(cleanText) {
  const chunks = cleanText.split('\n');
  const sentences = [];
  for (const chunk of chunks) {
    // Preserve bullet lines as discrete sentences
    const normalized = chunk.replace(/^[•\-*]\s+/, '').trim();
    if (!normalized || normalized.length < 18) continue;
    // Split ONLY on sentence-ending punctuation followed by whitespace (never inside $48.00 or clearmail.app)
    const parts = normalized.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/).map((p) => p.trim()).filter(Boolean);
    for (const s of parts) {
      if (s.length >= 22 && s.length <= 320 && !NOISE_LINE_PATTERNS.some((rx) => rx.test(s))) {
        sentences.push(s);
      }
    }
  }
  return sentences;
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9$%'-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

function detectIntent(email, cleanText) {
  const combined = `${email.subject || ''} ${cleanText}`.toLowerCase();
  if (/\b(action required|overdue|verify your|confirm your|reply by|please review|need your approval|rsvp|due tomorrow|due today)\b/i.test(combined)) {
    return 'Action Needed';
  }
  if (/\b(invoice|receipt|payment|order #|charged|billing|statement|refund|renewal)\b/i.test(combined)) {
    return 'Billing';
  }
  if (/\b(% off|sale|discount|promo|offer ends|coupon|save \$|free shipping|limited time)\b/i.test(combined)) {
    return 'Promotion';
  }
  if (/\b(digest|issue #|weekly|roundup|newsletter|edition|top stories|briefing)\b/i.test(combined)) {
    return 'Newsletter';
  }
  if (/\b(shipped|tracking|flight|itinerary|reminder|notification|security alert|commented|mentioned)\b/i.test(combined)) {
    return 'Update';
  }
  return 'Personal';
}

function extractActionItems(sentences, email) {
  const actions = [];
  const seen = new Set();

  for (const s of sentences) {
    if (!ACTION_VERBS.test(s)) continue;
    if (NO_ACTION_PATTERN.test(s)) continue;
    // Skip promotional urgency like "shop now before sale ends"
    if (/\b(shop now|claim your deal|use code|buy now|upgrade now to save)\b/i.test(s)) continue;
    const cleaned = s.replace(/\s+/g, ' ').replace(/[.]+$/, '').trim();
    const key = cleaned.toLowerCase().slice(0, 48);
    if (seen.has(key) || cleaned.length > 160) continue;
    seen.add(key);

    const dateMatch = cleaned.match(/\b((?:by|before|on|due)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,\s*\d{4})?|\d{1,2}\/\d{1,2}))/i);
    actions.push({
      id: `${email.id}-act-${actions.length}`,
      text: cleaned,
      due: dateMatch ? dateMatch[1] : null,
      emailId: email.id,
      sender: email.fromName || email.fromEmail,
      subject: email.subject,
    });
    if (actions.length >= 2) break;
  }

  return actions;
}

/**
 * Summarizes an email locally using extractive scoring.
 * @param {object} email
 * @param {'short'|'balanced'|'detailed'} mode
 */
export function summarizeEmail(email, mode = 'balanced') {
  const cleanText = stripHtmlAndNoise(email.body || '');
  const sentences = splitSentences(cleanText);
  const originalWords = countWords(cleanText);

  if (sentences.length === 0) {
    const fallback = (email.subject || 'Empty message').trim();
    return {
      tldr: fallback,
      bullets: [fallback],
      actions: [],
      intent: detectIntent(email, cleanText),
      originalWords,
      summaryWords: countWords(fallback),
      timeSavedSec: 0,
      engine: 'built-in',
      mode,
    };
  }

  // Term frequency across email body
  const freq = new Map();
  for (const token of tokenize(cleanText)) {
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  const subjectTokens = new Set(tokenize(email.subject || ''));

  const scored = sentences.map((sentence, index) => {
    const tokens = tokenize(sentence);
    let score = 0;

    if (tokens.length > 0) {
      const tfSum = tokens.reduce((acc, t) => acc + (freq.get(t) || 0), 0);
      score += tfSum / Math.sqrt(tokens.length);
    }

    // Subject overlap bonus
    const overlap = tokens.filter((t) => subjectTokens.has(t)).length;
    score += overlap * 1.35;

    // Position bonus (opening summary lines carry high signal)
    if (index === 0) score += 2.2;
    else if (index === 1) score += 1.2;
    else if (index === sentences.length - 1) score += 0.3;

    // Concrete data bonus (amounts, dates, deadlines)
    if (KEY_SIGNAL.test(sentence)) score += 1.8;
    if (ACTION_VERBS.test(sentence)) score += 1.2;

    // Slight penalty for very long or very short fragments
    if (sentence.length < 40) score -= 0.7;
    if (sentence.length > 220) score -= 0.4;

    return { sentence, index, score };
  });

  const targetCount = mode === 'short' ? 1 : mode === 'detailed' ? Math.min(5, sentences.length) : Math.min(3, sentences.length);

  // Pick top distinct sentences, then restore reading order
  const selected = [];
  for (const candidate of [...scored].sort((a, b) => b.score - a.score)) {
    const norm = candidate.sentence.toLowerCase();
    const isNearDuplicate = selected.some((s) => {
      const otherWords = new Set(tokenize(s.sentence));
      const candWords = tokenize(norm);
      if (candWords.length === 0) return true;
      const shared = candWords.filter((w) => otherWords.has(w)).length;
      return shared / candWords.length > 0.7;
    });
    if (!isNearDuplicate) {
      selected.push(candidate);
    }
    if (selected.length >= targetCount) break;
  }

  selected.sort((a, b) => a.index - b.index);

  const tldrCandidate = [...selected].sort((a, b) => b.score - a.score)[0] || selected[0];
  const tldr = tldrCandidate.sentence.replace(/\s+/g, ' ').trim();
  const otherBullets = selected
    .filter((s) => s.index !== tldrCandidate.index)
    .map((s) => s.sentence.replace(/\s+/g, ' ').trim());
  const bullets = mode === 'short' ? [] : (otherBullets.length > 0 ? otherBullets : [tldr]);
  const actions = extractActionItems(sentences, email);
  const summaryWords = countWords(mode === 'short' ? tldr : [tldr, ...bullets].join(' '));
  const readRateWps = 220 / 60;
  const timeSavedSec = Math.max(0, Math.round((originalWords - summaryWords) / readRateWps));

  return {
    tldr,
    bullets,
    actions,
    intent: detectIntent(email, cleanText),
    originalWords,
    summaryWords,
    timeSavedSec,
    engine: 'built-in',
    mode,
  };
}

/**
 * Generates a high-level category digest rollup from a group of emails.
 */
export function summarizeCategoryGroup(category, emails) {
  if (!emails || emails.length === 0) {
    return {
      text: 'No emails in this category yet.',
      highlights: [],
      actionCount: 0,
      unreadCount: 0,
    };
  }

  const unreadCount = emails.filter((e) => !e.read).length;
  const summaries = emails.map((e) => ({ email: e, summary: summarizeEmail(e, 'short') }));
  const actionCount = summaries.reduce((acc, s) => acc + s.summary.actions.length, 0);

  const sorted = [...summaries].sort((a, b) => {
    if (a.email.read !== b.email.read) return a.email.read ? 1 : -1;
    return new Date(b.email.date) - new Date(a.email.date);
  });

  const lead = sorted[0];
  const others = sorted.slice(1, 3);
  const senderNames = [...new Set(sorted.map((s) => s.email.fromName))].slice(0, 3);

  let text = `${lead.email.fromName}: ${lead.summary.tldr}`;
  if (others.length > 0 && category.id !== 'promotions') {
    text += ` Also from ${others.map((o) => o.email.fromName).join(' and ')}.`;
  } else if (others.length > 0 && category.id === 'promotions') {
    text += ` Plus ${emails.length - 1} other offer${emails.length - 1 === 1 ? '' : 's'} from ${senderNames.slice(1).join(', ') || 'retail senders'}.`;
  }

  return {
    text,
    highlights: senderNames,
    actionCount,
    unreadCount,
  };
}

/**
 * Optional external OpenAI-compatible summarization call (user supplies endpoint & key).
 */
export async function summarizeWithExternalLLM(email, config) {
  const { apiBaseUrl, apiKey, model } = config || {};
  if (!apiBaseUrl || !apiKey) {
    throw new Error('Missing API endpoint or key in Settings.');
  }

  const endpoint = `${apiBaseUrl.replace(/\/$/, '')}/chat/completions`;
  const prompt = [
    'Summarize this email concisely as JSON with keys:',
    '"tldr" (one crisp sentence), "bullets" (array of 2-4 concise takeaways), "intent" (short label).',
    '',
    `From: ${email.fromName} <${email.fromEmail}>`,
    `Subject: ${email.subject}`,
    `Body:\n${String(email.body || '').slice(0, 6000)}`,
  ].join('\n');

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || 'gpt-4o-mini',
      temperature: 0.2,
      messages: [
        { role: 'system', content: 'You are a concise email assistant. Respond strictly with valid JSON.' },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`LLM API responded with HTTP ${res.status}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
  if (!parsed?.tldr) {
    throw new Error('Unexpected response format from LLM endpoint.');
  }

  const localFallback = summarizeEmail(email, 'balanced');
  return {
    ...localFallback,
    tldr: String(parsed.tldr).trim(),
    bullets: Array.isArray(parsed.bullets) && parsed.bullets.length > 0
      ? parsed.bullets.map((b) => String(b).trim())
      : localFallback.bullets,
    intent: parsed.intent ? String(parsed.intent).trim() : localFallback.intent,
    engine: model || 'external-llm',
  };
}
