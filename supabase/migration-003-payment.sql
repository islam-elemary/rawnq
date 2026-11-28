-- رونق: تحديث 003 — طرق الدفع والمحافظات والشحن المجاني
alter table orders add column if not exists governorate text;
alter table orders add column if not exists payment_method text default 'cod';
alter table orders add column if not exists deposit numeric default 0;
alter table orders add column if not exists free_shipping boolean default false;
