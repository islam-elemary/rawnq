import type { SupplierAdapter } from './types.ts';
import { sheinApify } from './shein-apify.ts';
import { temuApify } from './temu-apify.ts';

/** سجل الموردين — لإضافة مورد جديد: أنشئ ملفًا ينفذ SupplierAdapter وأضفه هنا. */
export const suppliers: Record<string, SupplierAdapter> = {
  [sheinApify.id]: sheinApify,
  [temuApify.id]: temuApify,
};

export function getSupplier(id: string): SupplierAdapter {
  const s = suppliers[id];
  if (!s) throw new Error(`مورد غير معروف: ${id}`);
  return s;
}
