import { useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, doc, getDocs, limit, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  PackageCheck,
  ShoppingBag,
  TicketPercent,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { CouponRecord, OrderItemRecord, OrderRecord } from '../types';
import {
  DELIVERY_TIER_LABELS,
  formatAoa,
  formatDeliverySchedule,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  STARTER_COUPONS,
  type CouponCandidate,
} from '../utils/format';

interface PurchasesAndCouponsViewProps {
  mode: 'purchases' | 'coupons';
  user: User | null;
  orders: OrderRecord[];
  coupons: CouponRecord[];
  onSignIn: () => Promise<void>;
  onOrderCancelled: () => Promise<void>;
  onApplyCouponToCart: (code: string) => void;
  onGoToCatalog: () => void;
}

export function PurchasesAndCouponsView({
  mode,
  user,
  orders,
  coupons,
  onSignIn,
  onOrderCancelled,
  onApplyCouponToCart,
  onGoToCatalog,
}: PurchasesAndCouponsViewProps) {
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItemRecord[]>>({});
  const [loadingItemsId, setLoadingItemsId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleToggleItems = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(orderId);
    if (orderItemsMap[orderId]) return;

    setLoadingItemsId(orderId);
    try {
      const snap = await getDocs(query(collection(db, 'orders', orderId, 'items'), limit(50)));
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderItemRecord, 'id'>),
      }));
      setOrderItemsMap((prev) => ({ ...prev, [orderId]: items }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `orders/${orderId}/items`);
    } finally {
      setLoadingItemsId(null);
    }
  };

  const handleCancelOrder = async (order: OrderRecord) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      await onOrderCancelled();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  const handleCopyCoupon = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const displayCoupons: CouponCandidate[] =
    coupons.length > 0 ? coupons.filter((c) => c.active) : STARTER_COUPONS;

  if (!user) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-md mx-auto bg-white border border-[#D9E2F3] rounded-2xl p-8 text-center space-y-4">
          {mode === 'purchases' ? (
            <ShoppingBag className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          ) : (
            <TicketPercent className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          )}
          <h1 className="font-display text-2xl font-bold text-[#0F1E3D]">
            {mode === 'purchases' ? 'Minhas Compras' : 'Meus Cupons'}
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            {mode === 'purchases'
              ? 'Inicia sessão para acompanhar o estado das tuas compras e pagamentos em Angola.'
              : 'Inicia sessão para consultar e aplicar cupons de desconto nas tuas compras.'}
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
          >
            Entrar com Conta Google
          </button>
        </div>
      </section>
    );
  }

  if (mode === 'coupons') {
    const usedCodes = new Set(
      orders.map((o) => o.couponCode?.toUpperCase()).filter((c): c is string => Boolean(c))
    );

    return (
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        <div className="border-b border-[#D9E2F3] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
              Compras · Descontos & Benefícios
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
              Meus Cupons
            </h1>
            <p className="text-sm text-[#475569] mt-1">
              Copia ou aplica diretamente um cupão no carrinho para obteres desconto imediato na
              tua compra.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToCatalog}
            className="self-start sm:self-auto px-4 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
          >
            Explorar Produtos
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayCoupons.map((coupon) => {
            const alreadyUsed = usedCodes.has(coupon.code.toUpperCase());
            return (
              <div
                key={coupon.id}
                className="bg-white border border-[#D9E2F3] rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-[#0B4FD9] bg-[#EFF4FF] px-3 py-1 rounded-lg border border-[#BFDBFE]">
                      {coupon.code}
                    </span>
                    <span className="text-xs font-semibold text-[#475569] tabular-nums">
                      {coupon.discountType === 'percent'
                        ? `-${coupon.discountValue}%`
                        : `-${formatAoa(coupon.discountValue)}`}
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-bold text-[#0F1E3D] pt-1">
                    {coupon.title}
                  </h2>
                  <p className="text-xs text-[#475569] leading-relaxed">{coupon.description}</p>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    Compra mínima: {formatAoa(coupon.minOrderAoa)}
                    {coupon.expiresLabel ? ` · ${coupon.expiresLabel}` : ''}
                  </div>
                  {alreadyUsed && (
                    <div className="text-[11px] font-semibold text-emerald-700">
                      Já utilizado numa encomenda anterior
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-[#EFF4FF]">
                  <button
                    type="button"
                    onClick={() => handleCopyCoupon(coupon.code)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer min-h-[40px]"
                  >
                    {copiedCode === coupon.code ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onApplyCouponToCart(coupon.code)}
                    className="flex-1 px-4 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer min-h-[40px]"
                  >
                    Aplicar no Carrinho
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="border-b border-[#D9E2F3] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
            Compras · Histórico de Encomendas
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
            Minhas Compras ({orders.length})
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Consulta todos os pedidos que realizaste no AngolaMarket e acompanha a entrega.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToCatalog}
          className="self-start sm:self-auto px-4 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
        >
          Continuar a Comprar
        </button>
      </div>

      <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D9E2F3] flex items-center gap-2">
          <PackageCheck className="w-5 h-5 text-[#0B4FD9]" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#0F1E3D]">Encomendas Realizadas</h2>
        </div>

        {orders.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#475569]">
              Ainda não efetuaste nenhuma compra nesta conta.
            </p>
            <button
              type="button"
              onClick={onGoToCatalog}
              className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
            >
              Ver Catálogo
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#D9E2F3]">
            {orders.map((order) => {
              const statusInfo = ORDER_STATUS_LABELS[order.status];
              const canCancel = order.status === 'pending' || order.status === 'paid';
              const isExpanded = expandedOrderId === order.id;
              const items = orderItemsMap[order.id] || [];
              return (
                <div key={order.id} className="p-5 sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-sm font-bold text-[#0F1E3D]">
                        {order.orderCode}
                      </div>
                      <div className="text-xs text-[#475569] mt-0.5">
                        {order.itemsCount} {order.itemsCount === 1 ? 'artigo' : 'artigos'} ·{' '}
                        {PAYMENT_METHOD_LABELS[order.paymentMethod].name} · {order.province}
                        {order.couponCode ? ` · Cupão: ${order.couponCode}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${statusInfo.tone}`}
                      >
                        {statusInfo.label}
                      </span>
                      <span className="font-bold text-sm text-[#0F1E3D] tabular-nums">
                        {formatAoa(order.totalAoa)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569] pt-2 border-t border-[#EFF4FF]">
                    <span>
                      Entrega:{' '}
                      {order.deliveryMunicipality && order.deliveryNeighborhood
                        ? `${order.deliveryMunicipality} · ${order.deliveryNeighborhood}${
                            order.deliveryTier
                              ? ` (${DELIVERY_TIER_LABELS[order.deliveryTier].shortLabel})`
                              : ''
                          } — `
                        : ''}
                      {order.deliveryAddress}
                      {(order.deliveryDay || order.deliveryDate) && (
                        <>
                          {' '}· Agendado:{' '}
                          <strong className="text-[#0B4FD9] tabular-nums">
                            {formatDeliverySchedule(order.deliveryDay, order.deliveryDate)}
                          </strong>
                        </>
                      )}
                    </span>
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => handleToggleItems(order.id)}
                        className="inline-flex items-center gap-1 font-semibold text-[#0F1E3D] hover:text-[#0B4FD9] cursor-pointer"
                      >
                        <span>{isExpanded ? 'Ocultar artigos' : 'Ver artigos'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(order)}
                          className="text-rose-700 font-semibold hover:underline cursor-pointer"
                        >
                          Cancelar Pedido
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-2 pt-3 border-t border-[#EFF4FF] space-y-2 text-xs">
                      {loadingItemsId === order.id ? (
                        <div className="text-[#475569]">A carregar artigos...</div>
                      ) : items.length === 0 ? (
                        <div className="text-[#475569]">Sem detalhes de artigos registados.</div>
                      ) : (
                        items.map((it) => (
                          <div
                            key={it.id}
                            className="flex items-center justify-between text-[#0F1E3D]"
                          >
                            <span>
                              {it.quantity}× {it.title}
                            </span>
                            <span className="font-semibold tabular-nums">
                              {formatAoa(it.lineTotalAoa)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
