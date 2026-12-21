/**
 * Lightweight, XSS-safe JSON syntax highlighter & helper utilities.
 */

export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const JSON_TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:])/g;

/**
 * Highlights a single line (or multiline string) of JSON into safe HTML spans.
 */
export function highlightJson(raw: string): string {
  if (!raw) return '';
  const str = String(raw);
  let out = '';
  let lastIndex = 0;

  JSON_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = JSON_TOKEN_RE.exec(str)) !== null) {
    if (match.index > lastIndex) {
      out += escapeHtml(str.slice(lastIndex, match.index));
    }
    const token = match[0];
    const isKeyWithColon = Boolean(match[2]);

    if (isKeyWithColon) {
      const colonIdx = token.lastIndexOf(':');
      const keyPart = token.slice(0, colonIdx);
      const colonPart = token.slice(colonIdx);
      const quoteEnd = keyPart.lastIndexOf('"') + 1;
      const quoted = keyPart.slice(0, quoteEnd);
      const spaces = keyPart.slice(quoteEnd);
      out += `<span class="jt-key">${escapeHtml(quoted)}</span>${escapeHtml(spaces)}<span class="jt-punct">${escapeHtml(colonPart)}</span>`;
    } else if (token.startsWith('"')) {
      out += `<span class="jt-str">${escapeHtml(token)}</span>`;
    } else if (token === 'true' || token === 'false') {
      out += `<span class="jt-bool">${token}</span>`;
    } else if (token === 'null') {
      out += `<span class="jt-null">null</span>`;
    } else if (/^[{}\[\],:]$/.test(token)) {
      out += `<span class="jt-punct">${token}</span>`;
    } else {
      out += `<span class="jt-num">${escapeHtml(token)}</span>`;
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < str.length) {
    out += escapeHtml(str.slice(lastIndex));
  }

  return out;
}

export interface ParsedJson {
  valid: boolean;
  empty: boolean;
  data: unknown;
  error: string;
}

/**
 * Safely attempts to parse JSON text.
 */
export function tryParseJson(text: string): ParsedJson {
  const trimmed = (text || '').trim();
  if (!trimmed) return { valid: false, empty: true, data: null, error: '' };
  try {
    const data: unknown = JSON.parse(trimmed);
    return { valid: true, empty: false, data, error: '' };
  } catch (e) {
    return { valid: false, empty: false, data: null, error: e instanceof Error ? e.message : 'Invalid JSON' };
  }
}

/**
 * Checks whether a string looks like JSON (useful for mixed-format panes).
 */
export function looksLikeJson(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return true;
  return tryParseJson(trimmed).valid;
}
