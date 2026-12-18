import { getPublicQuoteView } from "@/lib/db/public-quotes";
import { bookingEvent, buildIcs } from "@/lib/calendar";
import { publicEnv } from "@/lib/env";
import { dict } from "@/lib/i18n";

/**
 * "Add to calendar" for a booked slot: an .ics file. Served from a real URL (not a data: link) so
 * iPhones open the "Add to Calendar" sheet. Same access as the quote page: the unguessable link only.
 */
export async function GET(_req: Request, ctx: RouteContext<"/q/[id]/calendar">) {
  const { id } = await ctx.params;
  const view = await getPublicQuoteView(id);
  const q = view?.quote;
  const booked = q?.status === "slot_locked";
  const event =
    view && q && booked
      ? bookingEvent(q, view.merchant.company_name, `${publicEnv.siteUrl()}/q/${q.id}`, dict(q.customer_language).customer, new Date())
      : null;
  if (!event) return new Response("No booked slot for this link.", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(buildIcs(event), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="booking-${q!.invoice_number ?? "slot"}.ics"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
