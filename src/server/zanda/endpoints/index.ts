import type { ReadContext, ZandaTransport } from "../transport.ts";
import { createAppointments } from "./appointments.ts";
import { createInvoices } from "./invoices.ts";
import { createLocations } from "./locations.ts";
import { createNotes } from "./notes.ts";
import { createPayments } from "./payments.ts";
import { createPersonalAppointments } from "./personalAppointments.ts";
import { createProfiles } from "./profiles.ts";

/** Build each endpoint cache once. Only the refresh flag and stop signal belong to a single operation. */
export function createResources(transport: ZandaTransport) {
  const appointments = createAppointments(transport);
  const invoices = createInvoices(transport);
  const notes = createNotes(transport);
  const payments = createPayments(transport);
  const personalAppointments = createPersonalAppointments(transport);
  const profiles = createProfiles(transport);
  const check = createLocations(transport);

  function read({ refresh = false } = {}) {
    const context: ReadContext = { refresh };
    return {
      appointments: appointments(context),
      invoices: invoices(context),
      notes: notes(context),
      payments: payments(context),
      personalAppointments: personalAppointments(context),
      profiles: profiles(context),
    };
  }

  return { read, checkConnection: () => check({}) };
}

export type ZandaResources = ReturnType<ReturnType<typeof createResources>["read"]>;
