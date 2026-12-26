import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cookies } from "next/headers";
import { hasTowerAccess, towerCookie } from "@/src/lib/tower-access";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
  });
  if (!hasTowerAccess((await cookies()).get(towerCookie)?.value)) {
    return new Response(null, { status: 403, headers });
  }

  // Retain the iframe restrictions even if the player URL is opened directly.
  headers.set("Content-Security-Policy", [
    "sandbox allow-scripts", "frame-ancestors 'self'", "default-src 'none'",
    "script-src 'unsafe-inline' 'unsafe-eval'", "style-src 'unsafe-inline'", "connect-src 'none'",
    "img-src data: blob:", "font-src data: blob:", "base-uri 'none'", "form-action 'none'",
  ].join("; "));
  headers.set("Content-Type", "text/html; charset=utf-8");
  const html = await readFile(join(process.cwd(), "private/tower-defense/game.html"));
  return new Response(new Uint8Array(html), { headers });
}
