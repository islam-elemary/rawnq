-- رونق: تحديث 007 — حسابات العملاء وطلبات الاسترجاع وتاريخ التسليم
create table if not exists customers (
  phone text primary key,               -- 01xxxxxxxxx
  name text not null,
  created_at timestamptz not null default now(),
  last_login timestamptz not null default now()
);
create table if not exists returns (
  id bigserial primary key,
  order_id bigint not null references orders(id) on delete cascade,
  product_id text not null,
  title text not null,
  phone text not null,
  qty int not null default 1,
  kind text not null default 'refund',  -- refund | exchange
  reason text not null,
  note text,
  status text not null default 'requested',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists returns_phone_idx on returns (phone);
alter table orders add column if not exists delivered_at timestamptz;
update orders o set delivered_at = e.at
  from (select order_id, max(at) at from order_events where status = 'delivered' group by order_id) e
  where o.id = e.order_id and o.delivered_at is null;
alter table customers enable row level security;
alter table returns enable row level security;
grant all privileges on customers, returns to service_role;
grant usage, select on all sequences in schema public to service_role;
