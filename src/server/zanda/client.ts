import { createHmac } from "node:crypto";
import type { PracticePeriod } from "../../shared/practicePeriod.ts";
import type { HistoryPeriod } from "../../shared/zanda/continuityHistory.ts";
import type { StatusChange } from "../../shared/zanda/currentContinuity.ts";
import { createResources } from "./endpoints/index.ts";
import type { DateRange } from "./models.ts";
import { listDayAppointments, listPersonalAppointments, listUpcomingAppointments, loadAppointment } from "./services/agenda.ts";
import { loadBillingBatch, loadOutstanding } from "./services/billing.ts";
import { loadClientFile, loadClientNote } from "./services/clientFile.ts";
import { loadContinuityReport } from "./services/continuity.ts";
import { loadContinuityHistory } from "./services/continuityHistory.ts";
import { changeFollowUpStatus, loadCaseloadSummary, loadCurrentContinuity, type StatusCheck } from "./services/currentContinuity.ts";
import { loadPracticeReview } from "./services/practiceReview.ts";
import { loadPracticeReport } from "./services/practiceReport.ts";
import { createZandaTransport, type ZandaDependencies } from "./transport.ts";

/** Refresh bypasses completed cache entries for this read and its linked records. */
type ReadOptions = { refresh?: boolean };

/** Named operations for the dashboard and morning briefing. */
export function createZandaClient(dependencies: ZandaDependencies) {
  const transport = createZandaTransport(dependencies);
  const { read, checkConnection } = createResources(transport);
  // Bind the confirmation to this day's review without sending profile IDs or current statuses.
  // The API key is the one secret every server instance shares. Checks follow a successful read, so it is set.
  const statusCheck: StatusCheck = (today, appointmentId, profile) =>
    createHmac("sha256", dependencies.apiKey!)
      .update(JSON.stringify(["follow-up", today, appointmentId, profile.id, profile.name, profile.status]))
      .digest("hex");

  return {
    clearCache: transport.clearCache,
    checkConnection,
    listDayAppointments: (date: string) => listDayAppointments(read({ refresh: true }), date),
    listUpcomingAppointments: (options?: ReadOptions, week?: DateRange) => listUpcomingAppointments(read(options), week),
    listPersonalAppointments: (options?: ReadOptions, week?: DateRange) => listPersonalAppointments(read(options), week),
    getAppointment: (id: number, options?: ReadOptions) => loadAppointment(read(options), id),
    getClientFile: (appointmentId: number, clientId: number, options?: ReadOptions) =>
      loadClientFile(read(options), { appointmentId, clientId }),
    getClientNote: (appointmentId: number, clientId: number, noteId: number) =>
      loadClientNote(read(), { appointmentId, clientId, noteId }),
    getBillingStatus: (cursor?: string, options?: ReadOptions) => loadBillingBatch(read(options), { cursor }),
    getOutstanding: (options?: ReadOptions) => loadOutstanding(read(options)),
    getPracticeReview: (options?: ReadOptions) => loadPracticeReview(read(options)),
    getPracticeReport: (period: PracticePeriod, options?: ReadOptions) => loadPracticeReport(read(options), period),
    getContinuityReport: (period: HistoryPeriod, options?: ReadOptions) => loadContinuityReport(read(options), period),
    getCurrentContinuity: (options?: ReadOptions) => loadCurrentContinuity(read(options), statusCheck),
    getCaseloadSummary: (options?: ReadOptions) => loadCaseloadSummary(read(options)),
    changeFollowUpStatus: (change: StatusChange) => changeFollowUpStatus(read({ refresh: true }), statusCheck, change),
    getContinuityHistory: (period: HistoryPeriod, options?: ReadOptions) => loadContinuityHistory(read(options), period),
  };
}

export type ZandaClient = ReturnType<typeof createZandaClient>;
