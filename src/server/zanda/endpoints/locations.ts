import type { ReadContext, ZandaTransport } from "../transport.ts";

type RawLocation = { name: string; serviceModality: string; isActive: boolean };

function isLocation(row: Record<string, unknown>): row is RawLocation {
  return typeof row.name === "string" && typeof row.serviceModality === "string" && typeof row.isActive === "boolean";
}

/** Only the connectivity check uses locations. Validate one page and discard its contents. */
export function createLocations(transport: ZandaTransport) {
  const page = transport.collection({ path: "locations", accepts: isLocation, normalise: () => null });
  return async (context: ReadContext) => {
    const result = await page(context, {}, undefined, 1);
    return result.type === "failed" ? result : { type: "connected" as const };
  };
}
