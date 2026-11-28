-- رونق: تحديث 006 — تقييمات العملاء بعد الشراء
create table if not exists reviews (
  id bigserial primary key,
  order_id bigint not null references orders(id) on delete cascade,
  product_id text not null,
  spu text,                             -- لتجميع تقييمات ألوان نفس الموديل
  name text not null,
  rating int not null check (rating between 1 and 5),
  comment text,
  approved boolean not null default true,
  coupon_code text,                     -- كوبون الشكر الممنوح للعميل
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);
create index if not exists reviews_spu_idx on reviews (spu);
alter table reviews enable row level security;
grant all privileges on reviews to service_role;
grant usage, select on all sequences in schema public to service_role;
