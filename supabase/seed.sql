-- Vestia · catálogo inicial (mismos datos que src/data/products.ts)
-- Se puede ejecutar después de la migración inicial. No sobrescribe cambios
-- hechos desde el panel/admin (on conflict do nothing).
-- Los cupones quedan desactivados por ahora: la tabla public.vestia_coupons y
-- la lógica de cupones en public.vestia_create_order se conservan para el futuro.

insert into public.vestia_products
  (id, name, category, price, old_price, rating, reviews, art, tile, description, colors, sizes, deal, stock_left, collection, sort_order)
values
  (
    'vestido-lino', 'Vestido midi de lino', 'Mujer', 24.90, 39.90, 4.8, 312, 'dress', '#ffd9c9',
    'Corte fluido con cintura marcada y tirantes ajustables. Lino fresco para días largos, ideal para la oficina o la playa.',
    '[{"name":"Coral","hex":"#f2704a"},{"name":"Hueso","hex":"#f1e7d6"},{"name":"Cobalto","hex":"#2b3cff"}]'::jsonb,
    array['XS','S','M','L','XL'], true, 9, 'nueva', 1
  ),
  (
    'blazer-oversize', 'Blazer oversize', 'Mujer', 42.90, 64.90, 4.7, 188, 'blazer', '#d9e4d2',
    'Hombros estructurados y caída holgada. Combínalo con jeans, falda o directamente sobre el vestido.',
    '[{"name":"Crema","hex":"#efe4cf"},{"name":"Negro","hex":"#1d1b21"}]'::jsonb,
    array['S','M','L','XL'], true, 6, 'nueva', 2
  ),
  (
    'camisa-lino', 'Camisa oversize de lino', 'Mujer', 28.90, 44.90, 4.6, 241, 'shirt', '#d7e6fb',
    'Lino liviano con botones nacarados y caída holgada. Combina con jeans, falda o shorts y respira en el calor.',
    '[{"name":"Blanco","hex":"#f7f5f0"},{"name":"Arena","hex":"#d9c7aa"},{"name":"Azul cielo","hex":"#9dc0e8"}]'::jsonb,
    array['XS','S','M','L','XL'], true, 12, 'esencial', 3
  ),
  (
    'zapatillas-urbanas', 'Zapatillas urbanas', 'Calzado', 36.90, 54.90, 4.8, 420, 'sneakers', '#efe9df',
    'Piel sintética suave, suela de goma antideslizante y plantilla acolchada. Livianas para el día entero.',
    '[{"name":"Blanco","hex":"#f4f1ea"},{"name":"Hueso","hex":"#e5d9c5"}]'::jsonb,
    array['35','36','37','38','39','40','41','42'], true, 15, 'esencial', 4
  ),
  (
    'falda-plisada', 'Falda plisada midi', 'Mujer', 22.90, null, 4.7, 154, 'skirt', '#f3d8e4',
    'Pliegues permanentes y pretina elástica. Cae justo debajo de la rodilla y acompaña cada paso.',
    '[{"name":"Negro","hex":"#1b1a1f"},{"name":"Vino","hex":"#7a2b3a"}]'::jsonb,
    array['XS','S','M','L'], false, null, 'nueva', 5
  ),
  (
    'top-punto', 'Top de punto acanalado', 'Mujer', 16.90, null, 4.5, 132, 'top', '#dcd6ff',
    'Tejido acanalado elástico con escote cuadrado. Queda perfecto solo o debajo de una chaqueta.',
    '[{"name":"Lila","hex":"#9a8cf0"},{"name":"Blanco","hex":"#f6f3ed"},{"name":"Coral","hex":"#f2704a"}]'::jsonb,
    array['XS','S','M','L'], false, null, 'esencial', 6
  ),
  (
    'cargo-utility', 'Pantalón cargo wide leg', 'Mujer', 34.90, null, 4.5, 126, 'cargo', '#e6dcc5',
    'Tiro alto, pierna ancha y bolsillos laterales con cordón en la cintura. Comodidad sin esfuerzo todo el día.',
    '[{"name":"Oliva","hex":"#6f7a4e"},{"name":"Negro","hex":"#222127"},{"name":"Arena","hex":"#c7b38f"}]'::jsonb,
    array['XS','S','M','L','XL'], false, null, 'nueva', 7
  ),
  (
    'sudadera-sol', 'Sudadera oversize Sol', 'Mujer', 31.90, null, 4.6, 97, 'hoodie', '#ffe7a8',
    'Felpa perchada con capucha forrada, bolsillo canguro y puños acanalados. Abriga sin dar calor de más.',
    '[{"name":"Mantequilla","hex":"#f6d36b"},{"name":"Gris","hex":"#b9b7bd"}]'::jsonb,
    array['XS','S','M','L','XL'], false, null, 'nueva', 8
  ),
  (
    'chaqueta-denim', 'Chaqueta de denim oversize', 'Mujer', 39.90, 54.90, 4.7, 109, 'jacket', '#cfe2ef',
    'Denim rígido con lavado medio, bolsillos en el pecho y botones metálicos. Queda perfecta sobre vestidos y tops.',
    '[{"name":"Azul medio","hex":"#4c6fa8"},{"name":"Azul oscuro","hex":"#2f436b"}]'::jsonb,
    array['XS','S','M','L','XL'], false, null, 'esencial', 9
  ),
  (
    'sandalias-cuero', 'Sandalias de tiras', 'Calzado', 19.90, null, 4.7, 203, 'sandals', '#d3eadf',
    'Tiras suaves con hebilla ajustable y suela plana acolchada. Para el día a día sin sacrificar comodidad.',
    '[{"name":"Camel","hex":"#c28b5c"},{"name":"Negro","hex":"#1e1d22"}]'::jsonb,
    array['35','36','37','38','39','40'], false, null, 'esencial', 10
  ),
  (
    'bolso-tejido', 'Bolso tejido artesanal', 'Accesorios', 27.90, null, 4.8, 176, 'bag', '#ffe4bf',
    'Tejido a mano en fibras naturales con correa de cuero ajustable y forro interior con bolsillo.',
    '[{"name":"Natural","hex":"#d8b078"},{"name":"Café","hex":"#8d5c3a"}]'::jsonb,
    array['Único'], false, null, 'nueva', 11
  ),
  (
    'gafas-sol', 'Gafas de sol retro', 'Accesorios', 12.90, null, 4.6, 88, 'glasses', '#f2d3c7',
    'Montura cuadrada con protección UV400 y bisagras flexibles. Incluye estuche de tela.',
    '[{"name":"Ámbar","hex":"#b8733a"},{"name":"Negro","hex":"#1c1b20"}]'::jsonb,
    array['Único'], false, null, 'esencial', 12
  )
on conflict (id) do nothing;

-- Cupones desactivados por ahora. Para reactivarlos más adelante:
-- insert into public.vestia_coupons (code, percent, label)
-- values
--   ('BIENVENIDA', 15, '15% de descuento en tu primera compra'),
--   ('VESTIA10', 10, '10% de descuento en todo'),
--   ('LOOK15', 15, '15% extra en el look completo')
-- on conflict (code) do nothing;
