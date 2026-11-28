export type Settings = {
  exchange_rate: number;
  fx_buffer: number;
  intl_shipping_per_item: number;
  customs_pct: number;
  packaging_per_item: number;
  local_delivery_per_item: number;
  returns_reserve_pct: number;
  min_sale_price: number;
  price_alert_pct: number;
};

export type Category = {
  slug: string; name_ar: string; margin: number; sort: number;
  /** خصم عام على القسم (0.2 = 20%) حتى تاريخ اختياري */
  discount_pct?: number | null; discount_until?: string | null;
};

export type Coupon = {
  code: string;
  kind: 'percent' | 'fixed';
  value: number; // نسبة (20 = 20%) أو مبلغ بالجنيه
  min_order: number;
  expires_at: string | null;
  max_uses: number | null;
  uses: number;
  active: boolean;
};

/**
 * لون المنتج. عند توفر بيانات اللون من المورد يكون له سعره وصوره ومقاساته ورابطه.
 * approx: لون معروف بصورته فقط (السعر يُؤكَّد عند الطلب).
 */
export type Color = {
  name: string;
  hex: string;
  image?: string;
  goods_id?: string;
  url?: string;
  cost?: number;
  sizes?: string[];
  images?: string[];
  in_stock?: boolean;
  approx?: boolean;
  /** سعر البيع المحسوب (لا يُحفظ) */
  price?: number;
  unitCost?: number;
  compareAt?: number;
};

export type Product = {
  id: string;
  supplier: string;
  supplier_product_id: string | null;
  spu?: string | null;
  supplier_url: string | null;
  title_ar: string;
  category: string;
  cost: number;
  currency: string;
  images: string[];
  colors: Color[];
  sizes: string[];
  in_stock: boolean;
  active: boolean;
  discount_pct?: number | null;
  discount_until?: string | null;
};

export type PricedProduct = Product & {
  price: number; // السعر الفعلي بعد خصم المتجر (إن وجد)
  unitCost: number;
  categoryName: string;
  /** السعر قبل الخصم — يُعرض مشطوبًا */
  compareAt?: number;
  discountPct?: number;
  discountUntil?: string | null;
};

export type OrderStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'purchased'
  | 'in_transit'
  | 'at_hub'
  | 'packed'
  | 'with_courier'
  | 'delivered'
  | 'refused'
  | 'returned'
  | 'cancelled';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending_confirmation: 'بانتظار التأكيد',
  confirmed: 'مؤكد',
  purchased: 'تم الشراء من المورد',
  in_transit: 'في الشحن الدولي',
  at_hub: 'وصل المقر',
  packed: 'تم الفحص والتغليف',
  with_courier: 'مع المندوب',
  delivered: 'تم التسليم',
  refused: 'مرفوض',
  returned: 'مرتجع',
  cancelled: 'ملغي',
};

export const STATUS_FLOW: OrderStatus[] = [
  'pending_confirmation',
  'confirmed',
  'purchased',
  'in_transit',
  'at_hub',
  'packed',
  'with_courier',
  'delivered',
];

export type OrderItem = {
  product_id: string;
  title: string;
  color: string | null;
  size: string | null;
  qty: number;
  unit_price: number;
  unit_cost: number;
  supplier_url: string | null;
};

export type Order = {
  id: number;
  customer_name: string;
  phone: string;
  area: string;
  address: string;
  notes: string | null;
  status: OrderStatus;
  total: number;
  total_cost: number;
  created_at: string;
  items: OrderItem[];
  governorate?: string | null;
  payment_method?: 'cod' | 'instapay' | null;
  deposit?: number | null;
  free_shipping?: boolean | null;
  shipping_fee?: number | null;
  discount?: number | null;
  coupon_code?: string | null;
};

export type NewOrderInput = {
  customer_name: string;
  phone: string;
  governorate: string;
  /** المركز/المدينة (للمنوفية) أو اسم المحافظة */
  area: string;
  payment_method: 'cod' | 'instapay';
  address: string;
  notes?: string;
  items: { product_id: string; color?: string; size?: string; qty: number }[];
  coupon?: string;
};
