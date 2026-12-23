import { isRecord, isZandaId, parseZandaId } from "../../../shared/zanda/validation.ts";
import { zandaFailure } from "../errors.ts";
import type { DateRange } from "../models.ts";
import { listPages } from "../pagination.ts";
import type { ReadContext, ZandaTransport } from "../transport.ts";
import { dateOf, dayRange, linkedId, optionalNumberOrText, optionalString, text } from "../values.ts";

export type ListNotesRequest = { clientId: number } | (DateRange & { type: "Clinical" });

type RawNote = {
  id?: number | string | null;
  noteNumber?: number | string | null;
  type: string;
  status: string;
  name?: string | null;
  activityDate?: string | null;
  createdBy?: string | null;
  client?: unknown;
  appointment?: unknown;
};
type RawField = { type?: string | null; label?: string | null; value?: unknown };
type RawNoteDetail = RawNote & { sections: { label?: string | null; fields: RawField[] }[] };

function isNote(row: Record<string, unknown>): row is RawNote {
  return typeof row.type === "string" && typeof row.status === "string"
    && optionalNumberOrText(row.id) && optionalNumberOrText(row.noteNumber)
    && [row.name, row.activityDate, row.createdBy].every(optionalString);
}

function isNoteDetail(row: Record<string, unknown>): row is RawNoteDetail {
  const { sections } = row;
  return isNote(row) && linkedId(row) !== null && linkedId(row.client) !== null
    && Array.isArray(sections) && sections.every(section =>
      isRecord(section) && optionalString(section.label) && Array.isArray(section.fields)
      && section.fields.every(field => isRecord(field) && optionalString(field.type) && optionalString(field.label)));
}

function normalise(row: RawNote) {
  return {
    id: linkedId(row),
    number: parseZandaId(row.noteNumber),
    type: row.type,
    status: row.status,
    name: text(row.name) ?? `${row.type} note`,
    date: dateOf(row.activityDate),
    clientId: linkedId(row.client),
    appointmentId: linkedId(row.appointment),
    author: text(row.createdBy),
  };
}

export type Note = ReturnType<typeof normalise>;

function noteFieldText(field: RawField) {
  if (["signature", "drawing", "fileUpload", "information"].includes(field.type ?? "")) return null;
  const { value } = field;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(", ") || null;
  // Preserve whitespace for the raw text view.
  return typeof value === "string" ? value : null;
}

function normaliseDetail(row: RawNoteDetail) {
  const sections = row.sections.flatMap(section => {
    const fields = section.fields.flatMap(field => {
      const value = noteFieldText(field);
      return value ? [{ label: text(field.label), text: value }] : [];
    });
    return fields.length ? [{ label: text(section.label), fields }] : [];
  });
  return { ...normalise(row), sections };
}

/** Both endpoints deliberately omit a cache policy, including for in-flight reads. */
export function createNotes(transport: ZandaTransport) {
  const path = "notes";
  const note = transport.record({ path, accepts: isNoteDetail, normalise: normaliseDetail });
  const page = transport.collection({ path, accepts: isNote, normalise });
  return (context: ReadContext) => ({
    get: (id: number) => note.get(context, id),

    async list(request: ListNotesRequest) {
      if ("clientId" in request) {
        if (!isZandaId(request.clientId)) return zandaFailure("rejected");
        const filters = { clientId: String(request.clientId), sort: "dateCreated:desc" };
        return listPages(cursor => page(context, filters, cursor));
      }
      const range = dayRange(request);
      if (!range || request.type !== "Clinical") return zandaFailure("rejected");
      return listPages(cursor => page(context, { ...range, type: request.type }, cursor));
    },
  });
}
