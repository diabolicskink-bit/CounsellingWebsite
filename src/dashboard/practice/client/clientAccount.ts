import { getPerthDateKey } from "../../../shared/dates.ts";
import { sum } from "../../../shared/statistics.ts";
import type { AppointmentDetail } from "../../../shared/zanda/appointments.ts";
import { isOverdue } from "../../../shared/zanda/billing.ts";
import type { ClientFile, ClientInvoice } from "../../../shared/zanda/client.ts";
import { sessionTimes } from "../../../shared/zanda/session.ts";

/** Withhold the balance if we cannot tell whether an invoice belongs in it. */
function pastUnpaid(booking: AppointmentDetail, file: ClientFile, now: number, today: string) {
  if (!file.unpaid) return null;
  const unpaid: (ClientInvoice & { date: string })[] = [];
  for (const invoice of file.unpaid) {
    const { appointmentId, date } = invoice;
    if (appointmentId === null) {
      if (!date) return null;
      if (date < today) unpaid.push({ ...invoice, date });
      continue;
    }
    const session = appointmentId === booking.id ? booking : file.sessions?.find(item => item.id === appointmentId);
    if (!session) return null;
    // Zanda may supply only an issue date on the invoice. Label links using the booking itself.
    if (sessionTimes(session).finish <= now) unpaid.push({ ...invoice, date: session.date });
  }
  return unpaid.sort((a, b) => a.date.localeCompare(b.date));
}

/** Billing and the account summary share the same cutoff, even if the page stays open through a session. */
export function clientAccount(booking: AppointmentDetail, file: ClientFile, now: number) {
  const today = getPerthDateKey(new Date(now));
  const unpaid = pastUnpaid(booking, file, now, today);

  return {
    today,
    bookingPast: sessionTimes(booking).finish <= now,
    unpaid,
    total: unpaid ? sum(unpaid.map(invoice => invoice.balance)) : 0,
    overdue: unpaid?.filter(invoice => isOverdue(invoice, today)).length ?? 0,
    unknownDeadlines: unpaid?.filter(invoice => invoice.invalidDueDate).length ?? 0,
  };
}

export type ClientAccount = ReturnType<typeof clientAccount>;
