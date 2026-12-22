import { ExternalLink } from "lucide-react";
import { zandaInvoiceUrl } from "./zandaLinks";

export function InvoiceNumber({ number }: { number: string | null }) {
  if (!number) return <span>Number unavailable</span>;
  const url = zandaInvoiceUrl(number);
  if (!url) return <span>#{number}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      title="Open invoice in Zanda" aria-label={`Open invoice #${number} in Zanda (new tab)`}>
      #{number} <ExternalLink size={13} />
    </a>
  );
}
