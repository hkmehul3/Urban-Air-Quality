/**
 * XSS-safe HTML escaping and lightweight Markdown rendering for BreatheWise.
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Converts Markdown into safe HTML (escapes all raw HTML first to prevent XSS).
 */
export function renderMarkdown(md) {
  const escaped = escapeHtml(md || '');
  const lines = escaped.split(/\r?\n/);
  const html = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      html.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      html.push('</ol>');
      inOl = false;
    }
  };

  const inline = (s) =>
    s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }
    if (line.startsWith('#### ')) {
      closeLists();
      html.push(`<h4>${inline(line.slice(5))}</h4>`);
    } else if (line.startsWith('### ')) {
      closeLists();
      html.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith('&gt; ')) {
      closeLists();
      html.push(`<blockquote>${inline(line.slice(5))}</blockquote>`);
    } else if (/^[-*•]\s+/.test(line)) {
      if (inOl) {
        html.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        html.push('<ul>');
        inUl = true;
      }
      html.push(`<li>${inline(line.replace(/^[-*•]\s+/, ''))}</li>`);
    } else if (/^\d+\.\s+/.test(line)) {
      if (inUl) {
        html.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        html.push('<ol>');
        inOl = true;
      }
      html.push(`<li>${inline(line.replace(/^\d+\.\s+/, ''))}</li>`);
    } else {
      closeLists();
      html.push(`<p>${inline(line)}</p>`);
    }
  }
  closeLists();
  return html.join('');
}
