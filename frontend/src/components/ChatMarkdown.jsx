import React from 'react';

/**
 * Lightweight, safe (no dangerouslySetInnerHTML) Markdown renderer
 * for ChatGPT-style travel assistant responses: headings, bold, italic,
 * inline code, links, bullet/numbered lists, dividers, and scrollable tables.
 */
function renderInline(text, keyPrefix) {
  const tokens = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+))/g;
  let lastIndex = 0;
  let match;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const k = `${keyPrefix}-${i++}`;
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={k} className="font-semibold text-[#0F172A]">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code key={k} className="rounded-md bg-[#EAE6DE]/80 px-1.5 py-0.5 text-[0.9em] font-medium text-[#0F172A]">
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={k} className="italic">
          {raw.slice(1, -1)}
        </em>
      );
    } else if (match[2] && match[3]) {
      tokens.push(
        <a
          key={k}
          href={match[3]}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-[#0D5C54] underline decoration-[#0D5C54]/30 underline-offset-2 hover:text-[#09423C]"
        >
          {match[2]}
        </a>
      );
    } else if (match[4]) {
      tokens.push(
        <a
          key={k}
          href={match[4]}
          target="_blank"
          rel="noreferrer"
          className="break-all font-medium text-[#0D5C54] underline decoration-[#0D5C54]/30 underline-offset-2 hover:text-[#09423C]"
        >
          {match[4]}
        </a>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function isTableDivider(line) {
  return /^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(line);
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export default function ChatMarkdown({ content, size = 'md' }) {
  if (!content) return null;
  const isLg = size === 'lg';
  const bodyCls = isLg ? 'text-[15.5px] leading-[1.78] sm:text-[16.5px]' : 'text-sm leading-relaxed';
  const lines = String(content).replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-5 border-[#E8E4DC]" />);
      i++;
      continue;
    }

    // Headings (#, ##, ###)
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const text = hMatch[2];
      const cls = isLg
        ? level === 1
          ? 'mt-6 mb-2.5 text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl'
          : level === 2
          ? 'mt-6 mb-2 text-lg font-bold tracking-tight text-[#0F172A] sm:text-[19px]'
          : 'mt-5 mb-1.5 text-base font-bold text-[#0F172A] sm:text-[17px]'
        : level === 1
        ? 'mt-3 mb-1.5 text-base font-extrabold text-[#0F172A]'
        : level === 2
        ? 'mt-3 mb-1 text-[15px] font-bold text-[#0F172A]'
        : 'mt-2.5 mb-1 text-sm font-bold text-[#0F172A]';
      blocks.push(
        <h4 key={`h-${i}`} className={cls}>
          {renderInline(text, `h-${i}`)}
        </h4>
      );
      i++;
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      const header = splitTableRow(trimmed);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className={`my-4 overflow-x-auto rounded-2xl border border-[#E8E4DC] bg-white shadow-sm`}
        >
          <table className={`w-full min-w-[320px] border-collapse text-left ${isLg ? 'text-[13.5px] sm:text-sm' : 'text-xs'}`}>
            <thead className="bg-[#F5F3EE] text-[#0F172A]">
              <tr>
                {header.map((col, ci) => (
                  <th
                    key={ci}
                    className={`border-b border-[#E8E4DC] font-semibold ${isLg ? 'px-4 py-3' : 'px-3 py-2'}`}
                  >
                    {renderInline(col, `th-${i}-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E4DC]/70">
              {rows.map((row, ri) => (
                <tr key={ri} className="transition-colors hover:bg-[#FAF9F6]">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`text-[#292524] ${isLg ? 'px-4 py-3' : 'px-3 py-2'}`}
                    >
                      {renderInline(cell, `td-${i}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list (- or *)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className={`my-3 list-disc space-y-2 pl-5 text-[#292524] marker:text-[#0D5C54] ${bodyCls}`}
        >
          {items.map((item, idx) => (
            <li key={idx} className="pl-0.5">
              {renderInline(item, `ul-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className={`my-3 list-decimal space-y-2 pl-6 text-[#292524] marker:font-semibold marker:text-[#0D5C54] ${bodyCls}`}
        >
          {items.map((item, idx) => (
            <li key={idx} className="pl-0.5">
              {renderInline(item, `ol-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph (group contiguous plain lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s+|[-*•]\s+|\d+\.\s+|-{3,}$|\*{3,}$)/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={`p-${i}`} className={`my-2.5 text-[#292524] ${bodyCls}`}>
        {renderInline(paraLines.join(' '), `p-${i}`)}
      </p>
    );
  }

  return <div className="space-y-1 break-words">{blocks}</div>;
}
