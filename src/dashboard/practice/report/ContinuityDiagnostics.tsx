import { useCallback, useEffect, useState } from "react";
import { appointmentsApiPath, continuityTrace } from "../../../shared/zanda/api";
import type { LoadStatus } from "../../DashboardShell";
import useZandaResource, { type RequestTrace } from "../useZandaResource";

// Development only. Pairs the browser's view of a continuity request with the Vite plugin's
// timing trace of its Zanda calls. Production builds neither send the header nor render the panel.
type Trace = { token: string; start: number; lines: string[] };

function Diagnostics({ trace, status }: { trace: Trace; status: LoadStatus }) {
  const [server, setServer] = useState("Waiting for the Vite trace…");
  const [copied, setCopied] = useState(false);
  const { token, start, lines } = trace;
  useEffect(() => {
    let stopped = false;
    let timer: number;
    async function poll() {
      let summary: string;
      try {
        const response = await fetch(`${appointmentsApiPath}?${continuityTrace.query}=1`, {
          cache: "no-store", headers: { [continuityTrace.header]: token }, signal: AbortSignal.timeout(2500),
        });
        const data = await response.json().catch(() => null);
        summary = response.ok && Array.isArray(data?.lines) ? data.lines.join("\n")
          : `No matching Vite trace · HTTP ${response.status}`;
      } catch {
        summary = "Trace lookup failed or timed out";
      }
      if (stopped) return;
      setServer(summary);
      if (status === "loading") timer = window.setTimeout(poll, 1500);
    }
    void poll();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [token, status]);
  const text = [`Continuity · local development · ${status}`, new Date(start).toISOString(),
    "Browser", ...lines, "", "Vite / Zanda", server].join("\n");
  return <details className="practice-panel" open={status !== "ready"}>
    <summary style={{ cursor: "pointer" }}>Continuity diagnostics · {status}</summary>
    <pre style={{ whiteSpace: "pre-wrap", fontSize: ".8rem", userSelect: "text" }}>{text}</pre>
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(text); setCopied(true); }
      catch { setCopied(false); }
    }}>{copied ? "Copied" : "Copy diagnostics"}</button>
  </details>;
}

/** A Zanda resource that, during development, also returns a diagnostics panel for its latest request. */
export function useContinuityResource<T>(enabled: boolean, url: string, read: (body: unknown) => T | undefined) {
  const [trace, setTrace] = useState<Trace>();
  const beginTrace = useCallback((refresh: boolean): RequestTrace => {
    const token = crypto.randomUUID();
    const start = Date.now();
    setTrace({ token, start, lines: [`+0 ms  Sending ${refresh ? "refresh" : "initial"} request`] });
    return {
      headers: { [continuityTrace.header]: token },
      log(event: string) {
        setTrace(last => last?.token === token
          ? { ...last, lines: [...last.lines, `+${Date.now() - start} ms  ${event}`] } : last);
      },
    };
  }, []);
  const resource = useZandaResource(url, read, false, { enabled, beginTrace: import.meta.env.DEV ? beginTrace : undefined });
  const diagnostics = import.meta.env.DEV && trace && <Diagnostics key={trace.token} trace={trace} status={resource.status} />;
  return { ...resource, diagnostics };
}
