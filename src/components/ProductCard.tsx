import { Heart, Plus, Star } from 'lucide-react'
import { discountPercent, formatPrice, type Product } from '../data/products'
import { GarmentArt } from './GarmentArt'

type Props = {
  product: Product
  dark?: boolean
  favorite: boolean
  onToggleFavorite: (id: string) => void
  onQuickView: (product: Product) => void
  onAdd: (product: Product) => void
  onView3D: (product: Product) => void
}

export function ProductCard({ product, dark = false, favorite, onToggleFavorite, onQuickView, onAdd, onView3D }: Props) {
  const discount = discountPercent(product)
const isAccesorios = product.category === 'Accesorios'
  return (
    <article className={`product-card${dark ? ' product-card--dark' : ''}`}>
      <div className="product-card__media" style={{ backgroundColor: product.tile }}>
        {discount > 0 && <span className="product-card__discount">-{discount}%</span>}
        <button
          type="button"
          className={`icon-round product-card__fav${favorite ? ' is-active' : ''}`}
          aria-label={favorite ? `Quitar ${product.name} de favoritos` : `Guardar ${product.name} en favoritos`}
          aria-pressed={favorite}
          onClick={() => onToggleFavorite(product.id)}
        >
          <Heart size={18} strokeWidth={2} fill={favorite ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          className={`product-card__art${product.imageUrl ? ' has-image' : ''}`}
          onClick={() => onQuickView(product)}
          aria-label={`Ver ${product.name}`}
        >
          {product.imageUrl ? (
            <img src={product.imageUrl} alt="" loading="lazy" />
          ) : (
            <GarmentArt art={product.art} label={product.name} />
          )}
        </button>
        <button type="button" className="product-card__add" onClick={() => onAdd(product)}>
          <Plus size={16} strokeWidth={2.5} />
          <span>Añadir</span>
        </button>
        {isAccesorios ? null : (
          <button
            type="button"
            className={`product-card__view3d ${!isAccesorios ? 'visible' : ''}`}
            onClick={() => onView3D(product)}
            aria-label={`Ver ${product.name} en 3D`}
            title="Ver en 3D"
          >
            <svg
              viewBox="0 0 24 24"
              width={18}
              height={18}
              aria-hidden="true"
              style={{ color: '#1c2a8f' }}
            >
              <path
                d="M8 12h.8l1.2 2H5l0.7 1.6 1.7-1.5h5.8l1.2 2H19l-1.5 1.5-1.3-2H10l-0.7 1.6-1.7-1.5H5l1.2-2ZM8 4v12h8V4H8Zm4.3 6.8l-1.6 1.2H18l-1.1-2H7l1.6-1.2ZM11 15h2v-2h-2v2Zm3-8h2v-2h-2v2Zm-5.5 5.5l1.6-1.2 1.4 2H12l-1.7-1.5Z"
              />
            </svg>
          </button>
        )}
      </div>

      <div className="product-card__info">
        <div className="product-card__meta">
          <span>{product.category}</span>
          <span className="product-card__rating" aria-label={`Calificación ${product.rating} de 5`}>
            <Star size={13} fill="currentColor" strokeWidth={0} />
            {product.rating.toFixed(1)}
            <span className="product-card__reviews">({product.reviews})</span>
          </span>
        </div>
        <h3 className="product-card__name">
          <button type="button" onClick={() => onQuickView(product)}>{product.name}</button>
        </h3>
        <div className="product-card__price">
          <strong>{formatPrice(product.price)}</strong>
          {product.oldPrice && <s>{formatPrice(product.oldPrice)}</s>}
        </div>
        {dark && product.stockLeft !== undefined && (
          <p className="product-card__stock">Solo quedan {product.stockLeft} unidades</p>
        )}
      </div>
    </article>
  )
}
