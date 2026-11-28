-- رونق | RAWNQ — قاعدة البيانات
-- شغّل هذا الملف مرة واحدة في Supabase > SQL Editor

create table if not exists settings (
  id int primary key default 1 check (id = 1),
  exchange_rate numeric not null default 50,        -- سعر صرف عملة المورد إلى الجنيه
  fx_buffer numeric not null default 0.04,          -- هامش أمان سعر الصرف
  intl_shipping_per_item numeric not null default 0,-- الشحن الدولي لكل قطعة (جنيه)
  customs_pct numeric not null default 0,           -- الجمارك والضرائب كنسبة من التكلفة
  packaging_per_item numeric not null default 0,    -- التغليف لكل قطعة (جنيه)
  local_delivery_per_item numeric not null default 0, -- تكلفة المندوب لكل قطعة (جنيه)
  returns_reserve_pct numeric not null default 0.05,-- احتياطي الرفض والمرتجعات
  min_sale_price numeric not null default 100,      -- أقل سعر بيع مسموح
  price_alert_pct numeric not null default 0.05,    -- تنبيه ارتفاع سعر الشراء
  updated_at timestamptz not null default now()
);
insert into settings (id) values (1) on conflict do nothing;

create table if not exists categories (
  slug text primary key,
  name_ar text not null,
  margin numeric not null,            -- الهامش على سعر البيع (0.30 = 30%)
  sort int not null default 0
);
insert into categories (slug, name_ar, margin, sort) values
  ('women', 'ملابس نسائية', 0.30, 1),
  ('men', 'ملابس رجالية', 0.25, 2),
  ('kids', 'ملابس أطفال', 0.25, 3),
  ('accessories', 'إكسسوارات', 0.40, 4),
  ('bags', 'حقائب', 0.35, 5),
  ('sale', 'عروض وتصفية', 0.15, 6),
  ('default', 'افتراضي', 0.20, 99)
on conflict (slug) do nothing;

create table if not exists delivery_areas (
  id serial primary key,
  name_ar text not null unique,
  active boolean not null default true
);
insert into delivery_areas (name_ar) values ('مركز أشمون'), ('مركز منوف'), ('شبين الكوم')
on conflict do nothing;

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  supplier text not null default 'shein',
  supplier_product_id text,
  spu text,                           -- رقم الموديل المشترك بين ألوانه
  supplier_url text,
  title_ar text not null,
  title_src text,
  category text not null default 'default' references categories(slug),
  cost numeric not null,              -- سعر الشراء بعملة المورد
  currency text not null default 'USD',
  images text[] not null default '{}',
  colors jsonb not null default '[]', -- [{ "name": "أسود", "hex": "#111" }]
  sizes jsonb not null default '[]',  -- ["S","M","L"]
  in_stock boolean not null default true,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (supplier, supplier_product_id)
);

create table if not exists orders (
  id bigserial primary key,
  customer_name text not null,
  phone text not null,
  area text not null,
  address text not null,
  notes text,
  status text not null default 'pending_confirmation',
  total numeric not null,
  total_cost numeric not null,
  governorate text,
  payment_method text default 'cod',   -- cod | instapay
  deposit numeric default 0,           -- المقدّم المطلوب (30% للدفع عند الاستلام، أو الإجمالي لإنستاباي)
  free_shipping boolean default false,
  shipping_fee numeric default 0,
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id bigserial primary key,
  order_id bigint not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  title text not null,
  color text,
  size text,
  qty int not null default 1,
  unit_price numeric not null,
  unit_cost numeric not null,
  supplier_url text
);

create table if not exists order_events (
  id bigserial primary key,
  order_id bigint not null references orders(id) on delete cascade,
  status text not null,
  at timestamptz not null default now()
);

-- كل الوصول يتم من الخادم بمفتاح service role؛ نغلق الوصول العام
alter table settings enable row level security;
alter table categories enable row level security;
alter table delivery_areas enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_events enable row level security;

-- صلاحيات مفتاح الخادم (service_role) على الجداول
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;

create index if not exists products_spu_idx on products (supplier, spu);

create table if not exists shipping_zones (
  slug text primary key,
  name_ar text not null,
  fee numeric not null,
  governorates text[] not null default '{}',
  sort int not null default 0
);
alter table shipping_zones enable row level security;
grant all privileges on shipping_zones to service_role;
insert into shipping_zones (slug, name_ar, fee, governorates, sort) values
  ('courier', 'مناطق مندوب رونق (أشمون، منوف، شبين الكوم)', 30, '{}', 0),
  ('cairo', 'القاهرة الكبرى', 65, '{القاهرة,الجيزة,القليوبية}', 1),
  ('delta', 'الإسكندرية والدلتا', 70, '{الإسكندرية,المنوفية,الغربية,الدقهلية,الشرقية,كفر الشيخ,البحيرة,دمياط}', 2),
  ('canal', 'مدن القناة', 80, '{بورسعيد,الإسماعيلية,السويس}', 3),
  ('upper', 'الصعيد', 95, '{الفيوم,بني سويف,المنيا,أسيوط,سوهاج,قنا,الأقصر,أسوان}', 4),
  ('remote', 'المناطق النائية', 120, '{البحر الأحمر,الوادي الجديد,مطروح,شمال سيناء,جنوب سيناء}', 5)
on conflict (slug) do nothing;
alter table orders add column if not exists shipping_fee numeric default 0;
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

alter table settings add column if not exists fx_auto boolean not null default true;
alter table settings add column if not exists fx_buy numeric;
alter table settings add column if not exists fx_sell numeric;
alter table settings add column if not exists fx_source text;
alter table settings add column if not exists fx_updated_at timestamptz;

alter table products add column if not exists list_cost numeric;      -- سعر المورد قبل الخصم (بنفس عملة cost)
alter table products add column if not exists cost_override numeric;  -- تكلفتك الفعلية بالجنيه (تتجاوز سعر المورد)
