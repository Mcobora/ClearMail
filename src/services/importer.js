/**
 * Client-side email importers for RFC 5322 (.eml), Google Takeout / Thunderbird (.mbox),
 * and ClearMail JSON exports.
 */

import { categorizeEmail } from './categorizer.js';

function unfoldHeaders(headerBlock) {
  return String(headerBlock || '').replace(/\r?\n[ \t]+/g, ' ');
}

function parseAddressHeader(raw) {
  const clean = String(raw || '').trim();
  const angleMatch = clean.match(/^"?([^"<]*)"?\s*<([^>]+)>/);
  if (angleMatch) {
    const email = angleMatch[2].trim();
    const name = angleMatch[1].trim() || email.split('@')[0];
    return { name, email };
  }
  const emailMatch = clean.match(/([^\s<>]+@[^\s<>]+)/);
  if (emailMatch) {
    return { name: emailMatch[1].split('@')[0], email: emailMatch[1] };
  }
  return { name: clean || 'Unknown Sender', email: 'unknown@example.com' };
}

function decodeQuotedPrintable(str) {
  return String(str || '')
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractReadableBody(rawBody, contentType = '') {
  if (!rawBody) return '';

  // Multipart boundary extraction: prefer text/plain, fallback to text/html
  const boundaryMatch = contentType.match(/boundary="?([^";]+)"?/i);
  if (boundaryMatch) {
    const boundary = boundaryMatch[1];
    const parts = rawBody.split(`--${boundary}`);
    let plainPart = '';
    let htmlPart = '';

    for (const part of parts) {
      if (!part.trim() || part.trim() === '--') continue;
      const splitIdx = part.search(/\r?\n\r?\n/);
      if (splitIdx === -1) continue;
      const partHeaders = part.slice(0, splitIdx);
      let partBody = part.slice(splitIdx).replace(/^\r?\n\r?\n/, '').trim();
      if (/quoted-printable/i.test(partHeaders)) {
        partBody = decodeQuotedPrintable(partBody);
      }
      if (/content-type:\s*text\/plain/i.test(partHeaders) && !plainPart) {
        plainPart = partBody;
      } else if (/content-type:\s*text\/html/i.test(partHeaders) && !htmlPart) {
        htmlPart = partBody;
      }
    }

    if (plainPart) return plainPart.trim();
    if (htmlPart) return htmlPart.trim();
  }

  return rawBody.trim();
}

/**
 * Parses a single RFC 5322 .eml message string into a normalized ClearMail email object.
 */
export function parseEml(rawText, rules = [], categories = [], index = 0) {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n');
  const splitIdx = normalized.indexOf('\n\n');
  const headerBlock = splitIdx === -1 ? normalized : normalized.slice(0, splitIdx);
  const rawBody = splitIdx === -1 ? '' : normalized.slice(splitIdx + 2);

  const headers = {};
  for (const line of unfoldHeaders(headerBlock).split('\n')) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    if (!key) continue;
    headers[key] = headers[key] ? `${headers[key]}, ${val}` : val;
  }

  const from = parseAddressHeader(headers.From || headers.from || '');
  const to = parseAddressHeader(headers.To || headers.to || 'you@inbox.local');
  const subject = headers.Subject || headers.subject || '(No subject)';
  const rawDate = headers.Date || headers.date;
  const parsedDate = rawDate && !Number.isNaN(Date.parse(rawDate))
    ? new Date(rawDate).toISOString()
    : new Date().toISOString();

  const contentType = headers['Content-Type'] || headers['content-type'] || '';
  const transferEnc = headers['Content-Transfer-Encoding'] || headers['content-transfer-encoding'] || '';
  let body = extractReadableBody(rawBody, contentType);
  if (/quoted-printable/i.test(transferEnc) && !/boundary=/i.test(contentType)) {
    body = decodeQuotedPrintable(body);
  }

  const email = {
    id: `imp-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    fromName: from.name,
    fromEmail: from.email,
    toEmail: to.email,
    subject,
    date: parsedDate,
    body: body || '(Empty body)',
    read: false,
    archived: false,
    starred: false,
    headers,
    categoryId: 'notifications',
    priority: 'normal',
    imported: true,
  };

  const cat = categorizeEmail(email, rules, categories);
  email.categoryId = cat.categoryId;
  email.priority = cat.priority;
  return email;
}

/**
 * Splits an .mbox archive into individual RFC 5322 messages and parses up to maxCount.
 */
export function parseMbox(rawText, rules = [], categories = [], maxCount = 150) {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n');
  const chunks = normalized.split(/^From [^\n]*\n/m).map((c) => c.trim()).filter(Boolean);
  return chunks.slice(0, maxCount).map((chunk, i) => parseEml(chunk, rules, categories, i));
}

/**
 * Parses a JSON file containing an array of email objects or a ClearMail export payload.
 */
export function parseJsonEmails(rawText, rules = [], categories = []) {
  const parsed = JSON.parse(rawText);
  const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.emails) ? parsed.emails : [];
  return items
    .filter((e) => e && (e.subject || e.body))
    .map((e, i) => {
      const email = {
        id: e.id || `json-${Date.now()}-${i}`,
        fromName: e.fromName || e.from || 'Unknown Sender',
        fromEmail: e.fromEmail || 'unknown@example.com',
        toEmail: e.toEmail || 'you@inbox.local',
        subject: e.subject || '(No subject)',
        date: e.date && !Number.isNaN(Date.parse(e.date)) ? new Date(e.date).toISOString() : new Date().toISOString(),
        body: String(e.body || ''),
        read: Boolean(e.read),
        archived: Boolean(e.archived),
        starred: Boolean(e.starred),
        headers: e.headers && typeof e.headers === 'object' ? e.headers : {},
        categoryId: e.categoryId || 'notifications',
        priority: e.priority || 'normal',
        imported: true,
      };
      if (!e.categoryId) {
        const cat = categorizeEmail(email, rules, categories);
        email.categoryId = cat.categoryId;
        email.priority = cat.priority;
      }
      return email;
    });
}
