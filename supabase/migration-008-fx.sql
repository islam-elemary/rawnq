-- رونق: تحديث 008 — التحديث التلقائي لسعر الصرف من البنك الأهلي المصري
alter table settings add column if not exists fx_auto boolean not null default true;
alter table settings add column if not exists fx_buy numeric;
alter table settings add column if not exists fx_sell numeric;
alter table settings add column if not exists fx_source text;
alter table settings add column if not exists fx_updated_at timestamptz;
