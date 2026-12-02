/**
 * Wholesale bulk pricing. Mirrors backend/src/utils/wholesale.js — keep the two in step.
 * The server re-prices every order, so this only drives what the shopper sees before checkout.
 */
import type { CartItem, Product } from './types';

export const BULK_BREAKS = [1, 50, 150, 300, 600];
export const BULK_LABELS = ['1–49 pcs', '50–149 pcs', '150–299 pcs', '300–599 pcs', '600+ pcs'];
export const RETAIL_MAX_QTY = 10;
export const WHOLESALE_MAX_QTY = 5000;

export function tierIndex(totalQty: number) {
  let idx = 0;
  BULK_BREAKS.forEach((b, i) => {
    if (totalQty >= b) idx = i;
  });
  return idx;
}

/** Pieces still needed to reach the next tier, or null at the top tier. */
export function nextTier(totalQty: number) {
  const i = tierIndex(totalQty);
  return i + 1 < BULK_BREAKS.length ? { need: BULK_BREAKS[i + 1] - totalQty, label: BULK_LABELS[i + 1], index: i + 1 } : null;
}

export function bandPrices(product: Pick<Product, 'wholesaleBands'>, size?: string): number[] | null {
  const bands = product.wholesaleBands || [];
  const band = (size && bands.find((b) => b.sizes?.includes(size))) || bands.find((b) => !b.sizes?.length) || bands[0];
  return band?.prices?.length ? band.prices : null;
}

export const wholesaleQtyOf = (cart: CartItem[]) => cart.reduce((n, i) => n + (i.tiers ? i.qty : 0), 0);

/** What one piece of this cart line costs given the whole cart. */
export function unitPrice(item: CartItem, wholesaleQty: number) {
  if (!item.tiers?.length) return item.price;
  return item.tiers[Math.min(tierIndex(wholesaleQty), item.tiers.length - 1)];
}

export const lineMax = (item: Pick<CartItem, 'stock' | 'tiers' | 'maxQty'>) =>
  item.tiers ? Math.min(item.maxQty || WHOLESALE_MAX_QTY, item.stock || WHOLESALE_MAX_QTY) : Math.min(RETAIL_MAX_QTY, item.stock || RETAIL_MAX_QTY);

/** Wholesale sub-tabs, in price-list order. Mirrors backend utils/wholesale.js WHOLESALE_GROUPS. */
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
export const wholesaleHref = (group?: string) => `/collections/wholesale-blanks${group ? `?group=${group}` : ''}`;
