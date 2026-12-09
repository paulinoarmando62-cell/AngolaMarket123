import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Copy, ExternalLink, Link2, MousePointerClick, Trash2 } from 'lucide-react';
import type { AffiliateLinkRecord, Product } from '../types';
import { formatAoa } from '../utils/format';

interface AffiliateHubProps {
  user: User | null;
  affiliateCode: string;
  products: Product[];
  links: AffiliateLinkRecord[];
  onRequireAuth: () => Promise<void>;
  onCreateLink: (product: Product) => Promise<string | null>;
  onSimulateClick: (link: AffiliateLinkRecord) => Promise<void>;
  onDeleteLink: (linkId: string) => Promise<void>;
  onOpenSeller: () => void;
}

export function AffiliateHub({
  user,
  affiliateCode,
  products,
  links,
  onRequireAuth,
  onCreateLink,
  onSimulateClick,
  onDeleteLink,
  onOpenSeller,
}: AffiliateHubProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [salesSim, setSalesSim] = useState(12);
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');

  const selectedProd = products.find((p) => p.id === selectedProdId) || products[0] || null;
  const simulatedEarnings = selectedProd
    ? Math.round(((selectedProd.priceAoa * selectedProd.commissionRate) / 100) * salesSim)
    : 0;

  const totalClicks = links.reduce((sum, l) => sum + l.clicks, 0);
  const totalEarnings = links.reduce((sum, l) => sum + l.earningsAoa, 0);
  const avgCommission =
    products.length > 0
      ? Math.round(products.reduce((s, p) => s + p.commissionRate, 0) / products.length)
      : 0;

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
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#C2410C]">
            Programa AngolaMarket Associados
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#14171F] tracking-tight">
            Promove produtos em Angola e ganha até 60% por venda.
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed max-w-2xl">
            Escolhe qualquer produto físico ou curso publicado no catálogo, gera o teu link
            exclusivo e partilha no WhatsApp, Instagram ou TikTok. Cada compra registada com o teu
            código fica associada à tua conta.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {user ? (
              <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-lg bg-white border border-[#E7E5E0]">
                <span className="text-xs text-[#57534E]">O teu código:</span>
                <span className="font-mono text-sm font-semibold text-[#14171F]">
                  {affiliateCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('code', affiliateCode)}
                  className="text-xs font-semibold text-[#C2410C] hover:underline cursor-pointer"
                >
                  {copiedId === 'code' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-5 py-3 rounded-lg bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] transition-colors cursor-pointer"
              >
                Entrar para Ativar Conta de Afiliado
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#14171F]">
              Simulador de Comissões
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              Estima o teu ganho mensal com vendas orgânicas ou tráfego pago.
            </p>
          </div>

          {products.length === 0 ? (
            <div className="py-4 text-xs text-[#57534E] space-y-3">
              <p>Ainda não existem produtos publicados no catálogo para simular comissões.</p>
              <button
                type="button"
                onClick={onOpenSeller}
                className="px-4 py-2 rounded-lg bg-[#14171F] text-white text-xs font-semibold cursor-pointer"
              >
                Publicar Primeiro Produto
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#14171F] mb-1">
                  Produto para promover
                </label>
                <select
                  value={selectedProd?.id || ''}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E0] text-sm bg-white focus:outline-none focus:border-[#C2410C]"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.commissionRate}%)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#14171F]">Vendas por mês</span>
                  <span className="font-mono font-semibold text-[#C2410C] tabular-nums">
                    {salesSim} vendas
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={salesSim}
                  onChange={(e) => setSalesSim(Number(e.target.value))}
                  className="w-full accent-[#C2410C]"
                />
              </div>

              <div className="pt-4 border-t border-[#E7E5E0] flex items-baseline justify-between">
                <span className="text-xs text-[#57534E]">Rendimento estimado</span>
                <span className="font-display text-2xl font-bold text-[#14171F] tabular-nums">
                  {formatAoa(simulatedEarnings)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="text-xs text-[#57534E]">Links Gerados</div>
          <div className="font-display text-2xl font-bold text-[#14171F] mt-1 tabular-nums">
            {links.length}
          </div>
        </div>
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="text-xs text-[#57534E]">Cliques Registados</div>
          <div className="font-display text-2xl font-bold text-[#14171F] mt-1 tabular-nums">
            {totalClicks}
          </div>
        </div>
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="text-xs text-[#57534E]">Comissão Média</div>
          <div className="font-display text-2xl font-bold text-[#14171F] mt-1 tabular-nums">
            {avgCommission}%
          </div>
        </div>
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="text-xs text-[#57534E]">Comissões Acumuladas</div>
          <div className="font-display text-2xl font-bold text-[#C2410C] mt-1 tabular-nums">
            {formatAoa(totalEarnings)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#14171F]">
              Catálogo Disponível para Afiliação
            </h2>
            <span className="text-xs text-[#57534E] tabular-nums">{products.length} ofertas</span>
          </div>

          {products.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#57534E] space-y-3">
              <p>Sem produtos publicados no momento. Publica um artigo no painel Vender.</p>
              <button
                type="button"
                onClick={onOpenSeller}
                className="px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
              >
                Ir para Painel do Vendedor
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E0]">
              {products.map((product) => {
                const commissionAoa = Math.round((product.priceAoa * product.commissionRate) / 100);
                return (
                  <div
                    key={product.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#14171F] truncate">
                        {product.title}
                      </div>
                      <div className="text-xs text-[#57534E] mt-0.5 tabular-nums">
                        Preço: {formatAoa(product.priceAoa)} · Comissão: {product.commissionRate}% (
                        <strong className="text-[#14171F]">{formatAoa(commissionAoa)}</strong>)
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={creatingId === product.id}
                      onClick={() => handleGenerate(product)}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14171F] text-white text-xs font-semibold hover:bg-[#C2410C] transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
                    >
                      {copiedId === product.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Gerar & Guardar Link</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7E5E0]">
            <h2 className="font-display text-lg font-bold text-[#14171F]">
              Os Meus Links Rastreados
            </h2>
          </div>

          {!user ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-[#57534E]">
                Inicia sessão para guardar e acompanhar cliques dos teus links de afiliado.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-4 py-2 rounded-lg bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
              >
                Entrar com Google
              </button>
            </div>
          ) : links.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#57534E]">
              Ainda não guardaste links rastreados. Seleciona um produto ao lado para gerar o teu
              link.
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E0]">
              {links.map((link) => {
                const shareUrl = `${window.location.origin}/?ref=${link.affiliateCode}&prod=${link.productId}`;
                return (
                  <div key={link.id} className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#14171F]">
                          {link.productTitle}
                        </div>
                        <div className="text-xs text-[#57534E] tabular-nums mt-0.5">
                          {link.clicks} cliques · {link.commissionRate}% comissão
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteLink(link.id)}
                        aria-label="Eliminar link"
                        className="text-[#78716C] hover:text-rose-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(link.id, shareUrl)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#E7E5E0] text-xs font-semibold text-[#14171F] hover:bg-[#FAF9F7] cursor-pointer"
                      >
                        {copiedId === link.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === link.id ? 'Copiado' : 'Copiar Link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSimulateClick(link)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E7E5E0] text-xs font-semibold text-[#57534E] hover:text-[#14171F] cursor-pointer"
                        title="Registar clique de teste"
                      >
                        <MousePointerClick className="w-3.5 h-3.5" />
                        <span>+1 Clique</span>
                      </button>
                      <a
                        href={shareUrl}
                        className="p-2 rounded-lg border border-[#E7E5E0] text-[#57534E] hover:text-[#14171F]"
                        aria-label="Abrir link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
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
