import { Plus } from 'lucide-react';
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
  const typeLabel = product.productType === 'digital' ? 'Digital' : 'Físico';

  return (
    <article
      className="group bg-white border border-[#E7E5E0] rounded-xl overflow-hidden flex flex-col transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(20,23,31,0.14)]"
    >
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C] cursor-pointer"
        aria-label={`Ver detalhes de ${product.title}`}
      >
        <ProductMedia product={product} className="aspect-[4/3] w-full" />
      </button>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase text-[#78716C] mb-1.5">
            <span className="truncate">{CATEGORY_LABELS[product.category]}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">{typeLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left focus-visible:outline-none focus-visible:underline cursor-pointer"
          >
            <h3 className="text-base font-semibold text-[#14171F] leading-snug line-clamp-2 group-hover:text-[#C2410C] transition-colors">
              {product.title}
            </h3>
          </button>

          <p className="mt-1.5 text-xs text-[#57534E] truncate">
            {product.sellerName} · {product.provinceOrigin}
          </p>
        </div>

        <div className="pt-3 border-t border-[#F3F1EC] flex items-end justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold text-[#14171F] tabular-nums">
                {formatAoa(product.priceAoa)}
              </span>
              {product.compareAtPriceAoa && product.compareAtPriceAoa > product.priceAoa && (
                <span className="text-xs text-[#A8A29E] line-through tabular-nums">
                  {formatAoa(product.compareAtPriceAoa)}
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#57534E] mt-0.5 tabular-nums">
              Comissão afiliado: {product.commissionRate}% ({formatAoa(commissionAoa)})
            </div>
          </div>

          <button
            type="button"
            onClick={() => onQuickAdd(product)}
            disabled={product.stock <= 0}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14171F] text-white text-xs font-semibold hover:bg-[#C2410C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Adicionar</span>
          </button>
        </div>
      </div>
    </article>
  );
}
