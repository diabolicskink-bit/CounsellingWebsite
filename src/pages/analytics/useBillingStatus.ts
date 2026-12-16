import { useEffect, useState } from "react";
import {
  appointmentsApiPath, readAppointmentsFailureReason, zandaRefreshHeader, type ZandaFailureReason,
} from "../../contracts/appointmentContract";
import { billingCursorHeader, readBillingBatch, type BillingInvoice } from "../../contracts/billingContract";

type BillingReport = {
  invoices: Map<string, BillingInvoice>;
  scanned: number;
  unverified: number;
  cursor: string | null;
  seen: Set<string>;
  status: "loading" | "error" | "ready";
  failure: ZandaFailureReason | null;
  forceRefresh: boolean;
};

function emptyReport(): BillingReport {
  return {
    invoices: new Map(), scanned: 0, unverified: 0, cursor: null, seen: new Set(), status: "loading", failure: null,
    forceRefresh: false,
  };
}

/** Keep partial results visible. A failed batch can resume without scanning the newer invoices again. */
export default function useBillingStatus() {
  const [report, setReport] = useState(emptyReport);

  useEffect(() => {
    if (report.status !== "loading") return;
    const controller = new AbortController();
    const { signal } = controller;

    function fail(failure: ZandaFailureReason | null) {
      if (!signal.aborted) setReport({ ...report, status: "error", failure });
    }

    async function load() {
      try {
        const headers = new Headers({ Accept: "application/json" });
        if (report.forceRefresh) headers.set(zandaRefreshHeader, "1");
        if (report.cursor) headers.set(billingCursorHeader, report.cursor);
        const response = await fetch(`${appointmentsApiPath}?billing=1`, { cache: "no-store", headers, signal });
        const body: unknown = await response.json();
        if (signal.aborted) return;
        if (!response.ok) return fail(readAppointmentsFailureReason(body));
        const batch = readBillingBatch(body);
        if (!batch || (batch.nextCursor && report.seen.has(batch.nextCursor))) return fail("invalid_response");

        const invoices = new Map(report.invoices);
        for (const row of batch.invoices) invoices.set(row.number, row);
        const seen = new Set(report.seen);
        if (batch.nextCursor) seen.add(batch.nextCursor);
        setReport({
          forceRefresh: report.forceRefresh,
          invoices, seen, cursor: batch.nextCursor, status: batch.nextCursor ? "loading" : "ready",
          scanned: report.scanned + batch.scanned, unverified: report.unverified + batch.unverified, failure: null,
        });
      } catch {
        fail(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [report]);

  return {
    report,
    refresh: () => setReport({ ...emptyReport(), forceRefresh: true }),
    resume: () => setReport({ ...report, status: "loading", failure: null, forceRefresh: true }),
  };
}
