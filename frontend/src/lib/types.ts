export type Size = string;
// Same order as backend/src/models/Product.js SIZES.
export const SIZES: Size[] = [
  'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL', '7XL',
  '38', '40', '42', '44', '46', '48', '50', '52',
  '0-5M', '6-12M', '1-2Y', '3-4Y', '5-6Y', '7-8Y', '9-10Y', '11-12Y', '13-14Y',
];
export const RETAIL_SIZES: Size[] = ['S', 'M', 'L', 'XL', 'XXL', '3XL']; // default for a new product

export interface Media { url: string; publicId?: string; alt?: string; poster?: string; color?: string } // color: photo of that colour option
export interface Color { name: string; hex: string }
export interface Variant { size: Size; color: string; stock: number; sku?: string }
export interface Ref { _id: string; name: string; slug: string; image?: string; description?: string; isFeatured?: boolean; menuGroup?: string }

export interface Product {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  fabric?: string;
  fit?: string;
  care?: string;
  price: number;
  salePrice: number | null;
  finalPrice: number;
  discountPercent: number;
  totalStock: number;
  images: Media[];
  videos?: Media[];
  sizes: Size[];
  colors: Color[];
  variants: Variant[];
  category?: Ref | string;
  collections?: (Ref | string)[];
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  isFeatured?: boolean;
  isActive?: boolean;
  ratingAvg: number;
  ratingCount: number;
  sold?: number;
  isWholesale?: boolean;
  wholesaleBands?: { sizes: string[]; prices: number[] }[];
}

export interface Review { _id: string; name: string; rating: number; title?: string; comment: string; verifiedPurchase?: boolean; createdAt: string }

export interface CartItem { productId: string; slug: string; name: string; image: string; size: string; color: string; qty: number; price: number; mrp: number; stock: number; tiers?: number[]; maxQty?: number }

export interface User { id: string; name: string; email: string; phone?: string; avatar?: string; isVerified?: boolean; emailLogin?: boolean }

export interface Address { _id?: string; fullName: string; phone: string; line1: string; line2?: string; city: string; state: string; pincode: string; isDefault?: boolean }

export interface Quote {
  lines: any[];
  subtotal: number;
  mrpTotal: number;
  savings: number;
  wholesaleQty?: number;
  wholesaleTier?: string;
  couponCode: string;
  couponDiscount: number;
  couponError: string;
  prepaidDiscount: number;
  prepaidDiscountPercent: number;
  shipping: number;
  freeShippingAbove: number;
  codFee: number;
  tax: number;
  taxRate: number;
  taxInclusive: boolean;
  total: number;
  methods: { razorpay: boolean; cod: boolean };
  estimatedDelivery: string;
}

export interface Order {
  _id: string;
  orderNumber: string;
  email: string;
  items: { product: string; name: string; slug?: string; image?: string; size: string; color: string; qty: number; price: number; mrp: number; wholesale?: boolean }[];
  shippingAddress: Address;
  subtotal: number;
  couponCode: string;
  couponDiscount: number;
  prepaidDiscount: number;
  shipping: number;
  codFee: number;
  tax: number;
  taxRate: number;
  taxInclusive: boolean;
  total: number;
  paymentMethod: 'razorpay' | 'cod';
  paymentStatus: string;
  status: string;
  tracking: { carrier: string; number: string; url: string };
  timeline: { status: string; note: string; at: string }[];
  refundedAmount: number;
  gatewayFee?: number | null; // Razorpay fee + GST, not refunded
  refundFeesKept?: number; // instant-refund charges held back
  refunds?: { id: string; amount: number; feeKept?: number; status: 'pending' | 'processed' | 'failed' | string; reason: string; speed?: string; arn?: string; failureReason?: string; at: string; processedAt?: string }[];
  refundTo?: { method: 'upi' | 'bank' | ''; upiId?: string; accountName?: string; accountNumber?: string; ifsc?: string };
  payout?: { id: string; status: string; amount: number; utr: string; to: string; failureReason: string; at?: string };
  createdAt: string;
  deliveredAt?: string;
  user?: any;
}

export interface Banner { _id: string; title: string; subtitle: string; eyebrow: string; image: string; mobileImage: string; videoUrl: string; ctaText: string; link: string; placement: 'hero' | 'promo' | 'video'; sortOrder?: number; isActive?: boolean }

export interface SiteConfig {
  settings: {
    store: { name: string; email: string; phone: string; address: string; gstin: string; instagram: string };
    announcement: { isActive: boolean; messages: string[] };
    shipping: { flatRate: number; freeAbove: number; estimatedDays: string; returnFee?: number };
    tax: { rate: number; inclusive: boolean };
    payment: { razorpayEnabled: boolean; codEnabled: boolean; codFee: number; prepaidDiscountPercent: number };
    brandStory: { title: string; body: string; image: string };
    instagram: string[];
  };
  categories: Ref[];
  collections: Ref[];
}
