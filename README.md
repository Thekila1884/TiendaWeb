# Vestia · Tienda de ropa online

Tienda de moda para Panamá (precios en USD), inspirada en la experiencia de compra de Temu: ofertas con contador, carrito persistente, favoritos, búsqueda instantánea, suscripción a ofertas por correo y checkout contra entrega.

## Ver en local

```bash
npm install
cp .env.example .env   # completa tus credenciales de Supabase
npm run dev
```

Abre `http://127.0.0.1:5199`.

> Si no defines `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`, la tienda funciona en **modo demo**: usa el catálogo local de `src/data/products.ts` y guarda pedidos solo en `localStorage`.

## Backend: Supabase compartido con Cenit

TiendaWeb usa el **mismo proyecto de Supabase que Cenit** (no el de FacturaPro). Para convivir sin chocar con Cenit, todo lo de Vestia lleva el prefijo `vestia_`:

- `supabase/migrations/20261226000000_init.sql`: tablas (`vestia_products`, `vestia_product_variants`, `vestia_coupons`, `vestia_profiles`, `vestia_favorites`, `vestia_newsletter_subscribers`, `vestia_orders`, `vestia_order_items`, `vestia_admin_users`, `vestia_settings`), políticas RLS, funciones (`vestia_create_order`, `vestia_subscribe_newsletter`, `vestia_unsubscribe_newsletter`, `vestia_is_admin`) y bucket `vestia-products`.
- `supabase/seed.sql`: catálogo inicial de 12 prendas. **No crea cupones activos** por ahora.
- `supabase/functions/`: Edge Functions con Resend.
- `supabase/config.toml`: configuración de las funciones.

### 1. Aplicar el SQL en el proyecto compartido

El SQL se ejecuta una sola vez (o cuando haya una migración nueva) en el **SQL Editor** del proyecto de Supabase que comparte Cenit:

1. Copia y ejecuta el contenido de `supabase/migrations/20261226000000_init.sql`.
2. Luego ejecuta `supabase/seed.sql`.
3. En `.env` usa la URL y la **anon public key** del mismo proyecto:

```env
VITE_SUPABASE_URL=https://<ref-del-proyecto>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon_key_publica>
```

Con la CLI de Supabase también se puede: `supabase link --project-ref <ref>` y `supabase db push` (el seed se aplica con `psql` o el SQL Editor). El proyecto ya tiene el bucket `CenIT` de Cenit; Vestia solo usa `vestia-products`.

### 2. Configuración de envío administrada desde la base

La migración crea la fila `store` en `public.vestia_settings` con:

- `free_shipping_from = 40.00` (envío gratis desde $40 en compras, en USD)
- `shipping_cost = 4.90` (costo de envío cuando no se alcanza el mínimo)

Tanto la tienda como la función `vestia_create_order` leen esos valores. El administrador puede cambiarlos desde **Table Editor → vestia_settings** o con SQL:

```sql
update public.vestia_settings
set free_shipping_from = 50.00,
    shipping_cost = 4.90
where id = 'store';
```

La lectura es pública (para mostrar la barra de envío gratis) y solo un administrador autenticado puede modificarla (RLS con `vestia_is_admin()`). El panel visual de administración queda para una fase siguiente; por ahora se gestiona desde Supabase.

### 3. Activar acceso con Google (y enlace mágico por correo)

1. **Authentication → Providers → Google**: activa el proveedor y pega Client ID / Client Secret de Google Cloud.
2. En Google Cloud, agrega como redirect URI autorizado: `https://<ref>.supabase.co/auth/v1/callback`.
3. **Authentication → URL Configuration**: pon la URL pública de la tienda en `Site URL` y agrégala en `Redirect URLs` (además de `http://127.0.0.1:5199` para local).
4. El acceso por correo usa **Magic Link / OTP** (`signInWithOtp`), ya habilitado con el proveedor Email.

Con la sesión iniciada, los favoritos se guardan en `public.vestia_favorites` y los pedidos creados con ese usuario/correo aparecen en **Mis últimos pedidos**.

### 4. Crear un administrador

Después de que tu usuario inicie sesión al menos una vez:

```sql
insert into public.vestia_admin_users (user_id)
select id from auth.users where email = 'tu-correo@ejemplo.com'
on conflict do nothing;
```

Un administrador puede gestionar catálogo, pedidos, configuración de envío, cupones (cuando se reactiven) y fotos en el bucket `vestia-products` desde el dashboard de Supabase (o usando la API con su sesión). Las políticas RLS bloquean escrituras de clientes normales.

### 5. Edge Functions + Resend

Variables/secrets necesarios en Supabase:

```bash
supabase secrets set \
  RESEND_API_KEY="re_..." \
  RESEND_FROM_EMAIL="Vestia <ofertas@tu-dominio.com>" \
  RESEND_REPLY_TO="soporte@tu-dominio.com" \
  SITE_URL="https://tu-tienda.com"
```

Despliegue:

```bash
supabase functions deploy send-order-confirmation
supabase functions deploy newsletter-welcome
supabase functions deploy send-offer-campaign
```

- `send-order-confirmation`: recibe `{ orderId }` y envía la confirmación del pedido con Resend. También acepta payload de Database Webhook `{ record: { id } }`.
- `newsletter-welcome`: recibe `{ email }` y envía el correo de bienvenida con el enlace de baja y el umbral de envío gratis vigente (sin cupón por ahora).
- `send-offer-campaign`: solo administradores; envía una campaña de ofertas a todos los suscriptores activos, cada uno con su enlace `/?baja=<token>` y cabecera `List-Unsubscribe`. El campo opcional `coupon` sigue disponible para cuando se reactiven los cupones.

Ejemplo de campaña (con el JWT de un admin):

```bash
curl -X POST "https://<ref>.supabase.co/functions/v1/send-offer-campaign" \
  -H "Authorization: Bearer <access_token_admin>" \
  -H "Content-Type: application/json" \
  -d '{"subject":"Ofertas de la semana","heading":"Hasta 40% en tu look","body":"Aprovecha los descuentos antes de que termine el día.","ctaLabel":"Ver ofertas","ctaUrl":"https://tu-tienda.com"}'
```

La baja también se procesa al abrir un enlace `/?baja=<token>` en la tienda: llama a `vestia_unsubscribe_newsletter` y limpia la URL.

### Cupones (desactivados por ahora, lógica conservada)

La tienda **no muestra cupones** en esta etapa: no hay campo de cupón en la bolsa, ni descuento automático de look, ni menciones en correos. El seed no inserta cupones activos.

La lógica de backend se conserva para el futuro:

- Tabla `public.vestia_coupons` con su RLS y administración.
- `public.vestia_create_order` sigue validando `coupon` si se envía en el payload y guardando `coupon_code`, `discount` y `coupon`.
- `send-offer-campaign` sigue aceptando el campo opcional `coupon`.
- `send-order-confirmation` sigue mostrando el descuento si un pedido lo tiene.

Para reactivarlos más adelante: inserta cupones en `public.vestia_coupons` (hay un ejemplo comentado en `supabase/seed.sql`), vuelve a habilitar la UI de cupón en la bolsa y el envío del campo `coupon` en el pedido.

## Qué incluye la tienda

- Catálogo desde Supabase (con respaldo local): 12 prendas, filtros por categoría (`Mujer`, `Calzado`, `Accesorios`), orden y búsqueda en vivo.
- Vista rápida con color, talla y cantidad; soporte para fotos reales (`image_url`) o ilustraciones SVG propias.
- Bolsa lateral con cantidades, barra de envío gratis y totales; el umbral de envío gratis y su costo se configuran en `vestia_settings` (por defecto **$40** y **$4.90**).
- Pedido contra entrega: botón **Realizar pedido**, formulario de contacto y ubicación detallada de Panamá (provincia, distrito, corregimiento/barriada, dirección exacta, referencia e indicaciones), validación por campo y confirmación con número `VST-YYMMDD-XXXX`.
- El pedido se calcula y guarda en el servidor mediante `vestia_create_order` (precios, envío y total no se confían al cliente); admite invitados y usuarios con sesión.
- Cuenta con Google o enlace mágico por correo; favoritos sincronizados y últimos pedidos.
- Newsletter con alta en Supabase, correo de bienvenida y baja desde el enlace del correo.
- Favoritos, carrito, datos de entrega y pedidos en modo demo (sin Supabase) guardados en `localStorage`.
- Look completo con las tres piezas sugeridas (sin descuento automático por ahora).
- Contador de ofertas hasta medianoche.
- Diseño adaptable a móviles y tablets (desde 320 px).

## Siguientes fases

1. Panel de administración visual (hoy catálogo, pedidos, configuración de envío y cupones se gestionan desde Supabase).
2. Pagos en línea opcionales (Yappy / tarjeta) y webhooks.
3. Stock por variante (`vestia_product_variants`) y descuento automático al confirmar pedidos.
4. Reactivar cupones en la tienda cuando se decida (la base y la función ya están listas).
