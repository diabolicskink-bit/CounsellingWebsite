import type { SessionNote } from "../../contracts/appointmentContract";

// Some text fields arrive with no separator where a paragraph or heading ended.
// Allow short words like "it" and acronyms, but avoid splitting "Dr.Jones", initials and decimals.
const paragraphJoin = /(?<=(?:^|\s)["'‘“(]?(?:\p{Ll}{2,}|\p{Lu}\p{Ll}{3,}|\p{Lu}{2,})[.!?]["'’”)]?)(?=\p{Lu}[\p{L}’'-]*\s)/u;
// Two lowercase letters before a capital catch "PlanDiscussed" and leave "McDonald" and "ENM" intact.
const headingJoin = /^(\p{Lu}.{0,69}?\p{Ll}{2})(?=\p{Lu}[\p{L}’'-]*\s)/u;
const initialsJoin = /^(\p{Lu}.{0,69}?\p{Lu}{2})(\p{Lu}\p{Ll}+)(?=(?:[’']s)?\s)/u;
const headingWord = /^(?:\p{Lu}[\p{L}’'-]*|and|or|of|to|in|on|for|the|with|a|an|as|at|by|from|[&/–—-])$/u;

type NoteParagraph = { heading?: string; text: string };

/** Display only. Keep each field verbatim for comparison and never interpret markup. */
export function formatNoteSections(sections: SessionNote["sections"]) {
  // A name may start a sentence in one field but only appear joined to headings in another.
  const starts = new Set(["I", "We", "He", "She", "They", "Her", "His", "Their", "Client",
    "A", "An", "The", "This", "It", "In", "From"]);
  for (const { fields } of sections) {
    for (const { text } of fields) {
      for (const match of text.matchAll(/(?:^|[.!?]\s*|\n)(\p{Lu}\p{Ll}+)(?=(?:[’']s)?\s)/gu)) {
        starts.add(match[1]);
      }
    }
  }

  return sections.map(section => ({
    ...section,
    fields: section.fields.map(field => ({ ...field, paragraphs: noteParagraphs(field.text, starts) })),
  }));
}

function noteParagraphs(field: string, starts: ReadonlySet<string>): NoteParagraph[] | null {
  let changed = false;
  const paragraphs = field.split(/(?:\r?\n){2,}/u).flatMap(block => {
    const parts = block.split(paragraphJoin);
    if (parts.length > 1) changed = true;
    return parts;
  }).map(text => {
    let heading = headingJoin.exec(text)?.[1];
    if (!heading) {
      // After initials, require a known sentence starter to avoid splitting an acronym.
      const match = initialsJoin.exec(text);
      if (!match || !starts.has(match[2])) return { text };
      heading = match[1];
    }
    const words = heading.split(" ");
    if (words[words.length - 1] === "Mac" || !words.every(word => headingWord.test(word))) return { text };
    changed = true;
    return { heading, text: text.slice(heading.length) };
  });
  return changed ? paragraphs : null;
}
