-- رونق: تحديث 009 — التكلفة بسعر عرض المورد + تكلفة فعلية يدوية
alter table products add column if not exists list_cost numeric;      -- سعر المورد قبل الخصم (بنفس عملة cost)
alter table products add column if not exists cost_override numeric;  -- تكلفتك الفعلية بالجنيه (تتجاوز سعر المورد)
