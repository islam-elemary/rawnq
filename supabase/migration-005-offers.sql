-- رونق: تحديث 005 — العروض والتخفيضات وكوبونات الخصم
alter table products add column if not exists discount_pct numeric default 0;
alter table products add column if not exists discount_until timestamptz;
alter table categories add column if not exists discount_pct numeric default 0;
alter table categories add column if not exists discount_until timestamptz;
alter table orders add column if not exists discount numeric default 0;
alter table orders add column if not exists coupon_code text;

create table if not exists coupons (
  code text primary key,              -- بحروف كبيرة
  kind text not null default 'percent', -- percent | fixed
  value numeric not null,
  min_order numeric not null default 0,
  expires_at timestamptz,
  max_uses int,
  uses int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table coupons enable row level security;
grant all privileges on coupons to service_role;
