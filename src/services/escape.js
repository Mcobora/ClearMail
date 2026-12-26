/**
 * Safe escaping & URL sanitization helpers so untrusted email text,
 * headers, and unsubscribe links never introduce XSS or unsafe schemes.
 */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

export function sanitizeUrl(raw, allowedProtocols = ['https:', 'http:']) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (allowedProtocols.includes(parsed.protocol)) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeMailto(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.toLowerCase().startsWith('mailto:')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'mailto:') return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

export function getInitials(name, fallback = '?') {
  const clean = String(name ?? '').trim();
  if (!clean) return fallback;
  const parts = clean.replace(/[^\p{L}\p{N}\s]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function hashColorIndex(seed, modulo = 7) {
  const str = String(seed ?? '');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % modulo;
}
