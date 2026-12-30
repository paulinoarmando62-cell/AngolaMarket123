import { ShoppingBag } from 'lucide-react';
import type { Product } from '../types';
import { CATEGORY_LABELS, formatAoa } from '../utils/format';
import { ProductMedia } from './ProductMedia';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export function ProductCard({ product, onSelect, onQuickAdd }: ProductCardProps) {
  const commissionAoa = Math.round((product.priceAoa * product.commissionRate) / 100);
  const availableStock = Math.max(0, Math.floor(product.stock || 0));
  const isOutOfStock = availableStock <= 0;

  return (
    <article
      className={`group bg-white border border-[#D9E2F3] rounded-xl overflow-hidden flex flex-col transition-all duration-200 ease-out ${
        isOutOfStock
          ? 'opacity-90'
          : 'hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(11,79,217,0.18)]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="relative block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B4FD9] cursor-pointer"
        aria-label={`Ver detalhes de ${product.title}`}
      >
        <ProductMedia
          product={product}
          className={`aspect-[4/3] w-full ${isOutOfStock ? 'grayscale-[40%] opacity-75' : ''}`}
        />
        {isOutOfStock && (
          <div className="absolute inset-0 bg-[#0B2252]/45 flex items-center justify-center p-3">
            <span className="px-3.5 py-1.5 rounded-lg bg-[#0B2252] border border-white/25 text-white text-xs font-bold uppercase tracking-wider shadow-md">
              Esgotado
            </span>
          </div>
        )}
      </button>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#475569] mb-1.5">
            <span className="font-medium text-[#0B4FD9] truncate">
              {CATEGORY_LABELS[product.category]}
            </span>
            <span className="shrink-0">
              {product.productType === 'digital' ? 'Digital' : product.provinceOrigin}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left focus-visible:outline-none focus-visible:underline cursor-pointer"
          >
            <h3 className="font-display text-base font-bold text-[#0F1E3D] leading-snug line-clamp-2 group-hover:text-[#0B4FD9] transition-colors">
              {product.title}
            </h3>
          </button>
          {(product.brand || product.subcategory) && (
            <div className="text-[11px] text-[#64748B] truncate mt-1">
              {[product.brand, product.model, product.subcategory].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-[#EFF4FF] flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold text-[#0F1E3D] tabular-nums">
                {formatAoa(product.priceAoa)}
              </span>
              {product.compareAtPriceAoa && product.compareAtPriceAoa > product.priceAoa && (
                <span className="text-xs text-[#64748B] line-through tabular-nums">
                  {formatAoa(product.compareAtPriceAoa)}
                </span>
              )}
            </div>
            <div className="text-xs text-[#475569] mt-0.5 tabular-nums">
              {product.affiliateMode === 'nenhuma'
                ? 'Venda direta (sem afiliados)'
                : `Comissão afiliado: ${product.commissionRate}% (${formatAoa(commissionAoa)})`}
            </div>
            <div
              className={`text-[11px] font-semibold mt-1 tabular-nums ${
                isOutOfStock
                  ? 'text-rose-700'
                  : availableStock <= 5
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {isOutOfStock
                ? 'Esgotado (0 un.)'
                : availableStock <= 5
                  ? `Últimas ${availableStock} unidade${availableStock === 1 ? '' : 's'}`
                  : `${availableStock} un. disponíveis`}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onQuickAdd(product)}
            disabled={isOutOfStock}
            aria-label={
              isOutOfStock
                ? `${product.title} está esgotado`
                : `Adicionar ${product.title} ao carrinho`
            }
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
          >
            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isOutOfStock ? 'Esgotado' : 'Adicionar'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
