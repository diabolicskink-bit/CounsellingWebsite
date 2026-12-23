import type { SessionNote } from "../../../shared/zanda/client";

const headingWord = /^(?:\p{Lu}[\p{L}’'/-]*[,:]?|\d+|and|or|of|to|in|on|for|the|with|a|an|as|at|by|from|[&/–—-])$/u;

export function formatNoteSections(sections: SessionNote["sections"]) {
  return sections.map(section => ({
    ...section,
    fields: section.fields.map(field => ({ ...field, blocks: noteBlocks(field.text) })),
  }));
}

function isHeadingLine(text: string) {
  return text.length <= 80 && /^\p{Lu}/u.test(text) && text.split(/\s+/u).every(word => headingWord.test(word));
}

function noteBlocks(field: string) {
  // Both headings and paragraphs use single line breaks. A title can immediately precede another heading.
  const lines = field.split(/\r\n?|\n/u).filter(line => line.trim());
  if (lines.length < 2) return null;

  const blocks = lines.map((text, index) => ({
    text,
    heading: index < lines.length - 1 && isHeadingLine(text.trim()),
  }));
  return blocks.some(block => block.heading) ? blocks : null;
}
