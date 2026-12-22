import { createZandaClient } from "../../src/server/zanda/client.ts";

const client = createZandaClient({
  apiKey: process.env.ZANDA_API_KEY,
  fetch: globalThis.fetch,
});

const result = await client.checkConnection();
if (result.type === "connected") {
  console.log(result.type);
} else {
  console.error(result.reason);
  process.exitCode = 1;
}
