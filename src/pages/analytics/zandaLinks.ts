import type { ReviewNoteTarget } from "../../contracts/appointmentContract.ts";

/** The staff site uses the practice's client and note numbers. API IDs are only for matching. */
export function zandaNotesUrl({ clientNumber, noteNumber }: ReviewNoteTarget) {
  const url = `https://my.zandahealth.com/Profile/${clientNumber}/Notes`;
  return noteNumber === null ? url : `${url}#cp${noteNumber}`;
}

/** The staff editor uses the displayed invoice number. */
export function zandaInvoiceUrl(number: string) {
  return /^\d+$/.test(number) ? `https://my.zandahealth.com/Invoice/Edit/${number}` : null;
}
