import type { Color } from '../types.ts';

/** منتج كما يأتي من أي مورد، بعد توحيد الحقول. */
export type SupplierProduct = {
  supplier: string;
  supplier_product_id: string;
  supplier_url: string;
  title_src: string;
  /** الاسم العربي بعد الترجمة (إن وُجد) */
  title_ar?: string;
  cost: number;
  currency: string;
  images: string[];
  colors: Color[];
  sizes: string[];
  in_stock: boolean;
};

/**
 * واجهة المورد: أي مورد جديد (غير SHEIN) يضاف بتنفيذ هذه الدوال فقط،
 * دون أي تغيير في المتجر أو لوحة الإدارة.
 */
export interface SupplierAdapter {
  id: string;
  name: string;
  /** سحب منتجات من رابط قسم أو كلمة بحث */
  importFrom(query: { url?: string; keyword?: string; max: number }): Promise<SupplierProduct[]>;
  /** فحص سعر وتوفر منتج واحد قبل الشراء */
  check(supplierUrl: string): Promise<Pick<SupplierProduct, 'cost' | 'in_stock'> | null>;
}
