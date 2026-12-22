import { golfApi } from "@/src/golf/api.mjs";
import { postgres } from "@/src/golf/database.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let handler: ReturnType<typeof golfApi> | undefined;
async function handle(request: Request) {
  const url = process.env.GOLF_DATABASE_URL;
  if (!url && request.method === "GET" && !new URL(request.url).search) {
    return Response.json({ rankedAvailable: false }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (!url) return Response.json({error:"Online scores are unavailable. You can still play on this device."},
    {status:503,headers:{"Cache-Control":"private, no-store"}});
  handler ??= golfApi(postgres(url));
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0] ?? "shared";
  return handler(request, ip);
}
export {handle as GET, handle as POST};
