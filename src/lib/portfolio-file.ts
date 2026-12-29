import { cookies } from "next/headers";
import { portfolioBytes } from "@/src/lib/portfolio-bytes";
import { hasSiteAccess, SITE_ACCESS_COOKIE } from "./site-access";

export async function portfolioFile(request: Request, file: "illustration" | "resume") {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (!hasSiteAccess((await cookies()).get(SITE_ACCESS_COOKIE)?.value)) {
    headers.set("Location", new URL("/portfolio", request.url).href);
    return new Response(null, { status: 307, headers });
  }

  try {
    const bytes = await portfolioBytes(file);
    headers.set("Content-Type", file === "illustration" ? "image/png" : "application/pdf");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(new Uint8Array(bytes), { headers });
  } catch {
    return new Response("File unavailable", { status: 503, headers });
  }
}
