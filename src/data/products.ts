export type Category = 'Mujer' | 'Calzado' | 'Accesorios'

export type ArtKey =
  | 'dress'
  | 'blazer'
  | 'shirt'
  | 'cargo'
  | 'skirt'
  | 'hoodie'
  | 'sneakers'
  | 'sandals'
  | 'bag'
  | 'glasses'
  | 'top'
  | 'jacket'

export type Product = {
  id: string
  name: string
  category: Category
  price: number
  oldPrice?: number
  rating: number
  reviews: number
  art: ArtKey
  tile: string
  description: string
  colors: { name: string; hex: string }[]
  sizes: string[]
  deal?: boolean
  stockLeft?: number
  collection?: 'nueva' | 'esencial'
  imageUrl?: string
}

export const CATEGORIES: { name: Category; art: ArtKey; tile: string; note: string }[] = [
  { name: 'Mujer', art: 'dress', tile: '#ffd9c9', note: 'Vestidos, blazers y más' },
  { name: 'Calzado', art: 'sneakers', tile: '#d3eadf', note: 'Para caminar todo el día' },
  { name: 'Accesorios', art: 'bag', tile: '#ffe4bf', note: 'El detalle que completa' },
]

export const PRODUCTS: Product[] = [
  {
    id: 'vestido-lino',
    name: 'Vestido midi de lino',
    category: 'Mujer',
    price: 24.9,
    oldPrice: 39.9,
    rating: 4.8,
    reviews: 312,
    art: 'dress',
    tile: '#ffd9c9',
    description:
      'Corte fluido con cintura marcada y tirantes ajustables. Lino fresco para días largos, ideal para la oficina o la playa.',
    colors: [
      { name: 'Coral', hex: '#f2704a' },
      { name: 'Hueso', hex: '#f1e7d6' },
      { name: 'Cobalto', hex: '#2b3cff' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    deal: true,
    stockLeft: 9,
    collection: 'nueva',
  },
  {
    id: 'blazer-oversize',
    name: 'Blazer oversize',
    category: 'Mujer',
    price: 42.9,
    oldPrice: 64.9,
    rating: 4.7,
    reviews: 188,
    art: 'blazer',
    tile: '#d9e4d2',
    description:
      'Hombros estructurados y caída holgada. Combínalo con jeans, falda o directamente sobre el vestido.',
    colors: [
      { name: 'Crema', hex: '#efe4cf' },
      { name: 'Negro', hex: '#1d1b21' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
    deal: true,
    stockLeft: 6,
    collection: 'nueva',
  },
  {
    id: 'camisa-lino',
    name: 'Camisa oversize de lino',
    category: 'Mujer',
    price: 28.9,
    oldPrice: 44.9,
    rating: 4.6,
    reviews: 241,
    art: 'shirt',
    tile: '#d7e6fb',
    description:
      'Lino liviano con botones nacarados y caída holgada. Combina con jeans, falda o shorts y respira en el calor.',
    colors: [
      { name: 'Blanco', hex: '#f7f5f0' },
      { name: 'Arena', hex: '#d9c7aa' },
      { name: 'Azul cielo', hex: '#9dc0e8' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    deal: true,
    stockLeft: 12,
    collection: 'esencial',
  },
  {
    id: 'zapatillas-urbanas',
    name: 'Zapatillas urbanas',
    category: 'Calzado',
    price: 36.9,
    oldPrice: 54.9,
    rating: 4.8,
    reviews: 420,
    art: 'sneakers',
    tile: '#efe9df',
    description:
      'Piel sintética suave, suela de goma antideslizante y plantilla acolchada. Livianas para el día entero.',
    colors: [
      { name: 'Blanco', hex: '#f4f1ea' },
      { name: 'Hueso', hex: '#e5d9c5' },
    ],
    sizes: ['35', '36', '37', '38', '39', '40', '41', '42'],
    deal: true,
    stockLeft: 15,
    collection: 'esencial',
  },
  {
    id: 'falda-plisada',
    name: 'Falda plisada midi',
    category: 'Mujer',
    price: 22.9,
    rating: 4.7,
    reviews: 154,
    art: 'skirt',
    tile: '#f3d8e4',
    description:
      'Pliegues permanentes y pretina elástica. Cae justo debajo de la rodilla y acompaña cada paso.',
    colors: [
      { name: 'Negro', hex: '#1b1a1f' },
      { name: 'Vino', hex: '#7a2b3a' },
    ],
    sizes: ['XS', 'S', 'M', 'L'],
    collection: 'nueva',
  },
  {
    id: 'top-punto',
    name: 'Top de punto acanalado',
    category: 'Mujer',
    price: 16.9,
    rating: 4.5,
    reviews: 132,
    art: 'top',
    tile: '#dcd6ff',
    description:
      'Tejido acanalado elástico con escote cuadrado. Queda perfecto solo o debajo de una chaqueta.',
    colors: [
      { name: 'Lila', hex: '#9a8cf0' },
      { name: 'Blanco', hex: '#f6f3ed' },
      { name: 'Coral', hex: '#f2704a' },
    ],
    sizes: ['XS', 'S', 'M', 'L'],
    collection: 'esencial',
  },
  {
    id: 'cargo-utility',
    name: 'Pantalón cargo wide leg',
    category: 'Mujer',
    price: 34.9,
    rating: 4.5,
    reviews: 126,
    art: 'cargo',
    tile: '#e6dcc5',
    description:
      'Tiro alto, pierna ancha y bolsillos laterales con cordón en la cintura. Comodidad sin esfuerzo todo el día.',
    colors: [
      { name: 'Oliva', hex: '#6f7a4e' },
      { name: 'Negro', hex: '#222127' },
      { name: 'Arena', hex: '#c7b38f' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    collection: 'nueva',
  },
  {
    id: 'sudadera-sol',
    name: 'Sudadera oversize Sol',
    category: 'Mujer',
    price: 31.9,
    rating: 4.6,
    reviews: 97,
    art: 'hoodie',
    tile: '#ffe7a8',
    description:
      'Felpa perchada con capucha forrada, bolsillo canguro y puños acanalados. Abriga sin dar calor de más.',
    colors: [
      { name: 'Mantequilla', hex: '#f6d36b' },
      { name: 'Gris', hex: '#b9b7bd' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    collection: 'nueva',
  },
  {
    id: 'chaqueta-denim',
    name: 'Chaqueta de denim oversize',
    category: 'Mujer',
    price: 39.9,
    oldPrice: 54.9,
    rating: 4.7,
    reviews: 109,
    art: 'jacket',
    tile: '#cfe2ef',
    description:
      'Denim rígido con lavado medio, bolsillos en el pecho y botones metálicos. Queda perfecta sobre vestidos y tops.',
    colors: [
      { name: 'Azul medio', hex: '#4c6fa8' },
      { name: 'Azul oscuro', hex: '#2f436b' },
    ],
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    collection: 'esencial',
  },
  {
    id: 'sandalias-cuero',
    name: 'Sandalias de tiras',
    category: 'Calzado',
    price: 19.9,
    rating: 4.7,
    reviews: 203,
    art: 'sandals',
    tile: '#d3eadf',
    description:
      'Tiras suaves con hebilla ajustable y suela plana acolchada. Para el día a día sin sacrificar comodidad.',
    colors: [
      { name: 'Camel', hex: '#c28b5c' },
      { name: 'Negro', hex: '#1e1d22' },
    ],
    sizes: ['35', '36', '37', '38', '39', '40'],
    collection: 'esencial',
  },
  {
    id: 'bolso-tejido',
    name: 'Bolso tejido artesanal',
    category: 'Accesorios',
    price: 27.9,
    rating: 4.8,
    reviews: 176,
    art: 'bag',
    tile: '#ffe4bf',
    description:
      'Tejido a mano en fibras naturales con correa de cuero ajustable y forro interior con bolsillo.',
    colors: [
      { name: 'Natural', hex: '#d8b078' },
      { name: 'Café', hex: '#8d5c3a' },
    ],
    sizes: ['Único'],
    collection: 'nueva',
  },
  {
    id: 'gafas-sol',
    name: 'Gafas de sol retro',
    category: 'Accesorios',
    price: 12.9,
    rating: 4.6,
    reviews: 88,
    art: 'glasses',
    tile: '#f2d3c7',
    description:
      'Montura cuadrada con protección UV400 y bisagras flexibles. Incluye estuche de tela.',
    colors: [
      { name: 'Ámbar', hex: '#b8733a' },
      { name: 'Negro', hex: '#1c1b20' },
    ],
    sizes: ['Único'],
    collection: 'esencial',
  },
]

export const FREE_SHIPPING_FROM = 40
export const SHIPPING_COST = 4.9

export const formatPrice = (value: number) =>
  `$${(Math.round((value + 1e-9) * 100) / 100).toFixed(2).replace('.00', '')}`

export const discountPercent = (product: Pick<Product, 'price' | 'oldPrice'>) =>
  product.oldPrice ? Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100) : 0
