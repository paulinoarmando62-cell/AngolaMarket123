import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  Home,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CartItem,
  CouponRecord,
  DeliveryTier,
  DeliveryZone,
  OrderRecord,
  PaymentMethod,
  PlatformPaymentConfig,
  UserPrivateInfo,
} from '../types';
import {
  calculateCouponDiscount,
  DELIVERY_DAY_LABELS,
  DELIVERY_PROVINCES,
  DELIVERY_TIER_LABELS,
  formatAoa,
  formatDeliverySchedule,
  getTodayIsoKey,
  getUpcomingDeliverySchedule,
  PAYMENT_METHOD_LABELS,
  PLATFORM_SALE_FEE_RATE,
  sanitizeId,
  STARTER_COUPONS,
  type CouponCandidate,
} from '../utils/format';
import { ProductMedia } from './ProductMedia';

class StockConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StockConflictError';
  }
}

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  user: User | null;
  privateInfo: UserPrivateInfo | null;
  coupons: CouponRecord[];
  paymentConfig?: PlatformPaymentConfig | null;
  deliveryZones?: DeliveryZone[];
  adminUid?: string;
  initialReferralCode: string;
  initialCouponCode?: string;
  onClose: () => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onRequireAuth: () => Promise<void>;
  onOrderCreated: (order: OrderRecord) => void;
  onRefreshProducts?: () => Promise<void>;
  onAbandonedCheckout?: () => void;
}

export function CartDrawer({
  open,
  items,
  user,
  privateInfo,
  coupons,
  paymentConfig,
  deliveryZones = [],
  adminUid,
  initialReferralCode,
  initialCouponCode = '',
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onRequireAuth,
  onOrderCreated,
  onRefreshProducts,
  onAbandonedCheckout,
}: CartDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'confirmed'>('cart');
  const [buyerName, setBuyerName] = useState(user?.displayName || '');
  const [buyerPhone, setBuyerPhone] = useState(privateInfo?.phone || '');
  const [province, setProvince] = useState<string>(
    privateInfo?.province &&
      (DELIVERY_PROVINCES as readonly string[]).includes(privateInfo.province)
      ? privateInfo.province
      : 'Luanda'
  );
  const [deliveryAddress, setDeliveryAddress] = useState(privateInfo?.address || '');
  const [selectedMunicipality, setSelectedMunicipality] = useState('');
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [deliveryTier, setDeliveryTier] = useState<DeliveryTier>('paragem');
  const [todayKey, setTodayKey] = useState<string>(() => getTodayIsoKey());
  const scheduleOptions = useMemo(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    return getUpcomingDeliverySchedule(new Date(y, (m || 1) - 1, d || 1));
  }, [todayKey]);
  const [deliveryDate, setDeliveryDate] = useState<string>(() => getTodayIsoKey());
  const selectedSchedule = useMemo(
    () => scheduleOptions.find((opt) => opt.dateIso === deliveryDate) || scheduleOptions[0],
    [scheduleOptions, deliveryDate]
  );

  // Automatically refresh calendar dates whenever the drawer opens or midnight passes
  useEffect(() => {
    const syncToday = () => {
      const latest = getTodayIsoKey();
      setTodayKey((curr) => (curr === latest ? curr : latest));
    };
    syncToday();
    if (!open) return;
    const timer = window.setInterval(syncToday, 60000);
    return () => window.clearInterval(timer);
  }, [open]);

  // If the previously selected date has already passed, advance automatically to today
  useEffect(() => {
    if (!scheduleOptions.some((opt) => opt.dateIso === deliveryDate)) {
      setDeliveryDate(scheduleOptions[0].dateIso);
    }
  }, [scheduleOptions, deliveryDate]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('multicaixa_express');
  const [affiliateCode, setAffiliateCode] = useState(initialReferralCode);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponCandidate | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [abandonedCheckoutId, setAbandonedCheckoutId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const availableCoupons: CouponCandidate[] =
    coupons.length > 0 ? coupons.filter((c) => c.active) : STARTER_COUPONS;

  const activeZones = useMemo(() => deliveryZones.filter((z) => z.active), [deliveryZones]);
  const provinceZones = useMemo(
    () => activeZones.filter((z) => z.province === province),
    [activeZones, province]
  );
  const municipalities = useMemo(
    () =>
      Array.from(new Set(provinceZones.map((z) => z.municipality))).sort((a, b) =>
        a.localeCompare(b, 'pt')
      ),
    [provinceZones]
  );

  useEffect(() => {
    if (municipalities.length === 0) {
      setSelectedMunicipality('');
      return;
    }
    if (!municipalities.includes(selectedMunicipality)) {
      setSelectedMunicipality(municipalities[0]);
    }
  }, [municipalities, selectedMunicipality]);

  const neighborhoodZones = useMemo(
    () =>
      provinceZones
        .filter((z) => z.municipality === selectedMunicipality)
        .sort((a, b) => a.neighborhood.localeCompare(b.neighborhood, 'pt')),
    [provinceZones, selectedMunicipality]
  );

  useEffect(() => {
    if (neighborhoodZones.length === 0) {
      setSelectedZoneId('');
      return;
    }
    if (!neighborhoodZones.some((z) => z.id === selectedZoneId)) {
      setSelectedZoneId(neighborhoodZones[0].id);
    }
  }, [neighborhoodZones, selectedZoneId]);

  const selectedZone = useMemo(
    () => neighborhoodZones.find((z) => z.id === selectedZoneId) || null,
    [neighborhoodZones, selectedZoneId]
  );

  const hasStockIssue = items.some((item) => {
    const availableStock = Math.max(0, Math.floor(item.product.stock || 0));
    return availableStock <= 0 || item.quantity > availableStock;
  });

  const subtotalAoa = items.reduce((sum, item) => sum + item.product.priceAoa * item.quantity, 0);
  const hasPhysical = items.some((i) => i.product.productType === 'fisico');
  const shippingAoa = !hasPhysical
    ? 0
    : selectedZone
      ? deliveryTier === 'paragem'
        ? selectedZone.stopFeeAoa
        : selectedZone.homeFeeAoa
      : subtotalAoa >= 150000
        ? 0
        : province === 'Luanda'
          ? 2500
          : 3500;
  const discountAoa = appliedCoupon ? calculateCouponDiscount(appliedCoupon, subtotalAoa) : 0;
  const totalAoa = Math.max(0, subtotalAoa + shippingAoa - discountAoa);
  const platformFeeAoa = items.reduce((sum, item) => {
    const isAdminOwned =
      item.product.platformFeeRate === 0 ||
      Boolean(adminUid && item.product.sellerId === adminUid);
    if (isAdminOwned) return sum;
    return sum + Math.round(item.product.priceAoa * item.quantity * PLATFORM_SALE_FEE_RATE);
  }, 0);
  const sellerNetAoa = Math.max(0, subtotalAoa - platformFeeAoa);
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (initialCouponCode) {
      setCouponInput(initialCouponCode.toUpperCase());
      const found = availableCoupons.find(
        (c) => c.code.toUpperCase() === initialCouponCode.trim().toUpperCase()
      );
      if (found) {
        setAppliedCoupon(found);
        setCouponMsg(
          subtotalAoa < found.minOrderAoa
            ? `Cupão ${found.code} selecionado (mínimo ${formatAoa(found.minOrderAoa)}).`
            : `Cupão ${found.code} aplicado!`
        );
      }
    }
  }, [initialCouponCode]);

  if (!open) return null;

  const handleApplyCoupon = () => {
    const clean = couponInput.trim().toUpperCase();
    setCouponMsg('');
    if (!clean) {
      setAppliedCoupon(null);
      return;
    }
    const found = availableCoupons.find((c) => c.code.toUpperCase() === clean);
    if (!found) {
      setAppliedCoupon(null);
      setCouponMsg('Cupão inválido ou expirado.');
      return;
    }
    setAppliedCoupon(found);
    if (subtotalAoa < found.minOrderAoa) {
      setCouponMsg(
        `Este cupão requer compra mínima de ${formatAoa(found.minOrderAoa)} no subtotal.`
      );
    } else {
      setCouponMsg(`Cupão ${found.code} aplicado!`);
    }
  };

  const startCheckout = () => {
    setErrorMsg('');
    if (hasStockIssue) {
      setErrorMsg(
        'Alguns artigos no carrinho estão esgotados ou ultrapassam as unidades disponíveis. Ajusta ou remove antes de continuar.'
      );
      return;
    }
    if (user?.displayName && !buyerName) setBuyerName(user.displayName);
    if (privateInfo?.phone && !buyerPhone) setBuyerPhone(privateInfo.phone);
    if (
      privateInfo?.province &&
      (DELIVERY_PROVINCES as readonly string[]).includes(privateInfo.province)
    ) {
      setProvince(privateInfo.province);
    } else {
      setProvince('Luanda');
    }
    if (privateInfo?.address && !deliveryAddress) setDeliveryAddress(privateInfo.address);
    setStep('checkout');
  };

  const handleCopyText = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      await onRequireAuth();
      return;
    }

    if (hasStockIssue) {
      setErrorMsg(
        'Verifica as quantidades no carrinho: existem produtos esgotados ou acima do stock disponível.'
      );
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
    if (hasPhysical && provinceZones.length > 0 && !selectedZone) {
      setErrorMsg('Seleciona o município, bairro e tipo de entrega para continuar.');
      return;
    }
    if (cleanAddress.length < 4) {
      setErrorMsg('Indica o endereço de entrega ou ponto de referência.');
      return;
    }

    setSubmitting(true);
    const orderDocRef = doc(collection(db, 'orders'));
    const orderId = sanitizeId(orderDocRef.id);
    const orderCode = `AMK-${Math.floor(100000 + Math.random() * 900000)}`;
    const paymentRef =
      paymentMethod === 'transferencia'
        ? paymentConfig?.iban
          ? `IBAN ${paymentConfig.iban}`.slice(0, 120)
          : `TRANSF-${orderCode}`
        : paymentMethod === 'referencia'
          ? paymentConfig?.referenceEntity && paymentConfig?.referenceCode
            ? `ENT ${paymentConfig.referenceEntity} · REF ${paymentConfig.referenceCode}`.slice(0, 120)
            : `ENT 00412 · REF ${Math.floor(100000000 + Math.random() * 900000000)}`
          : paymentMethod === 'multicaixa_express'
            ? paymentConfig?.multicaixaExpressNumber
              ? `MCX ${paymentConfig.multicaixaExpressNumber}`.slice(0, 120)
              : `MCX-${cleanPhone.replace(/\D/g, '').slice(-9)}`
            : paymentMethod === 'paypay'
              ? `PAYPAY-${orderCode}`
              : 'CASH ON DELIVERY · PAGAMENTO NA ENTREGA';

    const status = paymentMethod === 'paypay' ? 'paid' : 'pending';
    const sellerIds = Array.from(
      new Set(items.map((i) => sanitizeId(i.product.sellerId)).filter(Boolean))
    ).slice(0, 20);

    const zoneFields =
      hasPhysical && selectedZone
        ? {
            deliveryMunicipality: selectedZone.municipality.trim().slice(0, 60),
            deliveryNeighborhood: selectedZone.neighborhood.trim().slice(0, 80),
            deliveryTier,
          }
        : {};

    const orderPayload = {
      orderCode,
      buyerId: user.uid,
      ...(sellerIds.length > 0 ? { sellerIds } : {}),
      buyerName: cleanName,
      buyerPhone: cleanPhone,
      province,
      ...zoneFields,
      deliveryDay: selectedSchedule.day,
      deliveryDate: selectedSchedule.dateIso,
      deliveryAddress: cleanAddress,
      paymentMethod,
      paymentReference: paymentRef,
      status,
      subtotalAoa,
      shippingAoa,
      ...(discountAoa > 0 && appliedCoupon
        ? { discountAoa, couponCode: appliedCoupon.code.slice(0, 32) }
        : {}),
      totalAoa,
      platformFeeAoa,
      sellerNetAoa,
      walletSettled: false,
      itemsCount: totalCount,
      ...(cleanRefCode ? { affiliateCode: cleanRefCode } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await runTransaction(db, async (tx) => {
        // 1. Read every product document before performing any writes
        const productRefs = items.map((item) =>
          doc(db, 'products', sanitizeId(item.product.id))
        );
        const productSnaps = await Promise.all(productRefs.map((ref) => tx.get(ref)));

        // 2. Validate availability and stock for each item
        const nextStocks: number[] = [];
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          const snap = productSnaps[i];
          if (!snap.exists()) {
            throw new StockConflictError(
              `O artigo "${item.product.title}" já não se encontra disponível no catálogo.`
            );
          }
          const data = snap.data() as { status?: string; stock?: number };
          if (data.status !== 'active') {
            throw new StockConflictError(
              `O artigo "${item.product.title}" foi pausado ou removido de venda.`
            );
          }
          const currentStock = Math.max(0, Math.floor(Number(data.stock || 0)));
          if (currentStock <= 0) {
            throw new StockConflictError(
              `O artigo "${item.product.title}" esgotou. Remove-o do carrinho para continuar.`
            );
          }
          if (item.quantity > currentStock) {
            throw new StockConflictError(
              `O artigo "${item.product.title}" tem apenas ${currentStock} unidade${
                currentStock === 1 ? '' : 's'
              } disponível${currentStock === 1 ? '' : 'eis'}. Reduz a quantidade no carrinho.`
            );
          }
          nextStocks.push(Math.max(0, currentStock - Math.floor(item.quantity)));
        }

        // 3. Persist order, items, and atomic stock decrements
        tx.set(doc(db, 'orders', orderId), orderPayload);

        items.forEach((item, index) => {
          const cleanProdId = sanitizeId(item.product.id);
          const itemId = sanitizeId(`item_${index + 1}_${cleanProdId}`);
          tx.set(doc(db, 'orders', orderId, 'items', itemId), {
            orderId,
            buyerId: user.uid,
            sellerId: sanitizeId(item.product.sellerId),
            productId: cleanProdId,
            title: item.product.title.slice(0, 120),
            productType: item.product.productType,
            unitPriceAoa: item.product.priceAoa,
            quantity: item.quantity,
            lineTotalAoa: item.product.priceAoa * item.quantity,
            createdAt: serverTimestamp(),
          });

          tx.update(productRefs[index], {
            stock: nextStocks[index],
            updatedAt: serverTimestamp(),
          });
        });

        if (abandonedCheckoutId) {
          tx.update(doc(db, 'abandonedCheckouts', abandonedCheckoutId), {
            status: 'recovered',
            updatedAt: serverTimestamp(),
          });
        }
      });

      const localConfirmed: OrderRecord = {
        id: orderId,
        orderCode,
        buyerId: user.uid,
        sellerIds,
        buyerName: cleanName,
        buyerPhone: cleanPhone,
        province,
        ...zoneFields,
        deliveryDay: selectedSchedule.day,
        deliveryDate: selectedSchedule.dateIso,
        deliveryAddress: cleanAddress,
        paymentMethod,
        paymentReference: paymentRef,
        status,
        subtotalAoa,
        shippingAoa,
        ...(discountAoa > 0 && appliedCoupon
          ? { discountAoa, couponCode: appliedCoupon.code.slice(0, 32) }
          : {}),
        totalAoa,
        platformFeeAoa,
        sellerNetAoa,
        walletSettled: false,
        itemsCount: totalCount,
        ...(cleanRefCode ? { affiliateCode: cleanRefCode } : {}),
      };

      setConfirmedOrder(localConfirmed);
      onOrderCreated(localConfirmed);
      onClearCart();
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponMsg('');
      setAbandonedCheckoutId(null);
      setStep('confirmed');
    } catch (err) {
      if (err instanceof StockConflictError) {
        setErrorMsg(err.message);
        await onRefreshProducts?.();
      } else {
        handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    if (
      step === 'checkout' &&
      !confirmedOrder &&
      user &&
      user.emailVerified &&
      items.length > 0 &&
      !abandonedCheckoutId
    ) {
      const sellerIds = Array.from(
        new Set(items.map((i) => sanitizeId(i.product.sellerId)).filter(Boolean))
      ).slice(0, 20);
      if (sellerIds.length > 0 && subtotalAoa > 0) {
        const checkoutRef = doc(collection(db, 'abandonedCheckouts'));
        const checkoutId = sanitizeId(checkoutRef.id);
        const summary = items
          .map((i) => `${i.quantity}x ${i.product.title}`)
          .join(', ')
          .slice(0, 240);
        setAbandonedCheckoutId(checkoutId);
        const batch = writeBatch(db);
        batch.set(doc(db, 'abandonedCheckouts', checkoutId), {
          buyerId: user.uid,
          sellerIds,
          itemsCount: totalCount,
          subtotalAoa,
          productSummary: summary.length >= 2 ? summary : 'Carrinho abandonado',
          status: 'abandoned',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        void batch
          .commit()
          .then(() => {
            onAbandonedCheckout?.();
          })
          .catch(() => {
            // Silent fallback if offline or unverified
          });
      }
    }
    setStep('cart');
    setConfirmedOrder(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0B2252]/55 backdrop-blur-[2px]">
      <div
        className="w-full sm:max-w-lg bg-white h-[100dvh] flex flex-col sm:border-l border-[#D9E2F3] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Carrinho de compras"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-[#D9E2F3] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#0B4FD9]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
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
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {step === 'confirmed' && confirmedOrder ? (
            <div className="space-y-6">
              <div className="p-6 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3]">
                <div className="flex items-center gap-3 mb-3">
                  <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0" aria-hidden="true" />
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                      Pedido registado com sucesso
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#0F1E3D]">
                      {confirmedOrder.orderCode}
                    </h3>
                  </div>
                </div>
                <p className="text-sm text-[#475569] leading-relaxed">
                  A tua encomenda para <strong>{confirmedOrder.province}, Angola</strong> foi
                  gravada na tua conta AngolaMarket.
                  {confirmedOrder.paymentMethod === 'entrega' &&
                    ' Escolheste pagar apenas no acto da entrega: só pagas quando receberes em mãos.'}
                </p>
              </div>

              <div className="border border-[#D9E2F3] rounded-xl p-5 space-y-3 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-[#475569]">Método de Pagamento</span>
                  <span className="font-semibold text-[#0F1E3D] text-right">
                    {PAYMENT_METHOD_LABELS[confirmedOrder.paymentMethod].name}
                  </span>
                </div>
                {confirmedOrder.deliveryMunicipality && confirmedOrder.deliveryNeighborhood && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#475569]">Zona e Tipo de Entrega</span>
                    <span className="font-semibold text-[#0F1E3D] text-right">
                      {confirmedOrder.deliveryMunicipality} · {confirmedOrder.deliveryNeighborhood}
                      {confirmedOrder.deliveryTier
                        ? ` (${DELIVERY_TIER_LABELS[confirmedOrder.deliveryTier].shortLabel})`
                        : ''}
                    </span>
                  </div>
                )}
                {(confirmedOrder.deliveryDay || confirmedOrder.deliveryDate) && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#475569]">Dia Agendado</span>
                    <span className="font-semibold text-[#0B4FD9] text-right">
                      {formatDeliverySchedule(
                        confirmedOrder.deliveryDay,
                        confirmedOrder.deliveryDate
                      )}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2 items-center">
                  <span className="text-[#475569]">Referência / Dados</span>
                  <span className="font-mono text-xs font-semibold text-[#0F1E3D] text-right break-all">
                    {confirmedOrder.paymentReference}
                  </span>
                </div>
                {confirmedOrder.paymentMethod === 'transferencia' && paymentConfig?.ibanHolder && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#475569]">Titular / Banco</span>
                    <span className="text-xs font-semibold text-[#0F1E3D] text-right">
                      {paymentConfig.ibanHolder}
                    </span>
                  </div>
                )}
                {confirmedOrder.couponCode && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Cupão ({confirmedOrder.couponCode})</span>
                    <span className="font-semibold tabular-nums">
                      -{formatAoa(confirmedOrder.discountAoa || 0)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-3 border-t border-[#D9E2F3]">
                  <span className="font-semibold text-[#0F1E3D]">Total</span>
                  <span className="font-bold text-lg text-[#0B4FD9] tabular-nums">
                    {formatAoa(confirmedOrder.totalAoa)}
                  </span>
                </div>
              </div>

              {(confirmedOrder.paymentMethod === 'transferencia' ||
                confirmedOrder.paymentMethod === 'multicaixa_express' ||
                confirmedOrder.paymentMethod === 'referencia') &&
                confirmedOrder.paymentReference && (
                  <div className="p-4 rounded-xl bg-[#EFF4FF] border border-[#BFDBFE] space-y-2 text-xs">
                    <div className="font-bold text-[#0B4FD9]">
                      Dados da Plataforma para Efetuar o Pagamento
                    </div>
                    <p className="text-[#1E3A8A] leading-relaxed">
                      Usa a coordenada abaixo e indica o código{' '}
                      <strong className="font-mono">{confirmedOrder.orderCode}</strong> na
                      descrição se aplicável:
                    </p>
                    <div className="flex items-center justify-between gap-2 bg-white border border-[#D9E2F3] rounded-lg px-3 py-2">
                      <span className="font-mono font-semibold text-[#0F1E3D] break-all">
                        {confirmedOrder.paymentReference}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText('confirmed_ref', confirmedOrder.paymentReference || '')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0B4FD9] text-white font-semibold shrink-0 cursor-pointer"
                      >
                        {copiedKey === 'confirmed_ref' ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

              <button
                type="button"
                onClick={resetAndClose}
                className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer min-h-[44px]"
              >
                Continuar a Comprar
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-12 h-12 text-[#CBD5E1] mb-4" strokeWidth={1.5} />
              <h3 className="font-display text-lg font-bold text-[#0F1E3D] mb-1">
                O teu carrinho está vazio
              </h3>
              <p className="text-sm text-[#475569] max-w-xs mb-6">
                Explora eletrónicos, electrodomésticos, moda e cursos digitais da AngolaMarket
                Academy.
              </p>
              <button
                type="button"
                onClick={resetAndClose}
                className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
              >
                Explorar Catálogo
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#0B2252] text-white text-xs space-y-1">
                <div className="font-semibold text-[#93C5FD]">
                  Entregas apenas em Luanda e Icolo e Bengo
                </div>
                <p className="text-white/90 leading-relaxed">
                  De momento realizamos entregas exclusivamente nas províncias de{' '}
                  <strong>Luanda</strong> e <strong>Icolo e Bengo</strong>. No passo seguinte podes
                  escolher <strong>pagar apenas no acto da entrega</strong> se quiseres.
                </p>
              </div>

              {hasPhysical && (
                <div className="p-3.5 rounded-lg bg-[#EFF4FF] border border-[#D9E2F3] text-xs text-[#1E3A8A]">
                  {activeZones.length > 0 ? (
                    <span>
                      No passo seguinte seleciona o <strong>município</strong>, o{' '}
                      <strong>bairro</strong> e se preferes{' '}
                      <strong>entrega até à paragem</strong> ou{' '}
                      <strong>até à casa do cliente</strong>.
                    </span>
                  ) : subtotalAoa >= 150000 ? (
                    <span>Entrega gratuita em Luanda e Icolo e Bengo desbloqueada.</span>
                  ) : (
                    <span>
                      Adiciona mais{' '}
                      <strong className="tabular-nums">{formatAoa(150000 - subtotalAoa)}</strong>{' '}
                      para entrega gratuita em Luanda e Icolo e Bengo.
                    </span>
                  )}
                </div>
              )}

              {hasStockIssue && (
                <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Um ou mais artigos estão esgotados ou ultrapassam o stock disponível. Ajusta as
                    quantidades ou remove os artigos esgotados antes de avançar.
                  </span>
                </div>
              )}

              {items.map(({ product, quantity }) => {
                const availableStock = Math.max(0, Math.floor(product.stock || 0));
                const isItemOutOfStock = availableStock <= 0;
                const exceedsStock = quantity > availableStock;
                return (
                  <div
                    key={product.id}
                    className={`flex gap-4 p-3.5 rounded-xl border bg-white ${
                      isItemOutOfStock || exceedsStock ? 'border-rose-300' : 'border-[#D9E2F3]'
                    }`}
                  >
                    <ProductMedia
                      product={product}
                      className="w-20 h-20 rounded-lg shrink-0 overflow-hidden"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#0F1E3D] line-clamp-2">
                            {product.title}
                          </h3>
                          <div
                            className={`text-[11px] font-semibold mt-0.5 tabular-nums ${
                              isItemOutOfStock || exceedsStock
                                ? 'text-rose-700'
                                : availableStock <= 5
                                  ? 'text-amber-700'
                                  : 'text-[#475569]'
                            }`}
                          >
                            {isItemOutOfStock
                              ? 'Esgotado (0 un.)'
                              : exceedsStock
                                ? `Apenas ${availableStock} un. disponíveis`
                                : `${availableStock} un. em stock`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(product.id)}
                          aria-label={`Remover ${product.title}`}
                          className="text-[#64748B] hover:text-rose-700 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center border border-[#D9E2F3] rounded-md">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(product.id, -1)}
                            aria-label="Reduzir quantidade"
                            className="px-2 py-1 text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold tabular-nums">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={isItemOutOfStock || quantity >= availableStock}
                            onClick={() => onUpdateQty(product.id, 1)}
                            aria-label="Aumentar quantidade"
                            className="px-2 py-1 text-[#0F1E3D] hover:bg-[#EFF4FF] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <span className="text-sm font-bold text-[#0F1E3D] tabular-nums">
                          {formatAoa(product.priceAoa * quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Coupon Input inside Cart */}
              <div className="p-3.5 rounded-xl border border-[#D9E2F3] bg-[#F5F8FF] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F1E3D]">
                  <Tag className="w-3.5 h-3.5 text-[#0B4FD9]" />
                  <span>Cupão de Desconto</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Ex: BEMVINDO10"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#D9E2F3] bg-white text-xs font-mono uppercase focus:outline-none focus:border-[#0B4FD9]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-4 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
                  >
                    Aplicar
                  </button>
                </div>
                {couponMsg && (
                  <div
                    className={`text-[11px] font-medium ${
                      discountAoa > 0 ? 'text-emerald-700' : 'text-[#475569]'
                    }`}
                  >
                    {couponMsg}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
              {!user && (
                <div className="p-4 rounded-xl bg-[#EFF4FF] border border-[#BFDBFE] text-xs text-[#1E3A8A] flex items-center justify-between gap-3">
                  <span>Inicia sessão com a tua conta Google para gravar e acompanhar o pedido.</span>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="shrink-0 px-3 py-1.5 rounded-md bg-[#0B4FD9] text-white font-semibold cursor-pointer"
                  >
                    Entrar
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Ex: Mateus Domingos"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                    Telefone (WhatsApp / MCX)
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={30}
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="+244 923 000 000"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                    Província de Entrega
                  </label>
                  <select
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
                  >
                    {DELIVERY_PROVINCES.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {hasPhysical && provinceZones.length > 0 && (
                <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3] space-y-3">
                  <div className="text-xs font-bold text-[#0B4FD9]">
                    Zona & Modalidade de Entrega ({province})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                        Município
                      </label>
                      <select
                        value={selectedMunicipality}
                        onChange={(e) => setSelectedMunicipality(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
                      >
                        {municipalities.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                        Bairro
                      </label>
                      <select
                        value={selectedZoneId}
                        onChange={(e) => setSelectedZoneId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
                      >
                        {neighborhoodZones.map((zone) => (
                          <option key={zone.id} value={zone.id}>
                            {zone.neighborhood}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {selectedZone && (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs font-semibold text-[#0F1E3D]">
                        Como queres receber neste bairro?
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(['paragem', 'casa'] as DeliveryTier[]).map((tier) => {
                          const info = DELIVERY_TIER_LABELS[tier];
                          const fee =
                            tier === 'paragem' ? selectedZone.stopFeeAoa : selectedZone.homeFeeAoa;
                          const active = deliveryTier === tier;
                          return (
                            <button
                              key={tier}
                              type="button"
                              onClick={() => setDeliveryTier(tier)}
                              className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#0B4FD9] bg-white ring-1 ring-[#0B4FD9]'
                                  : 'border-[#D9E2F3] bg-white hover:border-[#93C5FD]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F1E3D]">
                                  {tier === 'paragem' ? (
                                    <MapPin className="w-3.5 h-3.5 text-[#0B4FD9]" />
                                  ) : (
                                    <Home className="w-3.5 h-3.5 text-[#0B4FD9]" />
                                  )}
                                  <span>{info.shortLabel}</span>
                                </span>
                                <span className="font-mono text-xs font-bold text-[#0B4FD9] tabular-nums">
                                  {fee === 0 ? 'Grátis' : formatAoa(fee)}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#475569] mt-1">{info.title}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Order Day Scheduling (Rolling 7 days, Monday to Sunday with live calendar dates) */}
              <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B4FD9]">
                    <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Agendamento do Pedido (Segunda a Domingo)</span>
                  </div>
                  <span className="text-[11px] font-semibold text-[#0F1E3D]">
                    {selectedSchedule.fullLabel}
                  </span>
                </div>
                <div
                  className="grid grid-cols-7 gap-1.5"
                  role="radiogroup"
                  aria-label="Dia e data preferidos para entrega ou agendamento do pedido"
                >
                  {scheduleOptions.map((opt) => {
                    const weekdayInfo = DELIVERY_DAY_LABELS[opt.day];
                    const active = selectedSchedule.dateIso === opt.dateIso;
                    return (
                      <button
                        key={opt.dateIso}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={opt.fullLabel}
                        onClick={() => setDeliveryDate(opt.dateIso)}
                        className={`py-2 px-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer min-h-[58px] ${
                          active
                            ? 'bg-[#0B4FD9] border-[#0B4FD9] text-white shadow-xs'
                            : 'bg-white border-[#D9E2F3] text-[#0F1E3D] hover:border-[#93C5FD] hover:bg-[#EFF4FF]'
                        }`}
                      >
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-tight ${
                            active ? 'text-white/85' : 'text-[#64748B]'
                          }`}
                        >
                          {weekdayInfo.shortLabel}
                        </span>
                        <span className="text-sm font-bold leading-none tabular-nums">
                          {String(opt.dayNumber).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-[9px] font-semibold leading-none ${
                            active
                              ? 'text-[#BFDBFE]'
                              : opt.isToday
                                ? 'text-[#0B4FD9]'
                                : 'text-[#64748B]'
                          }`}
                        >
                          {opt.isToday ? 'Hoje' : opt.monthShort}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#475569]">
                  As datas atualizam automaticamente a cada dia que passa — escolhe qualquer um dos
                  próximos 7 dias (de Segunda a Domingo).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  {deliveryTier === 'paragem' && hasPhysical && selectedZone
                    ? 'Ponto de Referência / Paragem no Bairro'
                    : 'Endereço de Entrega / Ponto de Referência'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={240}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Ex: Talatona, Condomínio Girassol, Rua 4 ou Paragem do Mercado"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3] text-xs text-[#0F1E3D] space-y-1">
                <div className="font-semibold text-[#0B4FD9]">
                  Aviso de Envio & Pagamento Flexível
                </div>
                <p className="text-[#475569] leading-relaxed">
                  De momento realizamos entregas apenas em{' '}
                  <strong>Luanda e Icolo e Bengo</strong>. Se quiseres, seleciona{' '}
                  <strong>Pagar apenas no Acto da Entrega</strong> abaixo para pagares só ao
                  receber o pedido em mãos.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-2">
                  Método de Pagamento Local (ou apenas no acto da entrega)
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
                            ? 'border-[#0B4FD9] bg-[#EFF4FF]'
                            : 'border-[#D9E2F3] bg-white hover:bg-[#F5F8FF]'
                        }`}
                      >
                        <div className="text-sm font-semibold text-[#0F1E3D]">{info.name}</div>
                        <div className="text-xs text-[#475569] mt-0.5">{info.subtitle}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Admin-configured Platform Payment Coordinates */}
                {paymentMethod === 'transferencia' && (
                  <div className="mt-3 p-3.5 rounded-xl bg-[#0B2252] text-white space-y-2 text-xs">
                    <div className="font-semibold text-[#93C5FD]">
                      IBAN da Plataforma para Transferência
                    </div>
                    {paymentConfig?.iban ? (
                      <>
                        <div className="flex items-center justify-between gap-2 bg-white/10 border border-white/15 rounded-lg px-3 py-2">
                          <span className="font-mono font-bold break-all">{paymentConfig.iban}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyText('iban', paymentConfig.iban)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white text-[#0B2252] font-semibold shrink-0 cursor-pointer"
                          >
                            {copiedKey === 'iban' ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copiar</span>
                              </>
                            )}
                          </button>
                        </div>
                        {paymentConfig.ibanHolder && (
                          <div className="text-white/85">
                            Titular / Banco: <strong>{paymentConfig.ibanHolder}</strong>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-white/80">
                        O IBAN da plataforma ainda não foi configurado pelo administrador.
                      </div>
                    )}
                  </div>
                )}

                {paymentMethod === 'multicaixa_express' && (
                  <div className="mt-3 p-3.5 rounded-xl bg-[#0B2252] text-white space-y-2 text-xs">
                    <div className="font-semibold text-[#93C5FD]">
                      Número Multicaixa Express da Plataforma
                    </div>
                    {paymentConfig?.multicaixaExpressNumber ? (
                      <div className="flex items-center justify-between gap-2 bg-white/10 border border-white/15 rounded-lg px-3 py-2">
                        <span className="font-mono font-bold">
                          {paymentConfig.multicaixaExpressNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText('mcx', paymentConfig.multicaixaExpressNumber)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white text-[#0B2252] font-semibold shrink-0 cursor-pointer"
                        >
                          {copiedKey === 'mcx' ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="text-white/80">
                        O número Multicaixa Express da plataforma ainda não foi configurado pelo
                        administrador.
                      </div>
                    )}
                  </div>
                )}

                {paymentMethod === 'referencia' && (
                  <div className="mt-3 p-3.5 rounded-xl bg-[#0B2252] text-white space-y-2 text-xs">
                    <div className="font-semibold text-[#93C5FD]">
                      Dados para Pagamento por Referência
                    </div>
                    {paymentConfig?.referenceEntity || paymentConfig?.referenceCode ? (
                      <div className="flex items-center justify-between gap-2 bg-white/10 border border-white/15 rounded-lg px-3 py-2">
                        <span className="font-mono font-bold">
                          Entidade: {paymentConfig.referenceEntity || '—'} · Referência:{' '}
                          {paymentConfig.referenceCode || '—'}
                        </span>
                        {paymentConfig.referenceCode && (
                          <button
                            type="button"
                            onClick={() => handleCopyText('ref', paymentConfig.referenceCode)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white text-[#0B2252] font-semibold shrink-0 cursor-pointer"
                          >
                            {copiedKey === 'ref' ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copiar</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="text-white/80">
                        A Entidade e Referência da plataforma ainda não foram configuradas pelo
                        administrador.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Código de Afiliado (opcional)
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={affiliateCode}
                  onChange={(e) => setAffiliateCode(e.target.value)}
                  placeholder="Ex: KIKJOAO123"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#D9E2F3] text-xs font-mono focus:outline-none focus:border-[#0B4FD9]"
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
          <div className="p-4 sm:p-6 border-t border-[#D9E2F3] bg-[#F5F8FF] space-y-3 shrink-0">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#475569]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatAoa(subtotalAoa)}</span>
              </div>
              <div className="flex justify-between text-[#475569] gap-2">
                <span className="truncate">
                  {!hasPhysical
                    ? 'Entrega Digital'
                    : selectedZone
                      ? `Entrega (${selectedZone.municipality} · ${selectedZone.neighborhood} · ${
                          DELIVERY_TIER_LABELS[deliveryTier].shortLabel
                        })`
                      : `Entrega (${province})`}
                </span>
                <span className="tabular-nums shrink-0">
                  {shippingAoa === 0 ? 'Grátis' : formatAoa(shippingAoa)}
                </span>
              </div>
              {discountAoa > 0 && appliedCoupon && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Desconto ({appliedCoupon.code})</span>
                  <span className="tabular-nums">-{formatAoa(discountAoa)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-[#0F1E3D] pt-2 border-t border-[#D9E2F3]">
                <span>Total a Pagar</span>
                <span className="tabular-nums text-[#0B4FD9]">{formatAoa(totalAoa)}</span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                disabled={hasStockIssue}
                onClick={startCheckout}
                className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:bg-slate-200 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors cursor-pointer min-h-[44px]"
              >
                {hasStockIssue ? 'Ajusta o stock para avançar' : 'Avançar para Pagamento'}
              </button>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 rounded-lg border border-[#D9E2F3] bg-white text-sm font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer min-h-[44px]"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || hasStockIssue}
                  className="flex-1 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer min-h-[44px]"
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
