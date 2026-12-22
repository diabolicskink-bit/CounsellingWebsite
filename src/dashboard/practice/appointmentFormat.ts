import type { AppointmentClientSummary } from "../../shared/zanda/appointments.ts";
import { privateRoutePaths } from "../../app/routes.ts";

const centsFormatter = new Intl.NumberFormat("en-AU", { currency: "AUD", style: "currency" });

/** Zanda amounts arrive as whole cents. */
export function formatCents(cents: number) {
  return centsFormatter.format(cents / 100);
}

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const rest = Math.round(minutes % 60);
  return rest ? `${Math.floor(minutes / 60)}h ${rest}m` : `${Math.floor(minutes / 60)}h`;
}

export function clientName(client: AppointmentClientSummary | null) {
  return client?.name ?? "Name unavailable";
}

export function bookingName({ clients }: { clients: (AppointmentClientSummary | null)[] }) {
  return clients.map(clientName).join(", ") || "No client linked";
}

/** The client page, opened at one of their bookings. */
export function clientPath(sessionId: number, view?: "notes" | "billing" | "history" | "profile") {
  return `${privateRoutePaths.client}?session=${sessionId}${view ? `&view=${view}` : ""}`;
}
