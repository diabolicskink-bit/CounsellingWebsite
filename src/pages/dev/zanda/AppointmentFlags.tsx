import { useEffect, useState } from "react";
import Container from "../../../components/Container";
import useDocumentMetadata from "../../../hooks/useDocumentMetadata";
import type { AppointmentFlag } from "../../../server/zanda/client";

export default function AppointmentFlags() {
  useDocumentMetadata("Appointment flags | Zanda");
  const [flags, setFlags] = useState<AppointmentFlag[]>([]);
  const [message, setMessage] = useState("Loading flags…");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/__dev/zanda/appointment-flags", { signal: controller.signal })
      .then((response) => response.json())
      .then(({ flags, error }) => {
        if (controller.signal.aborted) return;
        setFlags(flags ?? []);
        setMessage(error ?? (flags.length ? "" : "No appointment flags found."));
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage("Could not load appointment flags.");
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="site-page site-section-warm">
      <Container>
        <h1 style={{ fontSize: "var(--type-section)" }}>Zanda appointment flags</h1>
        {message && <p role="status">{message}</p>}
        <ul>
          {flags.map(({ id, name, colour, isActive }, index) => (
            <li key={id ?? index}>
              <strong>{name}</strong> · ID {id ?? "—"} · {isActive ? "Active" : "Inactive"} {colour}
            </li>
          ))}
        </ul>
      </Container>
    </main>
  );
}
