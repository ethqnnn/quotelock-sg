/** Singapore GST. Prices on QuoteLock are GST-inclusive. */
export const GST_RATE_PERCENT = 9;

/**
 * GST component of a GST-inclusive amount, rounded half-up to the nearest cent.
 * gst = total * rate / (100 + rate), computed with integers only.
 */
export function gstFromInclusive(totalCents: number, ratePercent: number = GST_RATE_PERCENT): number {
  if (totalCents <= 0) return 0;
  const divisor = 100 + ratePercent;
  // floor((2 * total * rate + divisor) / (2 * divisor)) == round-half-up(total * rate / divisor)
  return Math.floor((2 * totalCents * ratePercent + divisor) / (2 * divisor));
}

export function gstBreakdown(totalCents: number, ratePercent: number = GST_RATE_PERCENT) {
  const gstCents = gstFromInclusive(totalCents, ratePercent);
  return { totalCents, gstCents, netCents: totalCents - gstCents, ratePercent };
}
