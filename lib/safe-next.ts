/** Where to go after sign-in: only a path on this site ("/app…"), never "//other.site" or a full URL. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/app";
}
