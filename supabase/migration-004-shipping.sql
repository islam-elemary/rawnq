-- رونق: تحديث 004 — مناطق الشحن وتكلفة التوصيل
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
