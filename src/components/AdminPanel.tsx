import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BadgeCheck,
  CheckCircle2,
  CreditCard,
  Landmark,
  Lock,
  MapPin,
  PauseCircle,
  Pencil,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Star,
  TicketPercent,
  Trash2,
  Truck,
  Unlock,
  XCircle,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  db,
  handleFirestoreError,
  isAdminUser,
  isFirestoreOfflineError,
  OperationType,
  retryFirestoreRead,
} from '../firebase';
import type {
  AccountVerificationRecord,
  AffiliateLinkRecord,
  CouponRecord,
  DeliveryProvince,
  DeliveryZone,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  PlatformMarketplaceConfig,
  PlatformPaymentConfig,
  Product,
  UserProfile,
  UserRole,
  WalletRecord,
  WithdrawalRecord,
  WithdrawalStatus,
} from '../types';
import {
  CATEGORY_LABELS,
  DELIVERY_PROVINCES,
  DELIVERY_TIER_LABELS,
  formatAoa,
  formatDeliverySchedule,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PLATFORM_SALE_FEE_RATE,
  sanitizeId,
  WITHDRAWAL_FEE_AOA,
  WITHDRAWAL_METHOD_LABELS,
  WITHDRAWAL_STATUS_LABELS,
} from '../utils/format';

interface AdminPanelProps {
  user: User | null;
  onRequireAuth: () => Promise<void>;
  onCatalogMutated: () => Promise<void>;
  onPaymentConfigUpdated?: () => Promise<void>;
  onMarketplaceConfigUpdated?: () => Promise<void>;
  onDeliveryZonesUpdated?: () => Promise<void>;
  onTestValuesReset?: () => Promise<void>;
}

type AdminSection =
  | 'orders'
  | 'delivery'
  | 'products'
  | 'users'
  | 'affiliates'
  | 'withdrawals'
  | 'verifications'
  | 'coupons'
  | 'payments';

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'paid',
  'preparing',
  'shipped',
  'delivered',
  'cancelled',
];

const ALL_WITHDRAWAL_STATUSES: WithdrawalStatus[] = ['pending', 'approved', 'paid', 'cancelled'];

export function AdminPanel({
  user,
  onRequireAuth,
  onCatalogMutated,
  onPaymentConfigUpdated,
  onMarketplaceConfigUpdated,
  onDeliveryZonesUpdated,
  onTestValuesReset,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('orders');
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [affiliateLinks, setAffiliateLinks] = useState<AffiliateLinkRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [verifications, setVerifications] = useState<AccountVerificationRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [adminWallet, setAdminWallet] = useState<WalletRecord | null>(null);
  const [settlingOrderId, setSettlingOrderId] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resettingTestValues, setResettingTestValues] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [offlineError, setOfflineError] = useState<string | null>(null);

  // Marketplace selling mode (adminOnlySelling = true by default)
  const [adminOnlySelling, setAdminOnlySelling] = useState(true);
  const [savingMarketplaceMode, setSavingMarketplaceMode] = useState(false);

  // Delivery Zones form state
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [zoneProvince, setZoneProvince] = useState<DeliveryProvince>('Luanda');
  const [zoneMunicipality, setZoneMunicipality] = useState('');
  const [zoneNeighborhood, setZoneNeighborhood] = useState('');
  const [zoneStopFeeAoa, setZoneStopFeeAoa] = useState('1500');
  const [zoneHomeFeeAoa, setZoneHomeFeeAoa] = useState('2500');
  const [savingZone, setSavingZone] = useState(false);

  // Platform payment coordinates state
  const [platformIban, setPlatformIban] = useState('');
  const [platformIbanHolder, setPlatformIbanHolder] = useState('');
  const [platformMcxNumber, setPlatformMcxNumber] = useState('');
  const [platformRefEntity, setPlatformRefEntity] = useState('');
  const [platformRefCode, setPlatformRefCode] = useState('');
  const [savingPayments, setSavingPayments] = useState(false);

  // New coupon form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponTitle, setNewCouponTitle] = useState('');
  const [newCouponDesc, setNewCouponDesc] = useState('');
  const [newCouponType, setNewCouponType] = useState<'percent' | 'fixed'>('percent');
  const [newCouponValue, setNewCouponValue] = useState('10');
  const [newCouponMinOrder, setNewCouponMinOrder] = useState('20000');

  const authorized = isAdminUser(user);

  const notify = (text: string) => {
    setNotice(text);
    setTimeout(() => {
      setNotice((curr) => (curr === text ? null : curr));
    }, 3000);
  };

  const loadAdminData = useCallback(async () => {
    if (!authorized || !user) return;
    setLoading(true);
    setOfflineError(null);
    try {
      const [
        ordersSnap,
        productsSnap,
        usersSnap,
        linksSnap,
        withdrawalsSnap,
        verificationsSnap,
        couponsSnap,
        zonesSnap,
        adminWalletSnap,
        paymentSettingsSnap,
        marketplaceSettingsSnap,
      ] = await retryFirestoreRead(() =>
        Promise.all([
          getDocs(query(collection(db, 'orders'), limit(50))),
          getDocs(query(collection(db, 'products'), limit(50))),
          getDocs(query(collection(db, 'users'), limit(50))),
          getDocs(query(collection(db, 'affiliateLinks'), limit(50))),
          getDocs(query(collection(db, 'withdrawals'), limit(50))),
          getDocs(query(collection(db, 'verifications'), limit(50))),
          getDocs(query(collection(db, 'coupons'), limit(50))),
          getDocs(query(collection(db, 'deliveryZones'), limit(200))),
          getDoc(doc(db, 'wallets', user.uid)),
          getDoc(doc(db, 'platformSettings', 'payments')),
          getDoc(doc(db, 'platformSettings', 'marketplace')),
        ])
      );

      setOrders(
        ordersSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }))
      );
      setProducts(
        productsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }))
      );
      setUsers(
        usersSnap.docs.map((d) => ({
          ...(d.data() as UserProfile),
          uid: d.id,
        }))
      );
      setAffiliateLinks(
        linksSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AffiliateLinkRecord, 'id'>),
        }))
      );
      setWithdrawals(
        withdrawalsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WithdrawalRecord, 'id'>),
        }))
      );
      setVerifications(
        verificationsSnap.docs.map((d) => ({
          ...(d.data() as AccountVerificationRecord),
          uid: d.id,
        }))
      );
      setCoupons(
        couponsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CouponRecord, 'id'>),
        }))
      );
      const parsedZones = zonesSnap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DeliveryZone, 'id'>),
        }))
        .sort((a, b) =>
          `${a.province}|${a.municipality}|${a.neighborhood}`.localeCompare(
            `${b.province}|${b.municipality}|${b.neighborhood}`,
            'pt'
          )
        );
      setDeliveryZones(parsedZones);
      setAdminWallet(adminWalletSnap.exists() ? (adminWalletSnap.data() as WalletRecord) : null);
      if (paymentSettingsSnap.exists()) {
        const cfg = paymentSettingsSnap.data() as PlatformPaymentConfig;
        setPlatformIban(cfg.iban || '');
        setPlatformIbanHolder(cfg.ibanHolder || '');
        setPlatformMcxNumber(cfg.multicaixaExpressNumber || '');
        setPlatformRefEntity(cfg.referenceEntity || '');
        setPlatformRefCode(cfg.referenceCode || '');
      }
      if (marketplaceSettingsSnap.exists()) {
        const mkt = marketplaceSettingsSnap.data() as PlatformMarketplaceConfig;
        setAdminOnlySelling(Boolean(mkt.adminOnlySelling));
      } else {
        setAdminOnlySelling(true);
      }
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        setOfflineError(
          'Ligação ao servidor indisponível ou cliente offline. Verifica a tua ligação e tenta novamente.'
        );
      } else {
        handleFirestoreError(err, OperationType.LIST, 'admin_dashboard');
      }
    } finally {
      setLoading(false);
    }
  }, [authorized, user]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (!user) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-md mx-auto bg-white border border-[#D9E2F3] rounded-2xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          <h1 className="font-display text-2xl font-bold text-[#0F1E3D]">
            Painel de Administração
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Inicia sessão com a conta de administrador ({ADMIN_EMAIL}) para gerir encomendas,
            produtos, utilizadores, verificações, cupões e saques.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
          >
            Entrar com Conta Google
          </button>
        </div>
      </section>
    );
  }

  if (!authorized) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-md mx-auto bg-white border border-rose-200 rounded-2xl p-8 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-rose-700 mx-auto" strokeWidth={1.6} />
          <h1 className="font-display text-xl font-bold text-[#0F1E3D]">Acesso Restrito</h1>
          <p className="text-sm text-[#475569]">
            Esta área é exclusiva para o administrador autorizado ({ADMIN_EMAIL}). Sessão atual:{' '}
            <strong>{user.email}</strong>.
          </p>
        </div>
      </section>
    );
  }

  const creditAdminPlatformFees = async (feeAoa: number) => {
    if (!user || feeAoa <= 0) return;
    const adminWalletRef = doc(db, 'wallets', user.uid);
    const snap = await getDoc(adminWalletRef);
    if (snap.exists()) {
      const curr = snap.data() as WalletRecord;
      const nextPlatformFees = (curr.platformFeesAoa || 0) + feeAoa;
      await updateDoc(adminWalletRef, {
        platformFeesAoa: nextPlatformFees,
        updatedAt: serverTimestamp(),
      });
      setAdminWallet({ ...curr, platformFeesAoa: nextPlatformFees });
    } else {
      const created: WalletRecord = {
        uid: user.uid,
        sellerBalanceAoa: 0,
        affiliateBalanceAoa: 0,
        platformFeesAoa: feeAoa,
        totalWithdrawnAoa: 0,
      };
      await setDoc(adminWalletRef, {
        ...created,
        updatedAt: serverTimestamp(),
      });
      setAdminWallet(created);
    }
  };

  const resolveAffiliateUidForOrder = async (rawCode?: string): Promise<string | null> => {
    const cleanCode = rawCode?.trim();
    if (!cleanCode) return null;
    const upperCode = cleanCode.toUpperCase();

    const matchedUser = users.find((u) => u.affiliateCode?.toUpperCase() === upperCode);
    if (matchedUser) return matchedUser.uid;

    const matchedLink = affiliateLinks.find((l) => l.affiliateCode?.toUpperCase() === upperCode);
    if (matchedLink) return matchedLink.affiliateUid;

    const usersSnap = await getDocs(
      query(collection(db, 'users'), where('affiliateCode', '==', cleanCode), limit(1))
    );
    if (!usersSnap.empty) {
      return usersSnap.docs[0].id;
    }

    const linksSnap = await getDocs(
      query(collection(db, 'affiliateLinks'), where('affiliateCode', '==', cleanCode), limit(1))
    );
    if (!linksSnap.empty) {
      return (linksSnap.docs[0].data() as AffiliateLinkRecord).affiliateUid || null;
    }

    return null;
  };

  const handleOrderStatusChange = async (order: OrderRecord, nextStatus: OrderStatus) => {
    const shouldAutoSettle =
      (nextStatus === 'paid' || nextStatus === 'delivered') && !order.walletSettled;

    if (!shouldAutoSettle) {
      try {
        await updateDoc(doc(db, 'orders', order.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        setOrders((prev) =>
          prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o))
        );
        notify(`Pedido ${order.orderCode} atualizado para "${ORDER_STATUS_LABELS[nextStatus].label}".`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      }
      return;
    }

    setSettlingOrderId(order.id);
    try {
      const itemsSnap = await getDocs(query(collection(db, 'orders', order.id, 'items'), limit(50)));
      const items = itemsSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderItemRecord, 'id'>),
      }));

      const affiliateUid = await resolveAffiliateUidForOrder(order.affiliateCode);

      // Resolve product commission metadata for ordered items
      const productMap = new Map<string, Product>();
      products.forEach((p) => productMap.set(p.id, p));
      const missingProductIds = Array.from(
        new Set(items.map((item) => item.productId).filter((pid) => pid && !productMap.has(pid)))
      );
      if (missingProductIds.length > 0) {
        const fetchedProducts = await Promise.all(
          missingProductIds.map((pid) => getDoc(doc(db, 'products', pid)))
        );
        fetchedProducts.forEach((snap) => {
          if (snap.exists()) {
            productMap.set(snap.id, { id: snap.id, ...(snap.data() as Omit<Product, 'id'>) });
          }
        });
      }

      type WalletDelta = { sellerDelta: number; affiliateDelta: number; adminFeeDelta: number };
      const walletDeltas: Record<string, WalletDelta> = {};
      const addWalletDelta = (
        uid: string,
        sellerDelta: number,
        affiliateDelta: number,
        adminFeeDelta: number
      ) => {
        if (!uid) return;
        const curr = walletDeltas[uid] || { sellerDelta: 0, affiliateDelta: 0, adminFeeDelta: 0 };
        walletDeltas[uid] = {
          sellerDelta: curr.sellerDelta + sellerDelta,
          affiliateDelta: curr.affiliateDelta + affiliateDelta,
          adminFeeDelta: curr.adminFeeDelta + adminFeeDelta,
        };
      };

      type LinkDelta = { linkId: string; conversionsDelta: number; earningsDelta: number };
      const linkDeltas: Record<string, LinkDelta> = {};

      let totalAdminFeeAoa = 0;
      let totalSellerNetAoa = 0;
      let totalAffiliateFeeAoa = 0;

      if (items.length > 0) {
        for (const item of items) {
          const prod = productMap.get(item.productId);
          const sellerId = item.sellerId || order.sellerIds?.[0] || '';
          const isAdminOwnedItem = sellerId === user.uid || prod?.platformFeeRate === 0;
          const itemAdminFee = isAdminOwnedItem
            ? 0
            : Math.round(item.lineTotalAoa * PLATFORM_SALE_FEE_RATE);
          const matchedLink = affiliateUid
            ? affiliateLinks.find(
                (l) => l.affiliateUid === affiliateUid && l.productId === item.productId
              )
            : undefined;
          const commissionRate = prod?.commissionRate ?? matchedLink?.commissionRate ?? 10;
          const affiliateMode = prod?.affiliateMode ?? 'aberta';
          const canPayAffiliate =
            Boolean(affiliateUid) &&
            affiliateMode !== 'nenhuma' &&
            (affiliateMode !== 'fechada' || affiliateUid === sellerId);
          const itemAffiliateFee = canPayAffiliate
            ? Math.round((item.lineTotalAoa * commissionRate) / 100)
            : 0;
          const itemSellerNet = Math.max(0, item.lineTotalAoa - itemAdminFee - itemAffiliateFee);

          totalAdminFeeAoa += itemAdminFee;
          totalSellerNetAoa += itemSellerNet;
          totalAffiliateFeeAoa += itemAffiliateFee;

          if (sellerId) {
            addWalletDelta(sellerId, itemSellerNet, 0, 0);
          }
          if (affiliateUid && itemAffiliateFee > 0) {
            addWalletDelta(affiliateUid, 0, itemAffiliateFee, 0);
            const candidateLinkId =
              matchedLink?.id || sanitizeId(`${affiliateUid.slice(0, 12)}_${item.productId}`);
            const currLinkDelta = linkDeltas[candidateLinkId] || {
              linkId: candidateLinkId,
              conversionsDelta: 0,
              earningsDelta: 0,
            };
            linkDeltas[candidateLinkId] = {
              linkId: candidateLinkId,
              conversionsDelta: currLinkDelta.conversionsDelta + item.quantity,
              earningsDelta: currLinkDelta.earningsDelta + itemAffiliateFee,
            };
          }
        }
      } else {
        const fallbackSellerId = order.sellerIds?.[0] || '';
        const isAdminOwnedOrder =
          fallbackSellerId === user.uid && (order.sellerIds?.length || 0) <= 1;
        const adminFee = isAdminOwnedOrder
          ? 0
          : Math.round(order.subtotalAoa * PLATFORM_SALE_FEE_RATE);
        const affiliateFee = affiliateUid ? Math.round((order.subtotalAoa * 10) / 100) : 0;
        const sellerNet = Math.max(0, order.subtotalAoa - adminFee - affiliateFee);
        totalAdminFeeAoa = adminFee;
        totalSellerNetAoa = sellerNet;
        totalAffiliateFeeAoa = affiliateFee;
        if (fallbackSellerId) {
          addWalletDelta(fallbackSellerId, sellerNet, 0, 0);
        }
        if (affiliateUid && affiliateFee > 0) {
          addWalletDelta(affiliateUid, 0, affiliateFee, 0);
        }
      }

      if (totalAdminFeeAoa > 0) {
        addWalletDelta(user.uid, 0, 0, totalAdminFeeAoa);
      }

      const participantUids = Object.keys(walletDeltas);
      const linkIds = Object.keys(linkDeltas);

      let updatedAdminWallet: WalletRecord | null = null;
      const updatedLinkValues: Record<string, { conversions: number; earningsAoa: number }> = {};

      const txResult = await runTransaction(db, async (tx) => {
        const orderRef = doc(db, 'orders', order.id);
        const freshOrderSnap = await tx.get(orderRef);
        if (!freshOrderSnap.exists()) {
          throw new Error('Pedido não encontrado.');
        }

        const freshOrder = freshOrderSnap.data() as OrderRecord;
        if (freshOrder.walletSettled) {
          tx.update(orderRef, {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
          return { alreadySettled: true as const };
        }

        const walletRefs = participantUids.map((uid) => doc(db, 'wallets', uid));
        const linkRefs = linkIds.map((id) => doc(db, 'affiliateLinks', id));
        const [walletSnaps, linkSnaps] = await Promise.all([
          Promise.all(walletRefs.map((ref) => tx.get(ref))),
          Promise.all(linkRefs.map((ref) => tx.get(ref))),
        ]);

        walletSnaps.forEach((snap, idx) => {
          const uid = participantUids[idx];
          const d = walletDeltas[uid];
          const ref = walletRefs[idx];

          if (snap.exists()) {
            const curr = snap.data() as WalletRecord;
            const nextSeller = (curr.sellerBalanceAoa || 0) + d.sellerDelta;
            const nextAff = (curr.affiliateBalanceAoa || 0) + d.affiliateDelta;
            const nextAdminFees = (curr.platformFeesAoa || 0) + d.adminFeeDelta;
            tx.update(ref, {
              sellerBalanceAoa: nextSeller,
              affiliateBalanceAoa: nextAff,
              platformFeesAoa: nextAdminFees,
              updatedAt: serverTimestamp(),
            });
            if (uid === user.uid) {
              updatedAdminWallet = {
                ...curr,
                sellerBalanceAoa: nextSeller,
                affiliateBalanceAoa: nextAff,
                platformFeesAoa: nextAdminFees,
              };
            }
          } else {
            const createdWallet: WalletRecord = {
              uid,
              sellerBalanceAoa: d.sellerDelta,
              affiliateBalanceAoa: d.affiliateDelta,
              platformFeesAoa: d.adminFeeDelta,
              totalWithdrawnAoa: 0,
            };
            tx.set(ref, {
              ...createdWallet,
              updatedAt: serverTimestamp(),
            });
            if (uid === user.uid) {
              updatedAdminWallet = createdWallet;
            }
          }
        });

        linkSnaps.forEach((snap, idx) => {
          if (!snap.exists()) return;
          const linkId = linkIds[idx];
          const ld = linkDeltas[linkId];
          const curr = snap.data() as AffiliateLinkRecord;
          const nextConversions = (curr.conversions || 0) + ld.conversionsDelta;
          const nextEarnings = (curr.earningsAoa || 0) + ld.earningsDelta;
          tx.update(linkRefs[idx], {
            conversions: nextConversions,
            earningsAoa: nextEarnings,
            updatedAt: serverTimestamp(),
          });
          updatedLinkValues[linkId] = {
            conversions: nextConversions,
            earningsAoa: nextEarnings,
          };
        });

        tx.update(orderRef, {
          status: nextStatus,
          walletSettled: true,
          platformFeeAoa: totalAdminFeeAoa,
          sellerNetAoa: totalSellerNetAoa,
          updatedAt: serverTimestamp(),
        });

        return { alreadySettled: false as const };
      });

      if (txResult.alreadySettled) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id ? { ...o, status: nextStatus, walletSettled: true } : o
          )
        );
        notify(`Pedido ${order.orderCode} atualizado para "${ORDER_STATUS_LABELS[nextStatus].label}".`);
        return;
      }

      if (updatedAdminWallet) {
        setAdminWallet(updatedAdminWallet);
      }
      if (Object.keys(updatedLinkValues).length > 0) {
        setAffiliateLinks((prev) =>
          prev.map((l) =>
            updatedLinkValues[l.id]
              ? {
                  ...l,
                  conversions: updatedLinkValues[l.id].conversions,
                  earningsAoa: updatedLinkValues[l.id].earningsAoa,
                }
              : l
          )
        );
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: nextStatus,
                walletSettled: true,
                platformFeeAoa: totalAdminFeeAoa,
                sellerNetAoa: totalSellerNetAoa,
              }
            : o
        )
      );

      const parts = [
        `Vendedor ${formatAoa(totalSellerNetAoa)}`,
        totalAdminFeeAoa > 0
          ? `Taxa Admin ${formatAoa(totalAdminFeeAoa)}`
          : 'Taxa Admin Isenta (0 Kz · Produto do Dono)',
      ];
      if (totalAffiliateFeeAoa > 0 && order.affiliateCode) {
        parts.push(`Afiliado (${order.affiliateCode}) ${formatAoa(totalAffiliateFeeAoa)}`);
      }
      notify(
        `Pedido ${order.orderCode} marcado como "${ORDER_STATUS_LABELS[nextStatus].label}" e carteiras creditadas automaticamente (${parts.join(' · ')}).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${order.id}`);
    } finally {
      setSettlingOrderId(null);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      notify('Pedido eliminado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${orderId}`);
    }
  };

  const handleToggleProductStatus = async (product: Product) => {
    const nextStatus = product.status === 'active' ? 'paused' : 'active';
    try {
      await updateDoc(doc(db, 'products', product.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, status: nextStatus } : p))
      );
      await onCatalogMutated();
      notify(`Produto "${product.title}" ${nextStatus === 'active' ? 'ativado' : 'pausado'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

  const handleToggleFeatured = async (product: Product) => {
    const nextFeatured = !product.featured;
    try {
      await updateDoc(doc(db, 'products', product.id), {
        featured: nextFeatured,
        updatedAt: serverTimestamp(),
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, featured: nextFeatured } : p))
      );
      await onCatalogMutated();
      notify(
        nextFeatured
          ? `"${product.title}" marcado como destaque.`
          : `"${product.title}" removido dos destaques.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      await onCatalogMutated();
      notify('Produto removido da plataforma.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleUserRoleChange = async (targetUser: UserProfile, nextRole: UserRole) => {
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      setUsers((prev) =>
        prev.map((u) => (u.uid === targetUser.uid ? { ...u, role: nextRole } : u))
      );
      notify(`Perfil de ${targetUser.displayName} atualizado.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  const handleDeleteAffiliateLink = async (linkId: string) => {
    try {
      await deleteDoc(doc(db, 'affiliateLinks', linkId));
      setAffiliateLinks((prev) => prev.filter((l) => l.id !== linkId));
      notify('Link de afiliado eliminado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `affiliateLinks/${linkId}`);
    }
  };

  const handleWithdrawalStatusChange = async (
    w: WithdrawalRecord,
    nextStatus: WithdrawalStatus
  ) => {
    try {
      const feeAoa = w.feeAoa ?? WITHDRAWAL_FEE_AOA;
      const shouldSettleFee = w.status !== 'paid' && nextStatus === 'paid' && !w.feeSettled;

      await updateDoc(doc(db, 'withdrawals', w.id), {
        status: nextStatus,
        ...(shouldSettleFee ? { feeSettled: true } : {}),
        updatedAt: serverTimestamp(),
      });

      if (w.status !== 'paid' && nextStatus === 'paid') {
        const walletRef = doc(db, 'wallets', w.uid);
        const walletSnap = await getDoc(walletRef);
        if (walletSnap.exists()) {
          const curr = walletSnap.data() as WalletRecord;
          await updateDoc(walletRef, {
            totalWithdrawnAoa: curr.totalWithdrawnAoa + w.amountAoa,
            updatedAt: serverTimestamp(),
          });
        }
        if (shouldSettleFee) {
          await creditAdminPlatformFees(feeAoa);
        }
      }

      setWithdrawals((prev) =>
        prev.map((item) =>
          item.id === w.id
            ? { ...item, status: nextStatus, feeSettled: shouldSettleFee ? true : item.feeSettled }
            : item
        )
      );
      notify(
        shouldSettleFee
          ? `Saque pago! Taxa de ${formatAoa(feeAoa)} creditada na conta do administrador.`
          : `Saque de ${w.userName} atualizado para "${WITHDRAWAL_STATUS_LABELS[nextStatus].label}".`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${w.id}`);
    }
  };

  const handleReviewVerification = async (
    v: AccountVerificationRecord,
    nextStatus: 'verified' | 'rejected'
  ) => {
    try {
      await updateDoc(doc(db, 'verifications', v.uid), {
        status: nextStatus,
        reviewNote:
          nextStatus === 'verified'
            ? 'Conta validada pela administração AngolaMarket.'
            : 'Dados inválidos ou ilegíveis. Volta a submeter.',
        updatedAt: serverTimestamp(),
      });
      setVerifications((prev) =>
        prev.map((item) => (item.uid === v.uid ? { ...item, status: nextStatus } : item))
      );
      notify(
        nextStatus === 'verified'
          ? `Conta de ${v.displayName} verificada!`
          : `Verificação de ${v.displayName} rejeitada.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `verifications/${v.uid}`);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newCouponCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);
    const cleanTitle = newCouponTitle.trim().slice(0, 80);
    const cleanDesc = newCouponDesc.trim().slice(0, 200);
    const val = Math.max(1, Math.round(Number(newCouponValue) || 0));
    const minOrd = Math.max(0, Math.round(Number(newCouponMinOrder) || 0));

    if (cleanCode.length < 3 || cleanTitle.length < 3 || cleanDesc.length < 4) {
      notify('Preenche o código, título e descrição do cupão.');
      return;
    }

    const couponId = sanitizeId(cleanCode);
    try {
      await setDoc(doc(db, 'coupons', couponId), {
        code: cleanCode,
        title: cleanTitle,
        description: cleanDesc,
        discountType: newCouponType,
        discountValue: val,
        minOrderAoa: minOrd,
        active: true,
        expiresLabel: 'Campanha AngolaMarket',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewCouponCode('');
      setNewCouponTitle('');
      setNewCouponDesc('');
      notify(`Cupão ${cleanCode} publicado.`);
      await loadAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `coupons/${couponId}`);
    }
  };

  const handleToggleCoupon = async (c: CouponRecord) => {
    try {
      await updateDoc(doc(db, 'coupons', c.id), {
        active: !c.active,
        updatedAt: serverTimestamp(),
      });
      setCoupons((prev) => prev.map((item) => (item.id === c.id ? { ...item, active: !c.active } : item)));
      notify(`Cupão ${c.code} ${!c.active ? 'ativado' : 'desativado'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `coupons/${c.id}`);
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    try {
      await deleteDoc(doc(db, 'coupons', couponId));
      setCoupons((prev) => prev.filter((c) => c.id !== couponId));
      notify('Cupão eliminado.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coupons/${couponId}`);
    }
  };

  const handleSavePaymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanIban = platformIban.trim().slice(0, 45);
    const cleanHolder = platformIbanHolder.trim().slice(0, 100);
    const cleanMcx = platformMcxNumber.trim().slice(0, 30);
    const cleanEntity = platformRefEntity.trim().slice(0, 20);
    const cleanRefCode = platformRefCode.trim().slice(0, 40);

    if (!cleanIban && !cleanMcx && (!cleanEntity || !cleanRefCode)) {
      notify('Preenche pelo menos um meio de recebimento (IBAN, Multicaixa Express ou Referência).');
      return;
    }

    setSavingPayments(true);
    try {
      await setDoc(doc(db, 'platformSettings', 'payments'), {
        iban: cleanIban,
        ...(cleanHolder ? { ibanHolder: cleanHolder } : {}),
        multicaixaExpressNumber: cleanMcx,
        referenceEntity: cleanEntity,
        referenceCode: cleanRefCode,
        updatedAt: serverTimestamp(),
      });
      await onPaymentConfigUpdated?.();
      notify('Dados de pagamento da plataforma guardados e visíveis para os clientes no checkout.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platformSettings/payments');
    } finally {
      setSavingPayments(false);
    }
  };

  const handleToggleSellingMode = async (nextAdminOnly: boolean) => {
    setSavingMarketplaceMode(true);
    try {
      await setDoc(doc(db, 'platformSettings', 'marketplace'), {
        adminOnlySelling: nextAdminOnly,
        ...(user?.uid ? { adminUid: user.uid } : {}),
        updatedAt: serverTimestamp(),
      });
      setAdminOnlySelling(nextAdminOnly);
      await onMarketplaceConfigUpdated?.();
      notify(
        nextAdminOnly
          ? 'Modo restrito ativado: apenas o administrador pode publicar e vender produtos.'
          : 'Modo aberto ativado: qualquer utilizador pode publicar e vender produtos na plataforma.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platformSettings/marketplace');
    } finally {
      setSavingMarketplaceMode(false);
    }
  };

  const resetZoneForm = () => {
    setEditingZoneId(null);
    setZoneProvince('Luanda');
    setZoneMunicipality('');
    setZoneNeighborhood('');
    setZoneStopFeeAoa('1500');
    setZoneHomeFeeAoa('2500');
  };

  const handleSaveDeliveryZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMunicipality = zoneMunicipality.trim().slice(0, 60);
    const cleanNeighborhood = zoneNeighborhood.trim().slice(0, 80);
    const stopFee = Math.max(0, Math.min(500000, Math.round(Number(zoneStopFeeAoa) || 0)));
    const homeFee = Math.max(0, Math.min(500000, Math.round(Number(zoneHomeFeeAoa) || 0)));

    if (cleanMunicipality.length < 2 || cleanNeighborhood.length < 2) {
      notify('Preenche o nome do município e do bairro (mínimo 2 caracteres).');
      return;
    }

    setSavingZone(true);
    const zoneId = editingZoneId || sanitizeId(doc(collection(db, 'deliveryZones')).id);
    try {
      if (editingZoneId) {
        await updateDoc(doc(db, 'deliveryZones', zoneId), {
          province: zoneProvince,
          municipality: cleanMunicipality,
          neighborhood: cleanNeighborhood,
          stopFeeAoa: stopFee,
          homeFeeAoa: homeFee,
          updatedAt: serverTimestamp(),
        });
        notify(`Zona ${cleanNeighborhood} (${cleanMunicipality}) atualizada.`);
      } else {
        await setDoc(doc(db, 'deliveryZones', zoneId), {
          province: zoneProvince,
          municipality: cleanMunicipality,
          neighborhood: cleanNeighborhood,
          stopFeeAoa: stopFee,
          homeFeeAoa: homeFee,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify(`Zona ${cleanNeighborhood} (${cleanMunicipality}) adicionada.`);
      }
      resetZoneForm();
      await loadAdminData();
      await onDeliveryZonesUpdated?.();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `deliveryZones/${zoneId}`);
    } finally {
      setSavingZone(false);
    }
  };

  const handleToggleDeliveryZone = async (zone: DeliveryZone) => {
    try {
      await updateDoc(doc(db, 'deliveryZones', zone.id), {
        active: !zone.active,
        updatedAt: serverTimestamp(),
      });
      setDeliveryZones((prev) =>
        prev.map((z) => (z.id === zone.id ? { ...z, active: !z.active } : z))
      );
      await onDeliveryZonesUpdated?.();
      notify(`Zona ${zone.neighborhood} ${!zone.active ? 'ativada' : 'desativada'}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `deliveryZones/${zone.id}`);
    }
  };

  const handleDeleteDeliveryZone = async (zoneId: string) => {
    try {
      await deleteDoc(doc(db, 'deliveryZones', zoneId));
      setDeliveryZones((prev) => prev.filter((z) => z.id !== zoneId));
      if (editingZoneId === zoneId) resetZoneForm();
      await onDeliveryZonesUpdated?.();
      notify('Zona de entrega removida.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `deliveryZones/${zoneId}`);
    }
  };

  const handleResetTestValues = async () => {
    if (!authorized || !user) return;
    setResettingTestValues(true);
    try {
      // 1. Delete all test orders and their item subcollections
      while (true) {
        const ordersSnap = await getDocs(query(collection(db, 'orders'), limit(100)));
        if (ordersSnap.empty) break;
        for (const orderDoc of ordersSnap.docs) {
          while (true) {
            const itemsSnap = await getDocs(
              query(collection(db, 'orders', orderDoc.id, 'items'), limit(100))
            );
            if (itemsSnap.empty) break;
            await Promise.all(
              itemsSnap.docs.map((itemDoc) =>
                deleteDoc(doc(db, 'orders', orderDoc.id, 'items', itemDoc.id))
              )
            );
          }
          await deleteDoc(doc(db, 'orders', orderDoc.id));
        }
      }

      // 2. Delete all test withdrawals
      while (true) {
        const wSnap = await getDocs(query(collection(db, 'withdrawals'), limit(100)));
        if (wSnap.empty) break;
        await Promise.all(wSnap.docs.map((d) => deleteDoc(doc(db, 'withdrawals', d.id))));
      }

      // 3. Delete all test abandoned checkouts
      while (true) {
        const abSnap = await getDocs(query(collection(db, 'abandonedCheckouts'), limit(100)));
        if (abSnap.empty) break;
        await Promise.all(abSnap.docs.map((d) => deleteDoc(doc(db, 'abandonedCheckouts', d.id))));
      }

      // 4. Zero all wallet balances across users and admin
      const walletsSnap = await getDocs(query(collection(db, 'wallets'), limit(200)));
      await Promise.all(
        walletsSnap.docs.map((wDoc) =>
          updateDoc(doc(db, 'wallets', wDoc.id), {
            sellerBalanceAoa: 0,
            affiliateBalanceAoa: 0,
            platformFeesAoa: 0,
            totalWithdrawnAoa: 0,
            updatedAt: serverTimestamp(),
          })
        )
      );

      // 5. Zero all affiliate link metrics (clicks, conversions, earnings)
      const linksSnap = await getDocs(query(collection(db, 'affiliateLinks'), limit(200)));
      await Promise.all(
        linksSnap.docs.map((lDoc) =>
          updateDoc(doc(db, 'affiliateLinks', lDoc.id), {
            clicks: 0,
            conversions: 0,
            earningsAoa: 0,
            updatedAt: serverTimestamp(),
          })
        )
      );

      // 6. Zero product click counters while keeping catalog products intact
      const prodsSnap = await getDocs(query(collection(db, 'products'), limit(200)));
      const prodsWithClicks = prodsSnap.docs.filter(
        (pDoc) => ((pDoc.data() as { clicks?: number }).clicks || 0) > 0
      );
      await Promise.all(
        prodsWithClicks.map((pDoc) =>
          updateDoc(doc(db, 'products', pDoc.id), {
            clicks: 0,
            updatedAt: serverTimestamp(),
          })
        )
      );

      setOrders([]);
      setWithdrawals([]);
      setAdminWallet((prev) =>
        prev
          ? {
              ...prev,
              sellerBalanceAoa: 0,
              affiliateBalanceAoa: 0,
              platformFeesAoa: 0,
              totalWithdrawnAoa: 0,
            }
          : null
      );
      setAffiliateLinks((prev) =>
        prev.map((l) => ({ ...l, clicks: 0, conversions: 0, earningsAoa: 0 }))
      );
      setProducts((prev) => prev.map((p) => ({ ...p, clicks: 0 })));
      setConfirmingReset(false);

      await onCatalogMutated();
      await onTestValuesReset?.();
      notify('Todos os valores de teste foram zerados com sucesso.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'admin_reset_test_values');
    } finally {
      setResettingTestValues(false);
    }
  };

  const resolveOrderPlatformFee = (order: OrderRecord) => {
    if (typeof order.platformFeeAoa === 'number') return order.platformFeeAoa;
    const onlyAdminSeller =
      Boolean(user?.uid) &&
      Array.isArray(order.sellerIds) &&
      order.sellerIds.length > 0 &&
      order.sellerIds.every((id) => id === user?.uid);
    return onlyAdminSeller ? 0 : Math.round(order.subtotalAoa * PLATFORM_SALE_FEE_RATE);
  };

  const validOrdersList = orders.filter((o) => o.status !== 'cancelled');
  const grossRevenue = validOrdersList.reduce((sum, o) => sum + o.totalAoa, 0);
  const totalSalesFeesAoa = validOrdersList.reduce(
    (sum, o) => sum + resolveOrderPlatformFee(o),
    0
  );
  const totalWithdrawalFeesAoa = withdrawals
    .filter((w) => w.status !== 'cancelled')
    .reduce((sum, w) => sum + (w.feeAoa ?? WITHDRAWAL_FEE_AOA), 0);
  const adminAccountTotalAoa = totalSalesFeesAoa + totalWithdrawalFeesAoa;
  const adminWalletCreditedAoa = adminWallet?.platformFeesAoa || 0;
  const activeProductsCount = products.filter((p) => p.status === 'active').length;
  const pendingWithdrawalsCount = withdrawals.filter((w) => w.status === 'pending').length;

  return (
    <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D9E2F3] pb-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
            Administração · {ADMIN_EMAIL}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
            Painel de Controlo AngolaMarket
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Gere encomendas, modera anúncios, verifica contas, publica cupões, aprova saques e
            acompanha os saldos das taxas na conta do administrador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setConfirmingReset((prev) => !prev)}
            disabled={loading || resettingTestValues}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Zerar Valores de Teste</span>
          </button>

          <button
            type="button"
            onClick={loadAdminData}
            disabled={loading || resettingTestValues}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'A atualizar...' : 'Atualizar Dados'}</span>
          </button>
        </div>
      </div>

      {confirmingReset && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 py-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
          <div className="space-y-1">
            <div className="font-bold text-sm text-rose-950">
              Confirmar limpeza dos valores de teste?
            </div>
            <p className="leading-relaxed">
              Esta ação vai eliminar todos os pedidos, pedidos de saque e checkouts abandonados de
              teste e zerar todas as carteiras, comissões de afiliados e contadores de cliques. Os
              produtos, contas, cupões e zonas de entrega permanecem intactos.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              disabled={resettingTestValues}
              className="px-3.5 py-2 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-rose-100/50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleResetTestValues}
              disabled={resettingTestValues}
              className="px-4 py-2 rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
            >
              {resettingTestValues ? 'A zerar valores...' : 'Confirmar e Zerar Tudo'}
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {offlineError && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" />
            <span>{offlineError}</span>
          </div>
          <button
            type="button"
            onClick={loadAdminData}
            disabled={loading}
            className="px-3 py-1.5 rounded-md bg-amber-700 text-white hover:bg-amber-800 transition-colors cursor-pointer self-start sm:self-auto"
          >
            {loading ? 'A ligar...' : 'Tentar Novamente'}
          </button>
        </div>
      )}

      {/* Admin Platform Account Balance Banner (10% sales + 200 Kz withdrawal fees) */}
      <div className="bg-[#0B4FD9] text-white rounded-2xl p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div>
          <div className="text-xs text-[#BFDBFE] font-semibold">Conta do Administrador (Total)</div>
          <div className="font-display text-2xl sm:text-3xl font-bold mt-1 tabular-nums">
            {formatAoa(adminAccountTotalAoa)}
          </div>
          <div className="text-[11px] text-white/80 mt-1 tabular-nums">
            Na carteira admin: {formatAoa(adminWalletCreditedAoa)}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#BFDBFE]">Comissões de Venda (10% terceiros)</div>
          <div className="font-display text-xl sm:text-2xl font-bold mt-1 tabular-nums">
            {formatAoa(totalSalesFeesAoa)}
          </div>
          <div className="text-[11px] text-white/80 mt-1 tabular-nums">
            {validOrdersList.length} venda(s) válidas
          </div>
        </div>
        <div>
          <div className="text-xs text-[#BFDBFE]">Taxas de Saque (200 Kz)</div>
          <div className="font-display text-xl sm:text-2xl font-bold mt-1 tabular-nums">
            {formatAoa(totalWithdrawalFeesAoa)}
          </div>
          <div className="text-[11px] text-white/80 mt-1 tabular-nums">
            {withdrawals.filter((w) => w.status !== 'cancelled').length} levantamento(s)
          </div>
        </div>
        <div>
          <div className="text-xs text-[#BFDBFE]">Volume Bruto & Rede</div>
          <div className="font-display text-xl sm:text-2xl font-bold mt-1 tabular-nums">
            {formatAoa(grossRevenue)}
          </div>
          <div className="text-[11px] text-white/80 mt-1 tabular-nums">
            {activeProductsCount}/{products.length} produtos · {users.length} contas ·{' '}
            {pendingWithdrawalsCount} saques pend.
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EBF1FC] border border-[#D9E2F3] rounded-lg overflow-x-auto max-w-full">
        {(
          [
            ['orders', `Pedidos (${orders.length})`],
            ['delivery', `Entregas (${deliveryZones.length})`],
            ['payments', 'Dados de Pagamento'],
            ['products', `Produtos (${products.length})`],
            ['users', `Utilizadores (${users.length})`],
            ['affiliates', `Afiliados (${affiliateLinks.length})`],
            ['withdrawals', `Saques (${withdrawals.length})`],
            ['verifications', `Verificações (${verifications.length})`],
            ['coupons', `Cupões (${coupons.length})`],
          ] as Array<[AdminSection, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              section === key
                ? 'bg-white text-[#0B4FD9] shadow-sm'
                : 'text-[#475569] hover:text-[#0F1E3D]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Orders Management */}
      {section === 'orders' && (
        <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          {orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              Ainda não existem pedidos registados na plataforma.
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#0F1E3D]">
                        {order.orderCode}
                      </span>
                      <span className="text-xs text-[#475569]">·</span>
                      <span className="text-sm font-semibold text-[#0F1E3D]">
                        {order.buyerName}
                      </span>
                      <span className="text-xs text-[#475569]">({order.buyerPhone})</span>
                    </div>
                    <div className="text-xs text-[#475569]">
                      {order.province}
                      {order.deliveryMunicipality ? ` › ${order.deliveryMunicipality}` : ''}
                      {order.deliveryNeighborhood ? ` › ${order.deliveryNeighborhood}` : ''} —{' '}
                      {order.deliveryAddress}
                      {order.deliveryTier
                        ? ` · (${DELIVERY_TIER_LABELS[order.deliveryTier].shortLabel})`
                        : ''}
                      {(order.deliveryDay || order.deliveryDate) && (
                        <>
                          {' '}· Dia agendado:{' '}
                          <strong className="text-[#0B4FD9] tabular-nums">
                            {formatDeliverySchedule(order.deliveryDay, order.deliveryDate)}
                          </strong>
                        </>
                      )}
                    </div>
                    <div className="text-xs text-[#475569] tabular-nums">
                      {PAYMENT_METHOD_LABELS[order.paymentMethod].name} · Ref:{' '}
                      <span className="font-mono">{order.paymentReference || '—'}</span>
                      {order.affiliateCode ? ` · Afiliado: ${order.affiliateCode}` : ''}
                    </div>
                    {(() => {
                      const adminFee = resolveOrderPlatformFee(order);
                      const sellerNet =
                        order.sellerNetAoa ?? Math.max(0, order.subtotalAoa - adminFee);
                      const affiliateShare = order.walletSettled
                        ? Math.max(0, order.subtotalAoa - adminFee - sellerNet)
                        : 0;
                      return (
                        <div className="text-xs text-[#475569] tabular-nums">
                          {adminFee === 0 ? 'Taxa Admin (Isento 0%):' : 'Taxa Admin (10%):'}{' '}
                          <strong className={adminFee === 0 ? 'text-emerald-700' : 'text-[#0B4FD9]'}>
                            {formatAoa(adminFee)}
                          </strong>{' '}
                          · Lojista: <strong>{formatAoa(sellerNet)}</strong>
                          {affiliateShare > 0 && (
                            <>
                              {' '}· Afiliado ({order.affiliateCode}):{' '}
                              <strong className="text-emerald-700">{formatAoa(affiliateShare)}</strong>
                            </>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <span className="font-bold text-sm text-[#0F1E3D] tabular-nums">
                      {formatAoa(order.totalAoa)}
                    </span>

                    {order.status !== 'cancelled' && (
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border ${
                          order.walletSettled
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-[#F5F8FF] border-[#D9E2F3] text-[#475569]'
                        }`}
                      >
                        {settlingOrderId === order.id ? (
                          'A creditar carteiras...'
                        ) : order.walletSettled ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Carteiras Creditadas</span>
                          </>
                        ) : (
                          'Crédito automático ao marcar Pago/Entregue'
                        )}
                      </span>
                    )}

                    <select
                      value={order.status}
                      disabled={settlingOrderId === order.id}
                      aria-label={`Estado do pedido ${order.orderCode}`}
                      onChange={(e) =>
                        handleOrderStatusChange(order, e.target.value as OrderStatus)
                      }
                      className="px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold bg-white disabled:opacity-50 focus:outline-none focus:border-[#0B4FD9]"
                    >
                      {ALL_ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_LABELS[st].label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleDeleteOrder(order.id)}
                      aria-label={`Eliminar pedido ${order.orderCode}`}
                      className="p-2 rounded-lg border border-[#D9E2F3] text-[#64748B] hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Delivery Municipalities & Neighborhoods Management */}
      {section === 'delivery' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveDeliveryZone}
            className="lg:col-span-5 bg-white border border-[#D9E2F3] rounded-xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFF4FF]">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-[#0B4FD9]" />
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F1E3D]">
                    {editingZoneId ? 'Editar Bairro de Entrega' : 'Configurar Município e Bairro'}
                  </h2>
                  <p className="text-[11px] text-[#475569]">
                    Define os 2 valores: entrega até à paragem do bairro e até à casa do cliente.
                  </p>
                </div>
              </div>
              {editingZoneId && (
                <button
                  type="button"
                  onClick={resetZoneForm}
                  className="text-xs font-semibold text-[#475569] hover:text-[#0F1E3D] cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Província</label>
              <select
                value={zoneProvince}
                onChange={(e) => setZoneProvince(e.target.value as DeliveryProvince)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-sm focus:outline-none focus:border-[#0B4FD9]"
              >
                {DELIVERY_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Município
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={zoneMunicipality}
                  onChange={(e) => setZoneMunicipality(e.target.value)}
                  placeholder="Ex: Talatona, Viana, Catete..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Bairro / Zona
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={zoneNeighborhood}
                  onChange={(e) => setZoneNeighborhood(e.target.value)}
                  placeholder="Ex: Benfica, Camama, Kilamba..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3]">
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Entrega até à Paragem (Kz)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={500000}
                  value={zoneStopFeeAoa}
                  onChange={(e) => setZoneStopFeeAoa(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] bg-white text-sm tabular-nums focus:outline-none focus:border-[#0B4FD9]"
                />
                <span className="block text-[10px] text-[#64748B] mt-1">
                  Paragem principal do bairro
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3]">
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Entrega até à Casa (Kz)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={500000}
                  value={zoneHomeFeeAoa}
                  onChange={(e) => setZoneHomeFeeAoa(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] bg-white text-sm tabular-nums focus:outline-none focus:border-[#0B4FD9]"
                />
                <span className="block text-[10px] text-[#64748B] mt-1">
                  Direto à porta do cliente
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingZone}
              className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-xs sm:text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-50 transition-colors cursor-pointer min-h-[44px]"
            >
              {savingZone
                ? 'A guardar zona...'
                : editingZoneId
                  ? 'Atualizar Município e Bairro'
                  : 'Guardar Zona de Entrega'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#D9E2F3] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#0B4FD9]" />
                <h3 className="font-display text-base font-bold text-[#0F1E3D]">
                  Municípios e Bairros Configurados ({deliveryZones.length})
                </h3>
              </div>
              <span className="text-[11px] text-[#475569]">Luanda & Icolo e Bengo</span>
            </div>

            {deliveryZones.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#475569] space-y-2">
                <p>Ainda não configuraste nenhum município ou bairro de entrega.</p>
                <p className="text-xs text-[#64748B]">
                  Adiciona municípios e bairros ao lado para que os clientes escolham entre
                  entrega até à paragem ou até à casa no checkout.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#D9E2F3]">
                {deliveryZones.map((zone) => (
                  <div
                    key={zone.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#0B4FD9]">{zone.province}</span>
                        <span className="text-[#94A3B8]">›</span>
                        <span className="text-sm font-bold text-[#0F1E3D]">
                          {zone.municipality}
                        </span>
                        <span className="text-[#94A3B8]">›</span>
                        <span className="text-sm font-semibold text-[#334155]">
                          {zone.neighborhood}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            zone.active ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          · {zone.active ? 'Ativa' : 'Inativa'}
                        </span>
                      </div>
                      <div className="text-xs text-[#475569] tabular-nums">
                        Paragem do bairro:{' '}
                        <strong className="text-[#0F1E3D]">{formatAoa(zone.stopFeeAoa)}</strong> ·
                        Casa do cliente:{' '}
                        <strong className="text-[#0B4FD9]">{formatAoa(zone.homeFeeAoa)}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingZoneId(zone.id);
                          setZoneProvince(zone.province);
                          setZoneMunicipality(zone.municipality);
                          setZoneNeighborhood(zone.neighborhood);
                          setZoneStopFeeAoa(String(zone.stopFeeAoa));
                          setZoneHomeFeeAoa(String(zone.homeFeeAoa));
                        }}
                        aria-label={`Editar ${zone.neighborhood}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleDeliveryZone(zone)}
                        className="px-3 py-1.5 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                      >
                        {zone.active ? 'Desativar' : 'Ativar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDeliveryZone(zone.id)}
                        aria-label={`Eliminar ${zone.neighborhood}`}
                        className="p-2 rounded-lg border border-[#D9E2F3] text-[#64748B] hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Products Moderation & Marketplace Selling Gate */}
      {section === 'products' && (
        <div className="space-y-5">
          {/* Admin-only vs Open Selling Control Card */}
          <div className="bg-white border border-[#D9E2F3] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
                {adminOnlySelling ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                <span>
                  Permissão para Vender Produtos:{' '}
                  {adminOnlySelling ? 'Apenas Administrador' : 'Aberta a Todos'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                {adminOnlySelling
                  ? 'De momento apenas a tua conta de administrador pode publicar e vender produtos na plataforma. Outros utilizadores continuam a poder comprar e promover como afiliados.'
                  : 'Todos os utilizadores verificados podem cadastrar e vender os seus próprios produtos na plataforma.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={savingMarketplaceMode || adminOnlySelling}
                onClick={() => handleToggleSellingMode(true)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[40px] ${
                  adminOnlySelling
                    ? 'bg-[#0B2252] text-white cursor-default'
                    : 'border border-[#D9E2F3] bg-white text-[#0F1E3D] hover:bg-[#EFF4FF]'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Apenas Administrador</span>
              </button>
              <button
                type="button"
                disabled={savingMarketplaceMode || !adminOnlySelling}
                onClick={() => handleToggleSellingMode(false)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[40px] ${
                  !adminOnlySelling
                    ? 'bg-[#0B4FD9] text-white cursor-default'
                    : 'border border-[#D9E2F3] bg-white text-[#0F1E3D] hover:bg-[#EFF4FF]'
                }`}
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Abrir para Todos</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
            {products.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#475569]">
                Sem produtos publicados no momento.
              </div>
            ) : (
              <div className="divide-y divide-[#D9E2F3]">
                {products.map((product) => (
                  <div
                    key={product.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                        <span>{CATEGORY_LABELS[product.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{product.sellerName}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            product.status === 'active'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {product.status === 'active' ? 'Ativo' : 'Pausado'}
                        </span>
                        {product.stock <= 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-700 font-bold">Esgotado (0 un.)</span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-[#0F1E3D] truncate">
                        {product.title}
                      </div>
                      <div className="text-xs text-[#475569] tabular-nums">
                        {formatAoa(product.priceAoa)} · Stock:{' '}
                        <strong className={product.stock <= 0 ? 'text-rose-700' : 'text-[#0F1E3D]'}>
                          {product.stock <= 0 ? 'Esgotado' : `${product.stock} un.`}
                        </strong>{' '}
                        {product.affiliateMode === 'nenhuma'
                          ? '· Sem afiliados'
                          : `· Comissão: ${product.commissionRate}%`}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleFeatured(product)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                          product.featured
                            ? 'border-[#0B4FD9] bg-[#EFF4FF] text-[#0B4FD9]'
                            : 'border-[#D9E2F3] text-[#475569] hover:text-[#0F1E3D]'
                        }`}
                      >
                        <Star className="w-3.5 h-3.5" />
                        <span>{product.featured ? 'Em Destaque' : 'Destacar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleProductStatus(product)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                      >
                        {product.status === 'active' ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>Pausar</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>Ativar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product.id)}
                        aria-label={`Eliminar ${product.title}`}
                        className="p-2 rounded-lg border border-[#D9E2F3] text-[#64748B] hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Users Management */}
      {section === 'users' && (
        <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F5F8FF] border-b border-[#D9E2F3] text-xs text-[#475569]">
            As carteiras dos utilizadores são creditadas automaticamente quando os respetivos
            pedidos são marcados como <strong className="text-[#0F1E3D]">Pago</strong> ou{' '}
            <strong className="text-[#0F1E3D]">Entregue</strong> na aba Pedidos.
          </div>
          {users.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              Sem utilizadores registados.
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F1E3D]">{u.displayName}</div>
                    <div className="text-xs text-[#475569] font-mono mt-0.5">
                      Código Afiliado: {u.affiliateCode}
                      {u.storeName ? ` · Loja: ${u.storeName}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={u.role}
                      aria-label={`Função de ${u.displayName}`}
                      onChange={(e) => handleUserRoleChange(u, e.target.value as UserRole)}
                      className="px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold bg-white focus:outline-none focus:border-[#0B4FD9]"
                    >
                      <option value="buyer">Comprador</option>
                      <option value="seller">Vendedor</option>
                      <option value="affiliate">Afiliado</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Affiliate Links Tracking */}
      {section === 'affiliates' && (
        <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F5F8FF] border-b border-[#D9E2F3] text-xs text-[#475569]">
            As comissões dos afiliados são calculadas e creditadas automaticamente na carteira do
            afiliado quando um pedido com o seu código é marcado como{' '}
            <strong className="text-[#0F1E3D]">Pago</strong> ou{' '}
            <strong className="text-[#0F1E3D]">Entregue</strong>.
          </div>
          {affiliateLinks.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              Ainda não existem links de afiliado gerados.
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {affiliateLinks.map((link) => (
                <div
                  key={link.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-[#0F1E3D] truncate">
                      {link.productTitle}
                    </div>
                    <div className="text-xs text-[#475569] tabular-nums">
                      Código: <span className="font-mono font-semibold">{link.affiliateCode}</span>{' '}
                      · Comissão: {link.commissionRate}% · {link.clicks} cliques · {link.conversions}{' '}
                      conversões ·{' '}
                      <strong className="text-[#0F1E3D]">{formatAoa(link.earningsAoa)}</strong>{' '}
                      creditados
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDeleteAffiliateLink(link.id)}
                      aria-label="Eliminar link"
                      className="p-2 rounded-lg border border-[#D9E2F3] text-[#64748B] hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Withdrawals Management */}
      {section === 'withdrawals' && (
        <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          {withdrawals.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              Ainda não existem pedidos de saque submetidos.
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {withdrawals.map((w) => (
                <div
                  key={w.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-[#0F1E3D]">
                      {w.userName} ·{' '}
                      <span className="text-[#0B4FD9] tabular-nums">{formatAoa(w.amountAoa)}</span>
                    </div>
                    <div className="text-xs text-[#475569] tabular-nums">
                      Taxa Admin: <strong className="text-[#0B4FD9]">{formatAoa(w.feeAoa ?? WITHDRAWAL_FEE_AOA)}</strong>{' '}
                      · Transferir ao utilizador:{' '}
                      <strong className="text-[#0F1E3D]">
                        {formatAoa(w.netAmountAoa ?? Math.max(0, w.amountAoa - WITHDRAWAL_FEE_AOA))}
                      </strong>
                    </div>
                    <div className="text-xs text-[#475569]">
                      {WITHDRAWAL_METHOD_LABELS[w.method]} ·{' '}
                      <span className="font-mono">{w.destination}</span>
                    </div>
                    {w.note && <div className="text-xs text-[#64748B]">{w.note}</div>}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <select
                      value={w.status}
                      aria-label={`Estado do saque de ${w.userName}`}
                      onChange={(e) =>
                        handleWithdrawalStatusChange(w, e.target.value as WithdrawalStatus)
                      }
                      className="px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold bg-white focus:outline-none focus:border-[#0B4FD9]"
                    >
                      {ALL_WITHDRAWAL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {WITHDRAWAL_STATUS_LABELS[st].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Verifications Management */}
      {section === 'verifications' && (
        <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          {verifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              Ainda não existem pedidos de verificação de conta.
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {verifications.map((v) => (
                <div
                  key={v.uid}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#0F1E3D]">{v.displayName}</span>
                      <span className="text-xs text-[#475569]">
                        ({v.accountType === 'empresa' ? 'Empresa' : 'Particular'})
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          v.status === 'verified'
                            ? 'text-emerald-700'
                            : v.status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-[#0B4FD9]'
                        }`}
                      >
                        ·{' '}
                        {v.status === 'verified'
                          ? 'Verificado'
                          : v.status === 'rejected'
                            ? 'Rejeitado'
                            : 'Em análise'}
                      </span>
                    </div>
                    <div className="text-xs text-[#475569] font-mono">
                      Doc: {v.documentNumber} · {v.phone} · {v.province}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReviewVerification(v, 'verified')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
                    >
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span>Aprovar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewVerification(v, 'rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Rejeitar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Coupons Management */}
      {section === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateCoupon}
            className="lg:col-span-5 bg-white border border-[#D9E2F3] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2 pb-2 border-b border-[#EFF4FF]">
              <TicketPercent className="w-5 h-5 text-[#0B4FD9]" />
              <h2 className="font-display text-base font-bold text-[#0F1E3D]">Criar Novo Cupão</h2>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Código</label>
                <input
                  type="text"
                  required
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                  placeholder="ANGOLA15"
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-mono uppercase focus:outline-none focus:border-[#0B4FD9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Tipo</label>
                <select
                  value={newCouponType}
                  onChange={(e) => setNewCouponType(e.target.value as 'percent' | 'fixed')}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs bg-white focus:outline-none focus:border-[#0B4FD9]"
                >
                  <option value="percent">Percentagem (%)</option>
                  <option value="fixed">Valor Fixo (Kz)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Título</label>
              <input
                type="text"
                required
                value={newCouponTitle}
                onChange={(e) => setNewCouponTitle(e.target.value)}
                placeholder="Ex: 15% em Electrónicos"
                className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Descrição</label>
              <input
                type="text"
                required
                value={newCouponDesc}
                onChange={(e) => setNewCouponDesc(e.target.value)}
                placeholder="Válido em compras selecionadas..."
                className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Desconto ({newCouponType === 'percent' ? '%' : 'Kz'})
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={newCouponValue}
                  onChange={(e) => setNewCouponValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs tabular-nums focus:outline-none focus:border-[#0B4FD9]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Compra Mínima (Kz)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  value={newCouponMinOrder}
                  onChange={(e) => setNewCouponMinOrder(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs tabular-nums focus:outline-none focus:border-[#0B4FD9]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
            >
              Publicar Cupão
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
            {coupons.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#475569]">
                Sem cupões personalizados publicados ainda (os clientes têm acesso aos cupões
                iniciais BEMVINDO10 e LUANDA2500).
              </div>
            ) : (
              <div className="divide-y divide-[#D9E2F3]">
                {coupons.map((c) => (
                  <div
                    key={c.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0B4FD9]">
                          {c.code}
                        </span>
                        <span className="text-sm font-semibold text-[#0F1E3D]">{c.title}</span>
                      </div>
                      <div className="text-xs text-[#475569] mt-0.5 tabular-nums">
                        Desconto:{' '}
                        {c.discountType === 'percent'
                          ? `${c.discountValue}%`
                          : formatAoa(c.discountValue)}{' '}
                        · Mín: {formatAoa(c.minOrderAoa)} · {c.active ? 'Ativo' : 'Inativo'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleCoupon(c)}
                        className="px-3 py-1.5 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                      >
                        {c.active ? 'Desativar' : 'Ativar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCoupon(c.id)}
                        aria-label={`Eliminar cupão ${c.code}`}
                        className="p-2 rounded-lg border border-[#D9E2F3] text-[#64748B] hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Platform Payment Coordinates Configuration */}
      {section === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSavePaymentConfig}
            className="lg:col-span-7 bg-white border border-[#D9E2F3] rounded-xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#EFF4FF]">
              <Landmark className="w-5 h-5 text-[#0B4FD9]" />
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0F1E3D]">
                  Contas de Recebimento da Plataforma
                </h2>
                <p className="text-xs text-[#475569]">
                  Estes dados aparecem automaticamente aos clientes ao escolher Transferência
                  Bancária (IBAN), Multicaixa Express ou Pagamento por Referência no checkout.
                </p>
              </div>
            </div>

            {/* IBAN */}
            <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
                <Landmark className="w-4 h-4" />
                <span>Transferência Bancária (IBAN da Plataforma)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                    IBAN da Plataforma
                  </label>
                  <input
                    type="text"
                    maxLength={45}
                    value={platformIban}
                    onChange={(e) => setPlatformIban(e.target.value.toUpperCase())}
                    placeholder="AO06 0040 0000 1234 5678 9012 3"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-xs font-mono focus:outline-none focus:border-[#0B4FD9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                    Banco / Titular da Conta (opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={platformIbanHolder}
                    onChange={(e) => setPlatformIbanHolder(e.target.value)}
                    placeholder="Ex: BAI · AngolaMarket Comércio Lda"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-xs focus:outline-none focus:border-[#0B4FD9]"
                  />
                </div>
              </div>
            </div>

            {/* Multicaixa Express */}
            <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
                <Smartphone className="w-4 h-4" />
                <span>Multicaixa Express da Plataforma</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Número de Telefone Multicaixa Express
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={platformMcxNumber}
                  onChange={(e) => setPlatformMcxNumber(e.target.value)}
                  placeholder="Ex: +244 923 000 000"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-sm font-mono focus:outline-none focus:border-[#0B4FD9]"
                />
                <p className="text-[11px] text-[#64748B] mt-1">
                  Número associado ao Multicaixa Express onde os clientes efetuam o pagamento.
                </p>
              </div>
            </div>

            {/* Pagamento por Referência */}
            <div className="p-4 rounded-xl bg-[#F5F8FF] border border-[#D9E2F3] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
                <CreditCard className="w-4 h-4" />
                <span>Pagamento por Referência</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                    Entidade
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={platformRefEntity}
                    onChange={(e) => setPlatformRefEntity(e.target.value)}
                    placeholder="Ex: 00412"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-sm font-mono focus:outline-none focus:border-[#0B4FD9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                    Referência / Código Base
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={platformRefCode}
                    onChange={(e) => setPlatformRefCode(e.target.value)}
                    placeholder="Ex: 901 234 567"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-sm font-mono focus:outline-none focus:border-[#0B4FD9]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPayments}
              className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#0B4FD9] text-white text-xs sm:text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {savingPayments ? 'A guardar dados...' : 'Guardar Dados de Pagamento'}
            </button>
          </form>

          {/* Live Preview of What Customers See */}
          <div className="lg:col-span-5 bg-white border border-[#D9E2F3] rounded-xl p-5 sm:p-6 space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
              Pré-visualização para o Cliente
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              Assim que guardares, estes dados ficam visíveis imediatamente no carrinho e na
              confirmação da encomenda:
            </p>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-lg border border-[#D9E2F3] bg-[#F5F8FF] space-y-1">
                <div className="font-semibold text-[#0F1E3D]">Transferência Bancária (IBAN)</div>
                <div className="font-mono text-[#0B4FD9] break-all">
                  {platformIban || 'Ainda não definido'}
                </div>
                {platformIbanHolder && (
                  <div className="text-[#475569]">Titular/Banco: {platformIbanHolder}</div>
                )}
              </div>

              <div className="p-3.5 rounded-lg border border-[#D9E2F3] bg-[#F5F8FF] space-y-1">
                <div className="font-semibold text-[#0F1E3D]">Multicaixa Express</div>
                <div className="font-mono text-[#0B4FD9]">
                  {platformMcxNumber || 'Ainda não definido'}
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-[#D9E2F3] bg-[#F5F8FF] space-y-1">
                <div className="font-semibold text-[#0F1E3D]">Pagamento por Referência</div>
                <div className="font-mono text-[#0B4FD9]">
                  Entidade: {platformRefEntity || '—'} · Referência: {platformRefCode || '—'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
