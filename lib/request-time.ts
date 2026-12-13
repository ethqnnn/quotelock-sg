import "server-only";

import { connection } from "next/server";

/**
 * The current time for a dynamic server render. Awaiting connection() marks the render as
 * request-time, and the value is passed down so server and client agree during hydration.
 */
export async function requestNowMs(): Promise<number> {
  await connection();
  return Date.now();
}
