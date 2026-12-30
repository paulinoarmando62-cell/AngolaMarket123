import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Ban,
  Check,
  Copy,
  Lock,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import type { Product, UserProfile } from '../types';
import {
  AFFILIATE_MODE_LABELS,
  CATEGORY_LABELS,
  formatAoa,
  PRODUCT_CONDITION_LABELS,
} from '../utils/format';
import { ProductMedia } from './ProductMedia';
import { ProductReviewsSection, StarRatingDisplay } from './ProductReviewsSection';
import { ResolvedImage } from './ResolvedImage';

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
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [reviewStats, setReviewStats] = useState<{ average: number; count: number }>({
    average: 0,
    count: 0,
  });

  const availableStock = product ? Math.max(0, Math.floor(product.stock || 0)) : 0;
  const maxQty = product
    ? product.productType === 'digital'
      ? Math.min(5, availableStock)
      : Math.min(20, availableStock)
    : 0;

  useEffect(() => {
    setActivePhotoIndex(0);
    setQuantity(availableStock > 0 ? 1 : 0);
    setSelectedVariant(product?.variants?.[0] || '');
    setReviewStats({ average: 0, count: 0 });
  }, [product?.id, product?.variants, availableStock]);

  const handleStatsChange = useCallback((stats: { average: number; count: number }) => {
    setReviewStats(stats);
  }, []);

  if (!product) return null;

  const isOutOfStock = availableStock <= 0;
  const gallery =
    product.imageUrls && product.imageUrls.length > 0
      ? product.imageUrls.slice(0, 3)
      : product.imageUrl
        ? [product.imageUrl]
        : [];
  const activeUrl = gallery[activePhotoIndex] || gallery[0];

  const commissionAoa = Math.round((product.priceAoa * product.commissionRate) / 100);
  const isNoAffiliate = product.affiliateMode === 'nenhuma';
  const isClosedAffiliate =
    product.affiliateMode === 'fechada' && product.sellerId !== user?.uid;
  const isAffiliateRestricted = isOutOfStock || isClosedAffiliate || isNoAffiliate;
  const conditionText = product.condition
    ? PRODUCT_CONDITION_LABELS[product.condition]
    : 'Novo (Lacrado / Sem uso)';
  const affModeInfo = AFFILIATE_MODE_LABELS[product.affiliateMode || 'aberta'];

  const handleCopyAffiliate = async () => {
    if (isAffiliateRestricted) return;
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
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D9E2F3] shrink-0 bg-white gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#475569]">
            <span className="text-[#0B4FD9] font-semibold">
              {CATEGORY_LABELS[product.category]}
            </span>
            {product.subcategory && (
              <>
                <span aria-hidden="true">&rsaquo;</span>
                <span>{product.subcategory}</span>
              </>
            )}
            {product.subcategoryArea && (
              <>
                <span aria-hidden="true">&rsaquo;</span>
                <span>{product.subcategoryArea}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do produto"
            className="p-2 rounded-lg text-[#475569] hover:text-[#0F1E3D] hover:bg-[#EFF4FF] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2">
            <div className="bg-[#EFF4FF] p-6 flex flex-col items-center justify-center gap-3">
              <div className="relative w-full">
                <ProductMedia
                  product={product}
                  overrideUrl={activeUrl}
                  className={`w-full aspect-[4/3] rounded-xl overflow-hidden ${
                    isOutOfStock ? 'grayscale-[40%] opacity-80' : ''
                  }`}
                />
                {isOutOfStock && (
                  <div className="absolute inset-0 bg-[#0B2252]/45 rounded-xl flex items-center justify-center">
                    <span className="px-4 py-2 rounded-lg bg-[#0B2252] border border-white/25 text-white text-sm font-bold uppercase tracking-wider shadow-lg">
                      Esgotado
                    </span>
                  </div>
                )}
              </div>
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
                      <ResolvedImage
                        src={url}
                        alt={`${product.title} — foto ${idx + 1}`}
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

                <div className="mt-4 flex flex-wrap items-baseline gap-3">
                  <span className="text-3xl font-bold text-[#0F1E3D] tabular-nums">
                    {formatAoa(product.priceAoa)}
                  </span>
                  {product.compareAtPriceAoa && product.compareAtPriceAoa > product.priceAoa && (
                    <span className="text-base text-[#64748B] line-through tabular-nums">
                      {formatAoa(product.compareAtPriceAoa)}
                    </span>
                  )}
                  <span
                    className={`ml-auto text-xs font-bold px-2.5 py-1 rounded-md border tabular-nums ${
                      isOutOfStock
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : availableStock <= 5
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {isOutOfStock
                      ? 'Esgotado (0 un.)'
                      : `${availableStock} unidade${availableStock === 1 ? '' : 's'} disponíve${
                          availableStock === 1 ? 'l' : 'is'
                        }`}
                  </span>
                </div>

                <p className="mt-4 text-sm text-[#475569] leading-relaxed">{product.description}</p>

                {/* Variantes */}
                {product.variants && product.variants.length > 0 && (
                  <div className="mt-4 space-y-1.5">
                    <div className="text-xs font-semibold text-[#0F1E3D]">
                      Variantes disponíveis:
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {product.variants.map((variant) => (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                            selectedVariant === variant
                              ? 'border-[#0B4FD9] bg-[#EFF4FF] text-[#0B4FD9]'
                              : 'border-[#D9E2F3] bg-white text-[#334155] hover:border-[#93C5FD]'
                          }`}
                        >
                          {variant}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Especificações do Produto */}
                <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-xl border border-[#D9E2F3] bg-[#F5F8FF] p-3.5 text-xs">
                  {product.brand && (
                    <div>
                      <span className="text-[#64748B]">Marca: </span>
                      <strong className="text-[#0F1E3D]">{product.brand}</strong>
                    </div>
                  )}
                  {product.model && (
                    <div>
                      <span className="text-[#64748B]">Modelo: </span>
                      <strong className="text-[#0F1E3D]">{product.model}</strong>
                    </div>
                  )}
                  <div>
                    <span className="text-[#64748B]">Estado: </span>
                    <strong className="text-[#0F1E3D]">{conditionText}</strong>
                  </div>
                  {product.productType === 'fisico' && (
                    <div>
                      <span className="text-[#64748B]">Peso: </span>
                      <strong className="text-[#0F1E3D] tabular-nums">
                        {typeof product.weightKg === 'number' ? `${product.weightKg} kg` : 'N/D'}
                      </strong>
                    </div>
                  )}
                  <div className="col-span-2">
                    <span className="text-[#64748B]">Afiliação: </span>
                    <strong className={isNoAffiliate ? 'text-[#475569]' : 'text-[#0B4FD9]'}>
                      {affModeInfo.label}
                    </strong>
                  </div>
                  {product.originAddress && (
                    <div className="col-span-2 flex items-start gap-1.5 pt-1 border-t border-[#D9E2F3]">
                      <MapPin className="w-3.5 h-3.5 text-[#0B4FD9] shrink-0 mt-0.5" />
                      <span>
                        <span className="text-[#64748B]">Origem de saída: </span>
                        <strong className="text-[#0F1E3D]">
                          {product.provinceOrigin} — {product.originAddress}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-4 border-t border-[#D9E2F3] space-y-2.5 text-xs text-[#334155]">
                  <div className="flex items-center gap-2.5">
                    <Truck className="w-4 h-4 text-[#0B4FD9] shrink-0" aria-hidden="true" />
                    <span>
                      {product.productType === 'digital'
                        ? 'Entrega digital instantânea após confirmação de pagamento'
                        : 'De momento só fazemos entregas nas províncias de Luanda e Icolo e Bengo (24–48h)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#0B4FD9] shrink-0" aria-hidden="true" />
                    <span>
                      <strong>Paga apenas no acto da entrega se quiseres</strong> (Cash on
                      Delivery), ou antecipa por Multicaixa Express, PayPay e Referência
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-[#D9E2F3]">
                {isOutOfStock ? (
                  <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold text-center">
                    Este produto esgotou de momento (0 unidades disponíveis).
                  </div>
                ) : (
                  <div className="text-xs text-[#475569] tabular-nums">
                    Disponibilidade imediata:{' '}
                    <strong className="text-[#0F1E3D]">
                      {availableStock} unidade{availableStock === 1 ? '' : 's'}
                    </strong>
                    {maxQty < availableStock
                      ? ` (máximo de ${maxQty} por encomenda)`
                      : ''}
                  </div>
                )}
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center border border-[#D9E2F3] rounded-lg bg-[#F5F8FF]">
                    <button
                      type="button"
                      disabled={isOutOfStock || quantity <= 1}
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Diminuir quantidade"
                      className="p-2.5 text-[#0F1E3D] hover:bg-[#EFF4FF] disabled:opacity-40 disabled:cursor-not-allowed rounded-l-lg cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 text-sm font-semibold tabular-nums">
                      {isOutOfStock ? 0 : quantity}
                    </span>
                    <button
                      type="button"
                      disabled={isOutOfStock || quantity >= maxQty}
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      aria-label="Aumentar quantidade"
                      className="p-2.5 text-[#0F1E3D] hover:bg-[#EFF4FF] disabled:opacity-40 disabled:cursor-not-allowed rounded-r-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (isOutOfStock || quantity <= 0) return;
                      onAddToCart(product, Math.min(quantity, availableStock));
                      onClose();
                    }}
                    disabled={isOutOfStock}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                  >
                    <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isOutOfStock
                        ? 'Produto Esgotado'
                        : `Comprar · ${formatAoa(product.priceAoa * quantity)}`}
                    </span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-[#475569] tabular-nums">
                    {isNoAffiliate ? (
                      <span className="inline-flex items-center gap-1 text-[#475569]">
                        <Ban className="w-3.5 h-3.5" />
                        <span>Sem afiliados neste produto (venda direta)</span>
                      </span>
                    ) : isOutOfStock ? (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Afiliação restrita até reposição de stock</span>
                      </span>
                    ) : isClosedAffiliate ? (
                      <span className="inline-flex items-center gap-1 text-[#475569]">
                        <Lock className="w-3.5 h-3.5 text-[#0B2252]" />
                        <span>Afiliação fechada pelo produtor</span>
                      </span>
                    ) : (
                      <>
                        AngolaMarket Associados: ganha{' '}
                        <strong className="text-[#0F1E3D]">{product.commissionRate}%</strong> (
                        {formatAoa(commissionAoa)}/venda)
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAffiliate}
                    disabled={generating || isAffiliateRestricted}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
                  >
                    {isNoAffiliate ? (
                      <>
                        <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sem Afiliados</span>
                      </>
                    ) : isOutOfStock ? (
                      <>
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Afiliação Restrita</span>
                      </>
                    ) : isClosedAffiliate ? (
                      <>
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Afiliação Fechada</span>
                      </>
                    ) : copiedLink ? (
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
