-- رونق: تحديث 002 — رقم الموديل (spu) وإمكانية حذف المنتجات
alter table products add column if not exists spu text;
create index if not exists products_spu_idx on products (supplier, spu);
alter table order_items drop constraint if exists order_items_product_id_fkey;
alter table order_items add constraint order_items_product_id_fkey
  foreign key (product_id) references products(id) on delete set null;
