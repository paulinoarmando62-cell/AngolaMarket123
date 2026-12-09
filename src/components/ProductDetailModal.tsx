import { useState } from 'react';
import { Check, Copy, Minus, Plus, ShieldCheck, ShoppingBag, Truck, X } from 'lucide-react';
import type { Product } from '../types';
import { CATEGORY_LABELS, formatAoa } from '../utils/format';
import { ProductMedia } from './ProductMedia';

interface ProductDetailModalProps {
  product: Product | null;
  affiliateCode: string;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onGenerateAffiliateLink: (product: Product) => Promise<string | null>;
}

export function ProductDetailModal({
  product,
  affiliateCode,
  onClose,
  onAddToCart,
  onGenerateAffiliateLink,
}: ProductDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [generating, setGenerating] = useState(false);

  if (!product) return null;

  const commissionAoa = Math.round((product.priceAoa * product.commissionRate) / 100);
  const maxQty = product.productType === 'digital' ? 5 : Math.max(1, Math.min(20, product.stock));

  const handleCopyAffiliate = async () => {
    setGenerating(true);
    try {
      const link = await onGenerateAffiliateLink(product);
      const urlToCopy =
        link || `${window.location.origin}/?ref=${affiliateCode}&prod=${product.id}`;
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#14171F]/60 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="bg-white border border-[#E7E5E0] rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E5E0]">
          <div className="flex items-center gap-2 text-xs font-medium text-[#57534E]">
            <span>{CATEGORY_LABELS[product.category]}</span>
            <span aria-hidden="true">/</span>
            <span>{product.productType === 'digital' ? 'Produto Digital' : 'Produto Físico'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do produto"
            className="p-2 rounded-lg text-[#57534E] hover:text-[#14171F] hover:bg-[#F3F1EC] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="bg-[#F3F1EC] p-6 flex items-center justify-center">
            <ProductMedia product={product} className="w-full aspect-[4/3] rounded-xl overflow-hidden" />
          </div>

          <div className="p-6 md:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#C2410C] mb-2">
                {product.sellerName} · {product.provinceOrigin}
              </div>
              <h2 id="pdp-title" className="font-display text-2xl font-bold text-[#14171F] leading-tight">
                {product.title}
              </h2>

              <div className="mt-4 flex items-baseline gap-3">
                <span className="text-3xl font-bold text-[#14171F] tabular-nums">
                  {formatAoa(product.priceAoa)}
                </span>
                {product.compareAtPriceAoa && product.compareAtPriceAoa > product.priceAoa && (
                  <span className="text-base text-[#A8A29E] line-through tabular-nums">
                    {formatAoa(product.compareAtPriceAoa)}
                  </span>
                )}
              </div>

              <p className="mt-4 text-sm text-[#57534E] leading-relaxed">{product.description}</p>

              <div className="mt-5 pt-5 border-t border-[#E7E5E0] space-y-2.5 text-xs text-[#44403C]">
                <div className="flex items-center gap-2.5">
                  <Truck className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
                  <span>
                    {product.productType === 'digital'
                      ? 'Entrega digital instantânea após confirmação de pagamento'
                      : 'Envio expresso em Luanda (24–48h) e restantes províncias de Angola'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#C2410C] shrink-0" aria-hidden="true" />
                  <span>
                    Multicaixa Express, PayPay, Referência Bancária ou Pagamento na Entrega
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E7E5E0]">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center border border-[#E7E5E0] rounded-lg bg-[#FAF9F7]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Diminuir quantidade"
                    className="p-2.5 text-[#14171F] hover:bg-[#F3F1EC] rounded-l-lg cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 text-sm font-semibold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="Aumentar quantidade"
                    className="p-2.5 text-[#14171F] hover:bg-[#F3F1EC] rounded-r-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onAddToCart(product, quantity);
                    onClose();
                  }}
                  disabled={product.stock <= 0}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                  <span>Comprar · {formatAoa(product.priceAoa * quantity)}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <span className="text-xs text-[#57534E] tabular-nums">
                  AngolaMarket Associados: ganha{' '}
                  <strong className="text-[#14171F]">{product.commissionRate}%</strong> (
                  {formatAoa(commissionAoa)}/venda)
                </span>
                <button
                  type="button"
                  onClick={handleCopyAffiliate}
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E7E5E0] bg-white text-xs font-semibold text-[#14171F] hover:bg-[#FAF9F7] transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Link Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Promover como Afiliado</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
