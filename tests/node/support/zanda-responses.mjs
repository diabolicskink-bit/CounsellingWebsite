// Simulated Zanda API responses for tests that substitute `fetch`. Registers no tests or hooks.
const mediaType = "application/vnd.zandaapi+json";

export function zandaResponse(body, status = 200) {
  return Response.json(body, { status, headers: { "Content-Type": mediaType } });
}

/** One page of records. A cursor means another page follows. */
export function zandaPage(records, nextCursor, pageSize = 100) {
  return zandaResponse({ items: records.map(data => ({ data })), pageSize, hasNextPage: !!nextCursor, nextCursor });
}
