import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Ban,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  MousePointerClick,
  Search,
  Trash2,
} from 'lucide-react';
import type { AffiliateLinkRecord, Product, ProductCategory } from '../types';
import { CATEGORY_LABELS, formatAoa } from '../utils/format';
import { ProductMedia } from './ProductMedia';

interface AffiliateHubProps {
  user: User | null;
  canSell?: boolean;
  affiliateCode: string;
  products: Product[];
  links: AffiliateLinkRecord[];
  onRequireAuth: () => Promise<void>;
  onCreateLink: (product: Product) => Promise<string | null>;
  onSimulateClick: (link: AffiliateLinkRecord) => Promise<void>;
  onDeleteLink: (linkId: string) => Promise<void>;
  onOpenSeller: () => void;
  onSelectProduct?: (product: Product) => void;
}

export function AffiliateHub({
  user,
  canSell = true,
  affiliateCode,
  products,
  links,
  onRequireAuth,
  onCreateLink,
  onSimulateClick,
  onDeleteLink,
  onOpenSeller,
  onSelectProduct,
}: AffiliateHubProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [salesSim, setSalesSim] = useState(12);
  const eligibleProducts = useMemo(
    () => products.filter((p) => p.affiliateMode !== 'nenhuma'),
    [products]
  );

  const [selectedProdId, setSelectedProdId] = useState(
    () => eligibleProducts.find((p) => (p.stock || 0) > 0)?.id || eligibleProducts[0]?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'todos'>('todos');

  const selectedProd =
    eligibleProducts.find((p) => p.id === selectedProdId) || eligibleProducts[0] || null;
  const simulatedEarnings = selectedProd
    ? Math.round(((selectedProd.priceAoa * selectedProd.commissionRate) / 100) * salesSim)
    : 0;

  const totalClicks = links.reduce((sum, l) => sum + l.clicks, 0);
  const totalEarnings = links.reduce((sum, l) => sum + l.earningsAoa, 0);
  const avgCommission =
    eligibleProducts.length > 0
      ? Math.round(
          eligibleProducts.reduce((s, p) => s + p.commissionRate, 0) / eligibleProducts.length
        )
      : 0;

  const filteredOffers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return eligibleProducts.filter((p) => {
      if (categoryFilter !== 'todos' && p.category !== categoryFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.sellerName} ${p.description} ${p.brand || ''} ${p.model || ''} ${p.subcategory || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [eligibleProducts, searchQuery, categoryFilter]);

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2200);
  };

  const handleGenerate = async (product: Product) => {
    setCreatingId(product.id);
    try {
      const url = await onCreateLink(product);
      if (url) {
        await handleCopy(product.id, url);
      }
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
            Para Afiliados · Vitrine de Produtos
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F1E3D] tracking-tight">
            Promove produtos em Angola e ganha até 60% por venda.
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-2xl">
            Explora a vitrine abaixo com todos os produtos disponíveis para afiliação, escolhe os
            que oferecem maior comissão e partilha o teu link exclusivo no WhatsApp, Instagram ou
            TikTok.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {user ? (
              <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-lg bg-white border border-[#D9E2F3]">
                <span className="text-xs text-[#475569]">O teu código:</span>
                <span className="font-mono text-sm font-semibold text-[#0F1E3D]">
                  {affiliateCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('code', affiliateCode)}
                  className="text-xs font-semibold text-[#0B4FD9] hover:underline cursor-pointer"
                >
                  {copiedId === 'code' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-5 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
              >
                Entrar para Ativar Conta de Afiliado
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#D9E2F3] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
              Simulador de Comissões
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Estima o teu ganho mensal com vendas orgânicas ou tráfego pago.
            </p>
          </div>

          {eligibleProducts.length === 0 ? (
            <div className="py-4 text-xs text-[#475569] space-y-3">
              <p>Ainda não existem produtos disponíveis para afiliação no catálogo.</p>
              {canSell && (
                <button
                  type="button"
                  onClick={onOpenSeller}
                  className="px-4 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
                >
                  Cadastrar Primeiro Produto
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Produto para promover
                </label>
                <select
                  value={selectedProd?.id || ''}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
                >
                  {eligibleProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.commissionRate}%)
                      {(p.stock || 0) <= 0 ? ' · Esgotado' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#0F1E3D]">Vendas por mês</span>
                  <span className="font-mono font-semibold text-[#0B4FD9] tabular-nums">
                    {salesSim} vendas
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={salesSim}
                  onChange={(e) => setSalesSim(Number(e.target.value))}
                  className="w-full accent-[#0B4FD9]"
                />
              </div>

              <div className="pt-4 border-t border-[#D9E2F3] flex items-baseline justify-between">
                <span className="text-xs text-[#475569]">Rendimento estimado</span>
                <span className="font-display text-2xl font-bold text-[#0F1E3D] tabular-nums">
                  {formatAoa(simulatedEarnings)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#475569]">Links Gerados</div>
          <div className="font-display text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {links.length}
          </div>
        </div>
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#475569]">Cliques Registados</div>
          <div className="font-display text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {totalClicks}
          </div>
        </div>
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#475569]">Comissão Média</div>
          <div className="font-display text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {avgCommission}%
          </div>
        </div>
        <div className="bg-[#0B4FD9] text-white rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="text-xs text-white/80">Comissões Acumuladas</div>
          <div className="font-display text-2xl font-bold text-white mt-1 tabular-nums">
            {formatAoa(totalEarnings)}
          </div>
        </div>
      </div>

      {/* Affiliate Showcase Grid + Tracked Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
                  Vitrine de Produtos para Afiliação
                </h2>
                <p className="text-xs text-[#475569]">
                  Todos os produtos ativos disponíveis para promover e lucrar.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0B4FD9] tabular-nums">
                {filteredOffers.length} produto(s)
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Procurar produto para afiliar..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#D9E2F3] text-xs focus:outline-none focus:border-[#0B4FD9]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as ProductCategory | 'todos')}
                className="px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold bg-white focus:outline-none focus:border-[#0B4FD9]"
              >
                {(Object.keys(CATEGORY_LABELS) as Array<ProductCategory | 'todos'>).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredOffers.length === 0 ? (
            <div className="bg-white border border-[#D9E2F3] rounded-xl p-8 text-center text-sm text-[#475569] space-y-3">
              <p>
                {eligibleProducts.length === 0
                  ? 'Sem produtos disponíveis para afiliação no momento.'
                  : 'Nenhum produto encontrado com esses filtros.'}
              </p>
              {eligibleProducts.length === 0 && canSell && (
                <button
                  type="button"
                  onClick={onOpenSeller}
                  className="px-4 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
                >
                  Cadastrar Produto
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {filteredOffers.map((product) => {
                const commissionAoa = Math.round((product.priceAoa * product.commissionRate) / 100);
                const availableStock = Math.max(0, Math.floor(product.stock || 0));
                const isOutOfStock = availableStock <= 0;
                const isClosed =
                  product.affiliateMode === 'fechada' && product.sellerId !== user?.uid;
                const isRestricted = isOutOfStock || isClosed;
                return (
                  <article
                    key={product.id}
                    className={`bg-white border rounded-xl overflow-hidden flex flex-col justify-between ${
                      isOutOfStock ? 'border-rose-200 bg-rose-50/15' : 'border-[#D9E2F3]'
                    }`}
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectProduct?.(product)}
                        className="relative w-full text-left cursor-pointer block"
                      >
                        <ProductMedia
                          product={product}
                          className={`aspect-[16/10] w-full ${
                            isOutOfStock ? 'grayscale-[45%] opacity-75' : ''
                          }`}
                        />
                        {isOutOfStock && (
                          <div className="absolute inset-0 bg-[#0B2252]/45 flex items-center justify-center">
                            <span className="px-3 py-1.5 rounded-lg bg-[#0B2252] border border-white/25 text-white text-xs font-bold uppercase tracking-wider shadow">
                              Esgotado · Afiliação Restrita
                            </span>
                          </div>
                        )}
                      </button>
                      <div className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#475569]">
                          <span className="font-semibold text-[#0B4FD9] truncate">
                            {CATEGORY_LABELS[product.category]}
                            {product.subcategory ? ` › ${product.subcategory}` : ''}
                          </span>
                          <span
                            className={`shrink-0 font-semibold ${
                              isOutOfStock ? 'text-rose-700' : ''
                            }`}
                          >
                            {isOutOfStock
                              ? 'Afiliação Restrita'
                              : product.affiliateMode === 'fechada'
                                ? 'Fechada'
                                : 'Aberta'}
                          </span>
                        </div>
                        <h3 className="font-display text-sm font-bold text-[#0F1E3D] line-clamp-2">
                          {product.title}
                        </h3>
                        <div className="flex items-baseline justify-between pt-1 text-xs tabular-nums">
                          <span className="text-[#475569]">
                            Preço: <strong className="text-[#0F1E3D]">{formatAoa(product.priceAoa)}</strong>
                          </span>
                          <span className="font-bold text-[#0B4FD9]">
                            Comissão: {product.commissionRate}% ({formatAoa(commissionAoa)})
                          </span>
                        </div>
                        <div className="text-[11px] tabular-nums pt-0.5">
                          {isOutOfStock ? (
                            <span className="text-rose-700 font-semibold">
                              Sem stock · Disponível novamente quando houver reposição
                            </span>
                          ) : (
                            <span className="text-[#64748B]">
                              Stock disponível: {availableStock} un.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-2 border-t border-[#EFF4FF] flex items-center gap-2">
                      {onSelectProduct && (
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          className="px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer min-h-[38px]"
                        >
                          Ver
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={creatingId === product.id || isRestricted}
                        onClick={() => handleGenerate(product)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] disabled:bg-[#E2E8F0] disabled:text-[#475569] disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
                      >
                        {isOutOfStock ? (
                          <>
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Afiliação Restrita (Esgotado)</span>
                          </>
                        ) : isClosed ? (
                          <>
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Afiliação Fechada</span>
                          </>
                        ) : copiedId === product.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Link Copiado</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Afiliar-se & Copiar Link</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#D9E2F3]">
            <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
              Os Meus Links Rastreados
            </h2>
          </div>

          {!user ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-sm text-[#475569]">
                Inicia sessão para guardar e acompanhar cliques dos teus links de afiliado.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-4 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
              >
                Entrar com Google
              </button>
            </div>
          ) : links.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#475569]">
              Ainda não guardaste links rastreados. Seleciona um produto na vitrine para gerar o
              teu link.
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {links.map((link) => {
                const shareUrl = `${window.location.origin}/?ref=${link.affiliateCode}&prod=${link.productId}`;
                const linkedProduct = products.find((p) => p.id === link.productId);
                const linkProductNoAffiliate = linkedProduct?.affiliateMode === 'nenhuma';
                const linkProductOutOfStock =
                  linkedProduct !== undefined && Math.max(0, Math.floor(linkedProduct.stock || 0)) <= 0;
                const linkDisabled = linkProductNoAffiliate || linkProductOutOfStock;
                return (
                  <div key={link.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#0F1E3D]">
                          {link.productTitle}
                        </div>
                        <div className="text-xs text-[#475569] tabular-nums mt-0.5">
                          {link.clicks} cliques · {link.commissionRate}% comissão
                        </div>
                        {linkProductNoAffiliate ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569] mt-1">
                            <Ban className="w-3 h-3" aria-hidden="true" />
                            <span>Sem afiliados · Desativado pelo vendedor</span>
                          </div>
                        ) : linkProductOutOfStock ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 mt-1">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>Esgotado · Afiliação restrita até reposição</span>
                          </div>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteLink(link.id)}
                        aria-label="Eliminar link"
                        className="text-[#64748B] hover:text-rose-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={linkDisabled}
                        onClick={() => handleCopy(link.id, shareUrl)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {linkProductNoAffiliate ? (
                          <Ban className="w-3.5 h-3.5 text-[#475569]" />
                        ) : linkProductOutOfStock ? (
                          <Lock className="w-3.5 h-3.5 text-rose-700" />
                        ) : copiedId === link.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {linkProductNoAffiliate
                            ? 'Sem Afiliados'
                            : linkProductOutOfStock
                              ? 'Afiliação Restrita'
                              : copiedId === link.id
                                ? 'Copiado'
                                : 'Copiar Link'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={linkDisabled}
                        onClick={() => onSimulateClick(link)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#475569] hover:text-[#0B4FD9] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                        title="Registar clique de teste"
                      >
                        <MousePointerClick className="w-3.5 h-3.5" />
                        <span>+1</span>
                      </button>
                      {!linkDisabled && (
                        <a
                          href={shareUrl}
                          className="p-2 rounded-lg border border-[#D9E2F3] text-[#475569] hover:text-[#0B4FD9]"
                          aria-label="Abrir link"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
