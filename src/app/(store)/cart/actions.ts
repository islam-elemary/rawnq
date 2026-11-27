'use server';
import { createOrder } from '@/lib/data';
import type { NewOrderInput } from '@/lib/types';

export async function placeOrder(input: NewOrderInput): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  try {
    const id = await createOrder(input);
    return { ok: true, id };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'حدث خطأ، حاول مرة أخرى' };
  }
}
