/**
 * Wholesale bulk pricing. Mirrors frontend/src/lib/wholesale.ts — keep the two in step.
 *
 * Tier i applies when the order's total wholesale quantity (every wholesale line added
 * together, any style / colour / size) is at least BULK_BREAKS[i].
 */
export const BULK_BREAKS = [1, 50, 150, 300, 600];
export const BULK_LABELS = ['1–49 pcs', '50–149 pcs', '150–299 pcs', '300–599 pcs', '600+ pcs'];
export const RETAIL_MAX_QTY = 10; // per cart line, regular products
export const WHOLESALE_MAX_QTY = 5000; // per cart line, wholesale blanks

export function tierIndex(totalQty) {
  let idx = 0;
  BULK_BREAKS.forEach((b, i) => {
    if (totalQty >= b) idx = i;
  });
  return idx;
}

/** The tier price list for one size of a wholesale product (falls back to the first band). */
export function bandPrices(product, size) {
  const bands = product.wholesaleBands || [];
  const band = bands.find((b) => (b.sizes || []).includes(size)) || bands.find((b) => !(b.sizes || []).length) || bands[0];
  return band?.prices?.length ? [...band.prices] : null;
}

export function wholesaleUnitPrice(product, size, totalQty) {
  const prices = bandPrices(product, size);
  if (!prices) return product.finalPrice;
  return prices[Math.min(tierIndex(totalQty), prices.length - 1)];
}

export const maxQtyFor = (product) => (product.isWholesale ? WHOLESALE_MAX_QTY : RETAIL_MAX_QTY);

/** Sub-tabs of the wholesale section, in price-list order (Product.wholesaleGroup = slug). */
export const WHOLESALE_GROUPS = [
  { slug: 'regular-fit', label: 'Regular fit' },
  { slug: 'plus-size', label: 'Plus size' },
  { slug: 'polo', label: 'Polo' },
  { slug: 'hoodies', label: 'Hoodies & sweatshirts' },
  { slug: 'oversized', label: 'Oversized' },
  { slug: 'more-tees', label: 'Full sleeve & more' },
  { slug: 'bottoms', label: 'Bottoms' },
  { slug: 'kids', label: 'Kids' },
  { slug: 'women', label: 'Women' },
  { slug: 'event', label: 'Event tees' },
];
