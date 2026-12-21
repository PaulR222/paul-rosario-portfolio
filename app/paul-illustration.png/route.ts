import { portfolioFile } from "../../src/lib/portfolio-file";

export function GET(request: Request) {
  return portfolioFile(request, "illustration");
}
