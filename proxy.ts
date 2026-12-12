import { NextResponse, type NextRequest } from "next/server";
import { hasSiteAccess, SITE_ACCESS_COOKIE } from "./src/lib/site-access";

export function proxy(request: NextRequest) {
  const response = hasSiteAccess(request.cookies.get(SITE_ACCESS_COOKIE)?.value)
    ? NextResponse.next()
    : NextResponse.redirect(new URL("/portfolio", request.url));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/paul-rosario-resume.pdf", "/paul-illustration.png"],
};
