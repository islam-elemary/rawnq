import type { Color } from '../types.ts';

/** منتج كما يأتي من أي مورد، بعد توحيد الحقول. */
export type SupplierProduct = {
  supplier: string;
  supplier_product_id: string;
  /** رقم الموديل المشترك بين الألوان */
  spu?: string;
  supplier_url: string;
  title_src: string;
  /** الاسم العربي بعد الترجمة (إن وُجد) */
  title_ar?: string;
  cost: number;
  currency: string;
  /** سعر المورد قبل الخصم (إن كان عليه عرض) */
  list_cost?: number;
  images: string[];
  colors: Color[];
  sizes: string[];
  in_stock: boolean;
  /** false = يُستورد مخفيًا للمراجعة (بيانات ناقصة) */
  active?: boolean;
  /** بيانات للفلترة فقط — لا تُحفظ في قاعدة البيانات */
  meta?: { rating?: number; reviews?: number; discount?: number; color?: string };
};

export type ImportQuery = {
  url?: string;
  keyword?: string;
  max: number;
  /** ترتيب نتائج المورد */
  sort?: 'recommended' | 'price_asc' | 'price_desc';
  /** فلتر سريع على قائمة القسم قبل سحب التفاصيل (يوفّر التكلفة) */
  accept?: (p: SupplierProduct) => boolean;
  /** فلتر بعد سحب التفاصيل (مثل المقاسات المطلوبة) */
  acceptDetailed?: (p: SupplierProduct) => boolean;
  /** أقصى عدد ألوان (منتجات مستقلة) لكل موديل */
  maxColors?: number;
  /** عدد ألوان الموديل الموجودة مسبقًا في المتجر */
  existingColors?: (spu: string) => number;
};

export type ImportResult = { items: SupplierProduct[]; scanned: number; matched: number; /** أسباب استبعاد منتجات بعينها */ notes?: string[] };

/**
 * واجهة المورد: أي مورد جديد (غير SHEIN) يضاف بتنفيذ هذه الدوال فقط،
 * دون أي تغيير في المتجر أو لوحة الإدارة.
 */
export interface SupplierAdapter {
  id: string;
  name: string;
  /** سحب منتجات من رابط قسم مع فلاتر */
  importFrom(query: ImportQuery): Promise<ImportResult>;
  /** فحص عدة منتجات دفعة واحدة (أرخص وأسرع) — النتيجة حسب رقم المنتج عند المورد */
  checkMany?(urls: string[]): Promise<Map<string, Pick<SupplierProduct, 'cost' | 'in_stock' | 'sizes' | 'images' | 'list_cost' | 'currency'>>>;
  /** فحص سعر وتوفر منتج واحد قبل الشراء */
  check(supplierUrl: string): Promise<Pick<SupplierProduct, 'cost' | 'in_stock'> | null>;
}
