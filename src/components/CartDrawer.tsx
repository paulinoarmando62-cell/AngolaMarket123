import { useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { CartItem, OrderRecord, PaymentMethod, UserPrivateInfo } from '../types';
import { ANGOLA_PROVINCES, formatAoa, PAYMENT_METHOD_LABELS, sanitizeId } from '../utils/format';
import { ProductMedia } from './ProductMedia';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  user: User | null;
  privateInfo: UserPrivateInfo | null;
  initialReferralCode: string;
  onClose: () => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onRequireAuth: () => Promise<void>;
  onOrderCreated: (order: OrderRecord) => void;
}

export function CartDrawer({
  open,
  items,
  user,
  privateInfo,
  initialReferralCode,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onRequireAuth,
  onOrderCreated,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [buyerName, setBuyerName] = useState(user?.displayName || '');
  const [buyerPhone, setBuyerPhone] = useState(privateInfo?.phone || '');
  const [province, setProvince] = useState(privateInfo?.province || 'Luanda');
  const [deliveryAddress, setDeliveryAddress] = useState(privateInfo?.address || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('multicaixa_express');
  const [affiliateCode, setAffiliateCode] = useState(initialReferralCode);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  if (!open) return null;

  const subtotalAoa = items.reduce((sum, item) => sum + item.product.priceAoa * item.quantity, 0);
  const hasPhysical = items.some((i) => i.product.productType === 'fisico');
  const shippingAoa = !hasPhysical ? 0 : subtotalAoa >= 150000 ? 0 : province === 'Luanda' ? 2500 : 5500;
  const totalAoa = subtotalAoa + shippingAoa;
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  const startCheckout = () => {
    setErrorMsg('');
    if (user?.displayName && !buyerName) setBuyerName(user.displayName);
    if (privateInfo?.phone && !buyerPhone) setBuyerPhone(privateInfo.phone);
    if (privateInfo?.province) setProvince(privateInfo.province);
    if (privateInfo?.address && !deliveryAddress) setDeliveryAddress(privateInfo.address);
    setStep('checkout');
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      await onRequireAuth();
      return;
    }

    const cleanName = buyerName.trim().slice(0, 80);
    const cleanPhone = buyerPhone.trim().slice(0, 30);
    const cleanAddress = deliveryAddress.trim().slice(0, 240);
    const cleanRefCode = affiliateCode.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);

    if (cleanName.length < 2) {
      setErrorMsg('Indica o teu nome completo.');
      return;
    }
    if (cleanPhone.length < 6) {
      setErrorMsg('Indica um número de telefone válido em Angola (ex: +244 923 000 000).');
      return;
    }
    if (cleanAddress.length < 4) {
      setErrorMsg('Indica o endereço de entrega ou ponto de referência.');
      return;
    }

    setSubmitting(true);
    const orderDocRef = doc(collection(db, 'orders'));
    const orderId = sanitizeId(orderDocRef.id);
    const orderCode = `KIK-${Math.floor(100000 + Math.random() * 900000)}`;
    const paymentRef =
      paymentMethod === 'referencia'
        ? `ENT 00412 · REF ${Math.floor(100000000 + Math.random() * 900000000)}`
        : paymentMethod === 'multicaixa_express'
          ? `MCX-${cleanPhone.replace(/\D/g, '').slice(-9)}`
          : paymentMethod === 'paypay'
            ? `PAYPAY-${orderCode}`
            : 'PAGAMENTO NA ENTREGA';

    const status = paymentMethod === 'multicaixa_express' || paymentMethod === 'paypay' ? 'paid' : 'pending';

    const orderPayload = {
      orderCode,
      buyerId: user.uid,
      buyerName: cleanName,
      buyerPhone: cleanPhone,
      province,
      deliveryAddress: cleanAddress,
      paymentMethod,
      paymentReference: paymentRef,
      status,
      subtotalAoa,
      shippingAoa,
      totalAoa,
      itemsCount: totalCount,
      ...(cleanRefCode ? { affiliateCode: cleanRefCode } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderPayload);

      items.forEach((item, index) => {
        const itemId = sanitizeId(`item_${index + 1}_${item.product.id}`);
        batch.set(doc(db, 'orders', orderId, 'items', itemId), {
          orderId,
          buyerId: user.uid,
          productId: sanitizeId(item.product.id),
          title: item.product.title.slice(0, 120),
          productType: item.product.productType,
          unitPriceAoa: item.product.priceAoa,
          quantity: item.quantity,
          lineTotalAoa: item.product.priceAoa * item.quantity,
          createdAt: serverTimestamp(),
        });
      });

      await batch.commit();

      const localConfirmed: OrderRecord = {
        id: orderId,
        orderCode,
        buyerId: user.uid,
        buyerName: cleanName,
        buyerPhone: cleanPhone,
        province,
        deliveryAddress: cleanAddress,
        paymentMethod,
        paymentReference: paymentRef,
        status,
        subtotalAoa,
        shippingAoa,
        totalAoa,
        itemsCount: totalCount,
        ...(cleanRefCode ? { affiliateCode: cleanRefCode } : {}),
      };

      setConfirmedOrder(localConfirmed);
      onOrderCreated(localConfirmed);
      onClearCart();
      setStep('confirmed');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep('cart');
    setConfirmedOrder(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#14171F]/55 backdrop-blur-[2px]">
      <div
        className="w-full max-w-lg bg-white h-full flex flex-col border-l border-[#E7E5E0] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Carrinho de compras"
      >
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#C2410C]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#14171F]">
              {step === 'cart'
                ? `Carrinho (${totalCount})`
                : step === 'checkout'
                  ? 'Finalizar Encomenda'
                  : 'Encomenda Confirmada'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Fechar carrinho"
            className="p-2 rounded-lg text-[#57534E] hover:text-[#14171F] hover:bg-[#F3F1EC] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="space-y-6">
              <div className="p-6 rounded-xl bg-[#FAF9F7] border border-[#E7E5E0]">
                <div className="flex items-center gap-3 mb-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                      Pedido registado com sucesso
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#14171F]">
                      {confirmedOrder.orderCode}
                    </h3>
                  </div>
                </div>
                <p className="text-sm text-[#57534E] leading-relaxed">
                  A tua encomenda para <strong>{confirmedOrder.province}</strong> foi gravada na tua
                  conta AngolaMarket.
                </p>
              </div>

              <div className="border border-[#E7E5E0] rounded-xl p-5 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#57534E]">Método de Pagamento</span>
                  <span className="font-semibold text-[#14171F]">
                    {PAYMENT_METHOD_LABELS[confirmedOrder.paymentMethod].name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#57534E]">Referência / Dados</span>
                  <span className="font-mono text-xs font-semibold text-[#14171F]">
                    {confirmedOrder.paymentReference}
                  </span>
                </div>
                <div className="flex justify-between pt-3 border-t border-[#E7E5E0]">
                  <span className="font-semibold text-[#14171F]">Total</span>
                  <span className="font-bold text-lg text-[#C2410C] tabular-nums">
                    {formatAoa(confirmedOrder.totalAoa)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={resetAndClose}
                className="w-full py-3 rounded-lg bg-[#14171F] text-white text-sm font-semibold hover:bg-[#C2410C] transition-colors cursor-pointer"
              >
                Continuar a Comprar
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-12 h-12 text-[#D6D3CD] mb-4" strokeWidth={1.5} />
              <h3 className="font-display text-lg font-bold text-[#14171F] mb-1">
                O teu carrinho está vazio
              </h3>
              <p className="text-sm text-[#57534E] max-w-xs mb-6">
                Explora eletrónicos, electrodomésticos, moda e cursos digitais da AngolaMarket Academy.
              </p>
              <button
                type="button"
                onClick={resetAndClose}
                className="px-5 py-2.5 rounded-lg bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] transition-colors cursor-pointer"
              >
                Explorar Catálogo
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-4">
              {hasPhysical && (
                <div className="p-3.5 rounded-lg bg-[#FAF9F7] border border-[#E7E5E0] text-xs text-[#44403C]">
                  {subtotalAoa >= 150000 ? (
                    <span>Entrega gratuita desbloqueada para esta encomenda.</span>
                  ) : (
                    <span>
                      Adiciona mais{' '}
                      <strong className="tabular-nums">{formatAoa(150000 - subtotalAoa)}</strong>{' '}
                      para entrega gratuita em Angola.
                    </span>
                  )}
                </div>
              )}

              {items.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex gap-4 p-3.5 rounded-xl border border-[#E7E5E0] bg-white"
                >
                  <ProductMedia
                    product={product}
                    className="w-20 h-20 rounded-lg shrink-0 overflow-hidden"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#14171F] line-clamp-2">
                        {product.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(product.id)}
                        aria-label={`Remover ${product.title}`}
                        className="text-[#78716C] hover:text-rose-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center border border-[#E7E5E0] rounded-md">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, -1)}
                          aria-label="Reduzir quantidade"
                          className="px-2 py-1 text-[#14171F] hover:bg-[#F3F1EC] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 text-xs font-semibold tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(product.id, 1)}
                          aria-label="Aumentar quantidade"
                          className="px-2 py-1 text-[#14171F] hover:bg-[#F3F1EC] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-[#14171F] tabular-nums">
                        {formatAoa(product.priceAoa * quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
              {!user && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
                  <span>Inicia sessão com a tua conta Google para gravar e acompanhar o pedido.</span>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="shrink-0 px-3 py-1.5 rounded-md bg-[#14171F] text-white font-semibold cursor-pointer"
                  >
                    Entrar
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#14171F] mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Ex: Mateus Domingos"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E7E5E0] text-sm focus:outline-none focus:border-[#C2410C]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#14171F] mb-1">
                    Telefone (WhatsApp / MCX)
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={30}
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="+244 923 000 000"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E7E5E0] text-sm focus:outline-none focus:border-[#C2410C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14171F] mb-1">
                    Província
                  </label>
                  <select
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E7E5E0] text-sm bg-white focus:outline-none focus:border-[#C2410C]"
                  >
                    {ANGOLA_PROVINCES.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14171F] mb-1">
                  Endereço de Entrega / Ponto de Referência
                </label>
                <input
                  type="text"
                  required
                  maxLength={240}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Ex: Talatona, Condomínio Girassol, Rua 4"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E7E5E0] text-sm focus:outline-none focus:border-[#C2410C]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14171F] mb-2">
                  Método de Pagamento Local
                </label>
                <div className="space-y-2">
                  {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => {
                    const info = PAYMENT_METHOD_LABELS[method];
                    const active = paymentMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#C2410C] bg-[#FFF7ED]'
                            : 'border-[#E7E5E0] bg-white hover:bg-[#FAF9F7]'
                        }`}
                      >
                        <div className="text-sm font-semibold text-[#14171F]">{info.name}</div>
                        <div className="text-xs text-[#57534E] mt-0.5">{info.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#14171F] mb-1">
                  Código de Afiliado (opcional)
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={affiliateCode}
                  onChange={(e) => setAffiliateCode(e.target.value)}
                  placeholder="Ex: KIKJOAO123"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#E7E5E0] text-xs font-mono focus:outline-none focus:border-[#C2410C]"
                />
              </div>

              {errorMsg && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                  {errorMsg}
                </p>
              )}
            </form>
          )}
        </div>

        {items.length > 0 && step !== 'confirmed' && (
          <div className="p-6 border-t border-[#E7E5E0] bg-[#FAF9F7] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#57534E]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatAoa(subtotalAoa)}</span>
              </div>
              <div className="flex justify-between text-[#57534E]">
                <span>Entrega ({province})</span>
                <span className="tabular-nums">
                  {shippingAoa === 0 ? 'Grátis' : formatAoa(shippingAoa)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#14171F] pt-2 border-t border-[#E7E5E0]">
                <span>Total a Pagar</span>
                <span className="tabular-nums text-[#C2410C]">{formatAoa(totalAoa)}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={startCheckout}
                className="w-full py-3 rounded-lg bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] transition-colors cursor-pointer"
              >
                Avançar para Pagamento
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 rounded-lg border border-[#E7E5E0] bg-white text-sm font-semibold text-[#14171F] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-lg bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {submitting
                    ? 'A processar pedido...'
                    : user
                      ? `Confirmar Pedido · ${formatAoa(totalAoa)}`
                      : 'Entrar e Confirmar Pedido'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
