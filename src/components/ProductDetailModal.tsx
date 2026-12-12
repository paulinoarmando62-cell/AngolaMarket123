import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Copy, Minus, Plus, ShieldCheck, ShoppingBag, Truck, X } from 'lucide-react';
import type { Product, UserProfile } from '../types';
import { CATEGORY_LABELS, formatAoa } from '../utils/format';
import { ProductMedia } from './ProductMedia';
import { ProductReviewsSection, StarRatingDisplay } from './ProductReviewsSection';

interface ProductDetailModalProps {
  product: Product | null;
  user: User | null;
  profile: UserProfile | null;
  affiliateCode: string;
  onClose: () => void;
  onRequireAuth: () => Promise<void>;
  onAddToCart: (product: Product, quantity: number) => void;
  onGenerateAffiliateLink: (product: Product) => Promise<string | null>;
}

export function ProductDetailModal({
  product,
  user,
  profile,
  affiliateCode,
  onClose,
  onRequireAuth,
  onAddToCart,
  onGenerateAffiliateLink,
}: ProductDetailModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [reviewStats, setReviewStats] = useState<{ average: number; count: number }>({
    average: 0,
    count: 0,
  });

  useEffect(() => {
    setActivePhotoIndex(0);
    setQuantity(1);
    setReviewStats({ average: 0, count: 0 });
  }, [product?.id]);

  const handleStatsChange = useCallback((stats: { average: number; count: number }) => {
    setReviewStats(stats);
  }, []);

  if (!product) return null;

  const gallery =
    product.imageUrls && product.imageUrls.length > 0
      ? product.imageUrls.slice(0, 3)
      : product.imageUrl
        ? [product.imageUrl]
        : [];
  const activeUrl = gallery[activePhotoIndex] || gallery[0];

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
      className="fixed inset-0 z-50 bg-[#0B2252]/60 backdrop-blur-[2px] flex items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="bg-white border-0 sm:border border-[#D9E2F3] rounded-none sm:rounded-2xl max-w-4xl w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D9E2F3] shrink-0 bg-white">
          <div className="flex items-center gap-2 text-xs font-medium text-[#475569]">
            <span>{CATEGORY_LABELS[product.category]}</span>
            <span aria-hidden="true">/</span>
            <span>{product.productType === 'digital' ? 'Produto Digital' : 'Produto Físico'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do produto"
            className="p-2 rounded-lg text-[#475569] hover:text-[#0F1E3D] hover:bg-[#EFF4FF] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2">
            <div className="bg-[#EFF4FF] p-6 flex flex-col items-center justify-center gap-3">
              <ProductMedia
                product={product}
                overrideUrl={activeUrl}
                className="w-full aspect-[4/3] rounded-xl overflow-hidden"
              />
              {gallery.length > 1 && (
                <div className="grid grid-cols-3 gap-2.5 w-full">
                  {gallery.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      aria-label={`Ver foto ${idx + 1}`}
                      className={`aspect-[4/3] rounded-lg overflow-hidden border-2 transition-colors cursor-pointer bg-white ${
                        activePhotoIndex === idx
                          ? 'border-[#0B4FD9]'
                          : 'border-transparent hover:border-[#93C5FD]'
                      }`}
                    >
                      <img
                        src={url}
                        alt={`${product.title} — foto ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 md:p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9] mb-2">
                  {product.sellerName} · {product.provinceOrigin}
                </div>
                <h2
                  id="pdp-title"
                  className="font-display text-2xl font-bold text-[#0F1E3D] leading-tight"
                >
                  {product.title}
                </h2>

                <a
                  href="#pdp-reviews"
                  className="mt-2 inline-flex items-center gap-2 text-xs text-[#475569] hover:text-[#0B4FD9] transition-colors"
                >
                  <StarRatingDisplay rating={reviewStats.average} size="sm" />
                  <span className="tabular-nums font-medium">
                    {reviewStats.count > 0
                      ? `${reviewStats.average.toFixed(1)} (${reviewStats.count} ${
                          reviewStats.count === 1 ? 'avaliação' : 'avaliações'
                        })`
                      : 'Sem avaliações — Ver secção'}
                  </span>
                </a>

                <div className="mt-4 flex items-baseline gap-3">
                  <span className="text-3xl font-bold text-[#0F1E3D] tabular-nums">
                    {formatAoa(product.priceAoa)}
                  </span>
                  {product.compareAtPriceAoa && product.compareAtPriceAoa > product.priceAoa && (
                    <span className="text-base text-[#64748B] line-through tabular-nums">
                      {formatAoa(product.compareAtPriceAoa)}
                    </span>
                  )}
                </div>

                <p className="mt-4 text-sm text-[#475569] leading-relaxed">{product.description}</p>

                <div className="mt-5 pt-5 border-t border-[#D9E2F3] space-y-2.5 text-xs text-[#334155]">
                  <div className="flex items-center gap-2.5">
                    <Truck className="w-4 h-4 text-[#0B4FD9] shrink-0" aria-hidden="true" />
                    <span>
                      {product.productType === 'digital'
                        ? 'Entrega digital instantânea após confirmação de pagamento'
                        : 'Envio expresso em Luanda (24–48h) e restantes províncias de Angola'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#0B4FD9] shrink-0" aria-hidden="true" />
                    <span>
                      Multicaixa Express, PayPay, Referência Bancária ou Pagamento na Entrega
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-[#D9E2F3]">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center border border-[#D9E2F3] rounded-lg bg-[#F5F8FF]">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Diminuir quantidade"
                      className="p-2.5 text-[#0F1E3D] hover:bg-[#EFF4FF] rounded-l-lg cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 text-sm font-semibold tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      aria-label="Aumentar quantidade"
                      className="p-2.5 text-[#0F1E3D] hover:bg-[#EFF4FF] rounded-r-lg cursor-pointer"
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
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                  >
                    <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                    <span>Comprar · {formatAoa(product.priceAoa * quantity)}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-[#475569] tabular-nums">
                    AngolaMarket Associados: ganha{' '}
                    <strong className="text-[#0F1E3D]">{product.commissionRate}%</strong> (
                    {formatAoa(commissionAoa)}/venda)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAffiliate}
                    disabled={generating}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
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

          <ProductReviewsSection
            product={product}
            user={user}
            profile={profile}
            onRequireAuth={onRequireAuth}
            onStatsChange={handleStatsChange}
          />
        </div>
      </div>
    </div>
  );
}
