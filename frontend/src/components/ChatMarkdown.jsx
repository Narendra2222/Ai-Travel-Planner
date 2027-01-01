/**
 * Lightweight, safe (no dangerouslySetInnerHTML) Markdown renderer
 * for ChatGPT-style travel assistant responses: headings, bold, italic,
 * inline code, links, bullet/numbered lists, dividers, and scrollable tables.
 * When `typing` is true, each newly revealed word smoothly fades in with opacity.
 */
function renderAnimatedWords(text, keyPrefix, startWordIdx) {
  const parts = text.match(/\S+\s*|\s+/g) || [text];
  const nodes = [];
  let idx = startWordIdx;
  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    if (!part.trim()) {
      nodes.push(part);
    } else {
      const word = part.trimEnd();
      const space = part.slice(word.length);
      nodes.push(
        <span key={`${keyPrefix}-w-${idx++}`} className="ai-word-fade">
          {word}
        </span>
      );
      if (space) nodes.push(space);
    }
  }
  return { nodes, nextIdx: idx };
}

function renderInline(text, keyPrefix, animateWords = false) {
  const tokens = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+))/g;
  let lastIndex = 0;
  let match;
  let i = 0;
  let wordIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index);
      if (animateWords) {
        const res = renderAnimatedWords(plain, keyPrefix, wordIdx);
        tokens.push(...res.nodes);
        wordIdx = res.nextIdx;
      } else {
        tokens.push(plain);
      }
    }
    const raw = match[0];
    const k = `${keyPrefix}-t-${i++}`;
    const fadeCls = animateWords ? 'ai-word-fade' : '';
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={k} className={`font-semibold text-[#0F172A] ${fadeCls}`}>
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={k}
          className={`rounded-md bg-[#EAE6DE]/80 px-1.5 py-0.5 text-[0.9em] font-medium text-[#0F172A] ${fadeCls}`}
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={k} className={`italic ${fadeCls}`}>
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
          className={`font-medium text-[#0D5C54] underline decoration-[#0D5C54]/30 underline-offset-2 hover:text-[#09423C] ${fadeCls}`}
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
          className={`break-all font-medium text-[#0D5C54] underline decoration-[#0D5C54]/30 underline-offset-2 hover:text-[#09423C] ${fadeCls}`}
        >
          {match[4]}
        </a>
      );
    }
    wordIdx += 1;
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    if (animateWords) {
      const res = renderAnimatedWords(tail, keyPrefix, wordIdx);
      tokens.push(...res.nodes);
    } else {
      tokens.push(tail);
    }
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

export default function ChatMarkdown({ content, size = 'md', typing = false }) {
  if (!content) return null;
  const isLg = size === 'lg';
  const bodyCls = isLg ? 'text-[15px] leading-[1.66] sm:text-[15.5px]' : 'text-[13.5px] leading-relaxed';
  const lines = String(content).replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const startI = i;
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${startI}`} className={`my-3.5 border-[#E8E4DC] ${typing ? 'ai-block-fade' : ''}`} />);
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
          ? 'mt-4 mb-1.5 font-display text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl'
          : level === 2
          ? 'mt-4 mb-1 font-display text-[17px] font-bold tracking-tight text-[#0F172A] sm:text-[18px]'
          : 'mt-3.5 mb-1 font-display text-[15.5px] font-bold text-[#0F172A]'
        : level === 1
        ? 'mt-2.5 mb-1 font-display text-[15px] font-bold text-[#0F172A]'
        : level === 2
        ? 'mt-2.5 mb-1 font-display text-sm font-bold text-[#0F172A]'
        : 'mt-2 mb-0.5 font-display text-[13.5px] font-bold text-[#0F172A]';
      blocks.push(
        <h4 key={`h-${startI}`} className={cls}>
          {renderInline(text, `h-${startI}`, typing)}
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
          key={`tbl-${startI}`}
          className={`my-3 overflow-x-auto rounded-xl border border-[#E8E4DC] bg-white shadow-sm ${
            typing ? 'ai-block-fade' : ''
          }`}
        >
          <table className={`w-full min-w-[320px] border-collapse text-left ${isLg ? 'text-[13px] sm:text-[13.5px]' : 'text-xs'}`}>
            <thead className="bg-[#F5F3EE] text-[#0F172A]">
              <tr>
                {header.map((col, ci) => (
                  <th
                    key={ci}
                    className={`border-b border-[#E8E4DC] font-semibold ${isLg ? 'px-3.5 py-2' : 'px-2.5 py-1.5'}`}
                  >
                    {renderInline(col, `th-${startI}-${ci}`, typing)}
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
                      className={`text-[#292524] ${isLg ? 'px-3.5 py-2' : 'px-2.5 py-1.5'}`}
                    >
                      {renderInline(cell, `td-${startI}-${ri}-${ci}`, typing)}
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
          key={`ul-${startI}`}
          className={`my-1.5 list-disc space-y-1 pl-5 text-[#292524] marker:text-[#0D5C54] ${bodyCls}`}
        >
          {items.map((item, idx) => (
            <li key={idx} className="pl-0.5">
              {renderInline(item, `ul-${startI}-${idx}`, typing)}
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
          key={`ol-${startI}`}
          className={`my-1.5 list-decimal space-y-1 pl-5 text-[#292524] marker:font-semibold marker:text-[#0D5C54] ${bodyCls}`}
        >
          {items.map((item, idx) => (
            <li key={idx} className="pl-0.5">
              {renderInline(item, `ol-${startI}-${idx}`, typing)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph (group contiguous plain lines under stable startI key)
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
      <p key={`p-${startI}`} className={`my-1.5 text-[#292524] ${bodyCls}`}>
        {renderInline(paraLines.join(' '), `p-${startI}`, typing)}
      </p>
    );
  }

  const lastBlockIdx = blocks.length - 1;
  return (
    <div className="space-y-1 break-words">
      {blocks.map((block, idx) =>
        typing && idx === lastBlockIdx && block?.type === 'p' ? (
          <p key={block.key} className={block.props.className}>
            {block.props.children}
            <span
              aria-hidden="true"
              className="ml-1 inline-block h-[15px] w-[2px] animate-pulse rounded-full bg-[#0D5C54] align-middle"
            />
          </p>
        ) : (
          block
        )
      )}
      {typing && (lastBlockIdx < 0 || blocks[lastBlockIdx]?.type !== 'p') && (
        <span
          aria-hidden="true"
          className="mt-1 inline-block h-[15px] w-[2px] animate-pulse rounded-full bg-[#0D5C54]"
        />
      )}
    </div>
  );
}
