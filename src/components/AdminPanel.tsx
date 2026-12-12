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
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Award,
  BadgeCheck,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Star,
  TicketPercent,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ADMIN_EMAIL, db, handleFirestoreError, isAdminUser, OperationType } from '../firebase';
import type {
  AccountVerificationRecord,
  AffiliateLinkRecord,
  CouponRecord,
  OrderRecord,
  OrderStatus,
  Product,
  UserProfile,
  UserRole,
  WalletRecord,
  WithdrawalRecord,
  WithdrawalStatus,
} from '../types';
import {
  CATEGORY_LABELS,
  formatAoa,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  sanitizeId,
  WITHDRAWAL_METHOD_LABELS,
  WITHDRAWAL_STATUS_LABELS,
} from '../utils/format';

interface AdminPanelProps {
  user: User | null;
  onRequireAuth: () => Promise<void>;
  onCatalogMutated: () => Promise<void>;
}

type AdminSection =
  | 'orders'
  | 'products'
  | 'users'
  | 'affiliates'
  | 'withdrawals'
  | 'verifications'
  | 'coupons';

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'paid',
  'preparing',
  'shipped',
  'delivered',
  'cancelled',
];

const ALL_WITHDRAWAL_STATUSES: WithdrawalStatus[] = ['pending', 'approved', 'paid', 'cancelled'];

export function AdminPanel({ user, onRequireAuth, onCatalogMutated }: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('orders');
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [affiliateLinks, setAffiliateLinks] = useState<AffiliateLinkRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [verifications, setVerifications] = useState<AccountVerificationRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [creditAmounts, setCreditAmounts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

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
    if (!authorized) return;
    setLoading(true);
    try {
      const [
        ordersSnap,
        productsSnap,
        usersSnap,
        linksSnap,
        withdrawalsSnap,
        verificationsSnap,
        couponsSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'orders'), limit(50))),
        getDocs(query(collection(db, 'products'), limit(50))),
        getDocs(query(collection(db, 'users'), limit(50))),
        getDocs(query(collection(db, 'affiliateLinks'), limit(50))),
        getDocs(query(collection(db, 'withdrawals'), limit(50))),
        getDocs(query(collection(db, 'verifications'), limit(50))),
        getDocs(query(collection(db, 'coupons'), limit(50))),
      ]);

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
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin_dashboard');
    } finally {
      setLoading(false);
    }
  }, [authorized]);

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

  const handleOrderStatusChange = async (order: OrderRecord, nextStatus: OrderStatus) => {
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

  const handleCreditSellerWallet = async (targetUser: UserProfile) => {
    const raw = Number(creditAmounts[targetUser.uid] || 0);
    if (!Number.isFinite(raw) || raw <= 0) {
      notify('Indica um valor positivo em Kwanzas para creditar.');
      return;
    }
    const amount = Math.round(raw);
    try {
      const walletRef = doc(db, 'wallets', targetUser.uid);
      const snap = await getDoc(walletRef);
      if (snap.exists()) {
        const current = snap.data() as WalletRecord;
        await updateDoc(walletRef, {
          sellerBalanceAoa: current.sellerBalanceAoa + amount,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(walletRef, {
          uid: targetUser.uid,
          sellerBalanceAoa: amount,
          affiliateBalanceAoa: 0,
          totalWithdrawnAoa: 0,
          updatedAt: serverTimestamp(),
        });
      }
      setCreditAmounts((prev) => ({ ...prev, [targetUser.uid]: '' }));
      notify(`Creditado ${formatAoa(amount)} na carteira de ${targetUser.displayName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `wallets/${targetUser.uid}`);
    }
  };

  const handleCreditAffiliateConversion = async (link: AffiliateLinkRecord) => {
    const commissionAoa = Math.round((link.priceAoa * link.commissionRate) / 100);
    const nextConversions = link.conversions + 1;
    const nextEarnings = link.earningsAoa + commissionAoa;
    try {
      await updateDoc(doc(db, 'affiliateLinks', link.id), {
        conversions: nextConversions,
        earningsAoa: nextEarnings,
        updatedAt: serverTimestamp(),
      });
      setAffiliateLinks((prev) =>
        prev.map((l) =>
          l.id === link.id
            ? { ...l, conversions: nextConversions, earningsAoa: nextEarnings }
            : l
        )
      );
      notify(`Comissão de ${formatAoa(commissionAoa)} creditada para ${link.affiliateCode}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `affiliateLinks/${link.id}`);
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
      await updateDoc(doc(db, 'withdrawals', w.id), {
        status: nextStatus,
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
      }

      setWithdrawals((prev) =>
        prev.map((item) => (item.id === w.id ? { ...item, status: nextStatus } : item))
      );
      notify(
        `Saque de ${w.userName} atualizado para "${WITHDRAWAL_STATUS_LABELS[nextStatus].label}".`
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

  const grossRevenue = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalAoa, 0);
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
            Gere encomendas, modera anúncios, verifica contas, publica cupões e aprova saques.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAdminData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'A atualizar...' : 'Atualizar Dados'}</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* 4-column Admin KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#475569]">Volume de Vendas</div>
          <div className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {formatAoa(grossRevenue)}
          </div>
          <div className="text-xs text-[#64748B] mt-1 tabular-nums">{orders.length} pedidos</div>
        </div>
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#475569]">Produtos no Catálogo</div>
          <div className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {activeProductsCount} / {products.length}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Ativos / Total</div>
        </div>
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#475569]">Utilizadores Registados</div>
          <div className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
            {users.length}
          </div>
          <div className="text-xs text-[#64748B] mt-1">Compradores e lojas</div>
        </div>
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-[#475569]">Saques Pendentes</div>
          <div className="font-display text-xl sm:text-2xl font-bold text-[#0B4FD9] mt-1 tabular-nums">
            {pendingWithdrawalsCount}
          </div>
          <div className="text-xs text-[#64748B] mt-1 tabular-nums">
            {withdrawals.length} solicitações no total
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#EBF1FC] border border-[#D9E2F3] rounded-lg overflow-x-auto max-w-full">
        {(
          [
            ['orders', `Pedidos (${orders.length})`],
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
                      {order.province} — {order.deliveryAddress}
                    </div>
                    <div className="text-xs text-[#475569] tabular-nums">
                      {PAYMENT_METHOD_LABELS[order.paymentMethod].name} · Ref:{' '}
                      <span className="font-mono">{order.paymentReference || '—'}</span>
                      {order.affiliateCode ? ` · Afiliado: ${order.affiliateCode}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <span className="font-bold text-sm text-[#0F1E3D] tabular-nums">
                      {formatAoa(order.totalAoa)}
                    </span>

                    <select
                      value={order.status}
                      aria-label={`Estado do pedido ${order.orderCode}`}
                      onChange={(e) =>
                        handleOrderStatusChange(order, e.target.value as OrderStatus)
                      }
                      className="px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold bg-white focus:outline-none focus:border-[#0B4FD9]"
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

      {/* Products Moderation */}
      {section === 'products' && (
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
                    <div className="flex items-center gap-2 text-xs text-[#475569]">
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
                    </div>
                    <div className="text-sm font-semibold text-[#0F1E3D] truncate">
                      {product.title}
                    </div>
                    <div className="text-xs text-[#475569] tabular-nums">
                      {formatAoa(product.priceAoa)} · Stock: {product.stock} · Comissão:{' '}
                      {product.commissionRate}%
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
      )}

      {/* Users Management + Wallet Credit */}
      {section === 'users' && (
        <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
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
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={500}
                        placeholder="Valor Kz"
                        value={creditAmounts[u.uid] || ''}
                        onChange={(e) =>
                          setCreditAmounts((prev) => ({ ...prev, [u.uid]: e.target.value }))
                        }
                        className="w-28 px-2.5 py-2 rounded-lg border border-[#D9E2F3] text-xs tabular-nums focus:outline-none focus:border-[#0B4FD9]"
                      />
                      <button
                        type="button"
                        onClick={() => handleCreditSellerWallet(u)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Creditar Carteira</span>
                      </button>
                    </div>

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

      {/* Affiliate Links & Payout Crediting */}
      {section === 'affiliates' && (
        <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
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
                      · {link.clicks} cliques · {link.conversions} conversões ·{' '}
                      <strong className="text-[#0F1E3D]">{formatAoa(link.earningsAoa)}</strong>{' '}
                      creditados
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCreditAffiliateConversion(link)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Creditar Venda (+{link.commissionRate}%)</span>
                    </button>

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
    </section>
  );
}
