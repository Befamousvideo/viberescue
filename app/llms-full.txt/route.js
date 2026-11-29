import { llmsFullText } from "../llms-lib";
export const dynamic = "force-static";
export function GET() {
  return new Response(llmsFullText(), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
