import type { SessionNote } from "../../../shared/zanda/client";

const headingWord = /^(?:\p{Lu}[\p{L}’'/-]*[,:]?|\d+|and|or|of|to|in|on|for|the|with|a|an|as|at|by|from|[&/–—-])$/u;

/** JSON escapes distinguish real line breaks from literal backslashes. Mark the invisible characters JSON leaves intact. */
export function rawNoteText(value: string) {
  return JSON.stringify(value).replace(/[·\u2800\p{White_Space}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, character => {
    if (character === " ") return "·";
    const hex = character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
    return hex.length === 4 ? "\\u" + hex : "\\u{" + hex + "}";
  });
}

/** Keep the raw view verbatim. Only trim and format text for reading. */
export function formatNoteSections(sections: SessionNote["sections"], raw = false) {
  return sections.flatMap(section => {
    const fields = section.fields.flatMap(field => {
      const text = raw ? field.text : field.text.trim();
      return text ? [{ ...field, text, blocks: raw ? null : noteBlocks(text) }] : [];
    });
    return fields.length ? [{ ...section, fields }] : [];
  });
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
