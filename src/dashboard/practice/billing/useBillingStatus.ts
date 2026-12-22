import { useEffect, useState } from "react";
import { readBillingBatch, type BillingInvoice } from "../../../shared/zanda/billing";
import { appointmentsApiUrls, billingCursorHeader, type ZandaFailureReason } from "../../../shared/zanda/api";
import type { LoadStatus } from "../../DashboardShell";
import { fetchZandaResource, requestTimeoutMs } from "../useZandaResource";

type BillingReport = {
  /** Keyed by invoice number, so a repeated invoice counts once. */
  invoices: Map<string, BillingInvoice>;
  scanned: number;
  unverified: number;
  cursor: string | null;
  seen: Set<string>;
  status: LoadStatus;
  failure: ZandaFailureReason | null;
  forceRefresh: boolean;
};

function emptyReport(forceRefresh = false): BillingReport {
  return {
    invoices: new Map(), scanned: 0, unverified: 0, cursor: null, seen: new Set(), status: "loading", failure: null,
    forceRefresh,
  };
}

/**
 * Requests batches until the scan finishes. Partial results stay visible, and a failed batch can
 * resume without scanning the newer invoices again.
 */
export default function useBillingStatus() {
  const [report, setReport] = useState(() => emptyReport());

  useEffect(() => {
    if (report.status !== "loading") return;
    const controller = new AbortController();

    async function loadNextBatch(): Promise<BillingReport> {
      const timeout = AbortSignal.timeout(requestTimeoutMs);
      const result = await fetchZandaResource(appointmentsApiUrls.billing, readBillingBatch, {
        headers: report.cursor ? { [billingCursorHeader]: report.cursor } : {},
        refresh: report.forceRefresh,
        signal: AbortSignal.any([controller.signal, timeout]),
      });
      if (result.status === "error") {
        return { ...report, status: "error", failure: timeout.aborted ? "timeout" : result.reason };
      }

      const batch = result.data;
      if (batch.nextCursor && report.seen.has(batch.nextCursor)) {
        return { ...report, status: "error", failure: "invalid_response" };
      }
      const invoices = new Map(report.invoices);
      for (const row of batch.invoices) invoices.set(row.number, row);
      return {
        ...report,
        invoices,
        scanned: report.scanned + batch.scanned,
        unverified: report.unverified + batch.unverified,
        cursor: batch.nextCursor,
        seen: batch.nextCursor ? new Set(report.seen).add(batch.nextCursor) : report.seen,
        status: batch.nextCursor ? "loading" : "ready",
        failure: null,
      };
    }

    // Wait out Strict Mode's immediate first cleanup before starting a scan.
    queueMicrotask(async () => {
      if (controller.signal.aborted) return;
      const next = await loadNextBatch();
      if (!controller.signal.aborted) setReport(next);
    });
    return () => controller.abort();
  }, [report]);

  return {
    report,
    refresh: () => setReport(emptyReport(true)),
    resume: () => setReport({ ...report, status: "loading", failure: null, forceRefresh: true }),
  };
}
