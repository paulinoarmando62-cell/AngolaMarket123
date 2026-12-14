import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LayoutDashboard,
  Lock,
  MapPin,
  MousePointerClick,
  PackagePlus,
  Pencil,
  Plus,
  Receipt,
  Star,
  Store,
  Trash2,
  Wallet,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AbandonedCheckoutRecord,
  AffiliateLinkRecord,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  Product,
  UserAddress,
  WalletRecord,
  WithdrawalRecord,
} from '../types';
import {
  ANGOLA_PROVINCES,
  CATEGORY_LABELS,
  DELIVERY_TIER_LABELS,
  formatAoa,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PLATFORM_SALE_FEE_RATE,
  sanitizeId,
} from '../utils/format';
import type { AppRoute } from './NavigationDrawer';
import { ProductMedia } from './ProductMedia';

interface SalesWorkspaceProps {
  mode: 'dashboard' | 'sales' | 'addresses';
  user: User | null;
  canSell?: boolean;
  sellerProducts: Product[];
  sellerOrders: OrderRecord[];
  abandonedCheckouts?: AbandonedCheckoutRecord[];
  affiliateLinks?: AffiliateLinkRecord[];
  wallet: WalletRecord | null;
  withdrawals: WithdrawalRecord[];
  addresses: UserAddress[];
  onRequireAuth: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onRefreshSales: () => Promise<void>;
  onRefreshAddresses: () => Promise<void>;
}

const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_LABELS_PT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function toDateObj(ts?: Timestamp): Date | null {
  if (!ts || typeof ts.toDate !== 'function') return null;
  try {
    return ts.toDate();
  } catch {
    return null;
  }
}

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toMonthKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const SELLER_FULFILLMENT_STATUSES: OrderStatus[] = ['preparing', 'shipped', 'delivered'];

export function SalesWorkspace({
  mode,
  user,
  canSell = true,
  sellerProducts,
  sellerOrders,
  abandonedCheckouts = [],
  affiliateLinks = [],
  wallet,
  withdrawals,
  addresses,
  onRequireAuth,
  onNavigate,
  onRefreshSales,
  onRefreshAddresses,
}: SalesWorkspaceProps) {
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItemRecord[]>>({});
  const [loadingItemsId, setLoadingItemsId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Calendar & Sales Analytics Filter State (supports multi-day selection)
  const todayRef = useMemo(() => new Date(), []);
  const [calendarYear, setCalendarYear] = useState<number>(() => new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState<number>(() => new Date().getMonth());
  const [filterScope, setFilterScope] = useState<'all' | 'month' | 'days'>('month');
  const [selectedDayKeys, setSelectedDayKeys] = useState<string[]>(() => [toDateKey(new Date())]);

  // Address Form State
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [recipientName, setRecipientName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('Luanda');
  const [addressLine, setAddressLine] = useState('');
  const [isDefault, setIsDefault] = useState(addresses.length === 0);
  const [savingAddr, setSavingAddr] = useState(false);
  const [addrNotice, setAddrNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!canSell && mode !== 'addresses') {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-xl mx-auto bg-white border border-[#D9E2F3] rounded-2xl p-8 text-center space-y-4">
          <Lock className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          <h1 className="font-display text-2xl font-bold text-[#0F1E3D]">
            Vendas abertas apenas ao Administrador
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Nesta fase inicial apenas a administração do AngolaMarket publica produtos e gere
            entregas. Em breve esta funcionalidade estará disponível para todos os vendedores.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
            >
              Ver Catálogo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('affiliates')}
              className="px-5 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-[#0F1E3D] text-sm font-semibold hover:bg-[#EFF4FF] transition-colors cursor-pointer"
            >
              Promover como Afiliado
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!user) {
    const titleMap = {
      dashboard: 'Painel do Vendedor',
      sales: 'Minhas Vendas',
      addresses: 'Meus Endereços',
    };
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-md mx-auto bg-white border border-[#D9E2F3] rounded-2xl p-8 text-center space-y-4">
          <Store className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          <h1 className="font-display text-2xl font-bold text-[#0F1E3D]">{titleMap[mode]}</h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Inicia sessão com a tua conta Google para acederes à tua área de vendas, acompanhar
            encomendas e gerir os teus endereços em Angola.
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

  const activeProductsCount = sellerProducts.filter((p) => p.status === 'active').length;
  const reservedOrPaidAoa = withdrawals
    .filter((w) => w.status !== 'cancelled')
    .reduce((sum, w) => sum + w.amountAoa, 0);
  const grossEarnings = (wallet?.sellerBalanceAoa || 0) + (wallet?.affiliateBalanceAoa || 0);
  const availableBalanceAoa = Math.max(0, grossEarnings - reservedOrPaidAoa);
  const totalSalesVolumeAoa = sellerOrders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalAoa, 0);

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

  const handleSellerStatusChange = async (order: OrderRecord, nextStatus: OrderStatus) => {
    setUpdatingOrderId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await onRefreshSales();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const resetAddressForm = () => {
    setEditingAddressId(null);
    setLabel('');
    setRecipientName(user.displayName || '');
    setPhone('');
    setProvince('Luanda');
    setAddressLine('');
    setIsDefault(addresses.length === 0);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrNotice(null);

    const cleanLabel = label.trim().slice(0, 40);
    const cleanRecipient = recipientName.trim().slice(0, 80);
    const cleanPhone = phone.trim().slice(0, 30);
    const cleanAddr = addressLine.trim().slice(0, 240);

    if (cleanLabel.length < 2) {
      setAddrNotice({ type: 'err', text: 'Indica uma etiqueta (ex: Casa, Loja ou Armazém).' });
      return;
    }
    if (cleanRecipient.length < 2) {
      setAddrNotice({ type: 'err', text: 'Indica o nome do destinatário.' });
      return;
    }
    if (cleanPhone.length < 6) {
      setAddrNotice({ type: 'err', text: 'Indica um telefone válido (+244).' });
      return;
    }
    if (cleanAddr.length < 4) {
      setAddrNotice({ type: 'err', text: 'Indica o endereço completo.' });
      return;
    }

    setSavingAddr(true);
    try {
      const targetId = editingAddressId
        ? editingAddressId
        : sanitizeId(doc(collection(db, 'users', user.uid, 'addresses')).id);

      const batch = writeBatch(db);
      if (isDefault) {
        addresses.forEach((existing) => {
          if (existing.id !== targetId && existing.isDefault) {
            batch.update(doc(db, 'users', user.uid, 'addresses', existing.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            });
          }
        });
        batch.set(
          doc(db, 'users', user.uid, 'private', 'info'),
          {
            uid: user.uid,
            email: user.email || '',
            phone: cleanPhone,
            province,
            address: cleanAddr,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      if (editingAddressId) {
        batch.update(doc(db, 'users', user.uid, 'addresses', targetId), {
          label: cleanLabel,
          recipientName: cleanRecipient,
          phone: cleanPhone,
          province,
          address: cleanAddr,
          isDefault,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(doc(db, 'users', user.uid, 'addresses', targetId), {
          uid: user.uid,
          label: cleanLabel,
          recipientName: cleanRecipient,
          phone: cleanPhone,
          province,
          address: cleanAddr,
          isDefault,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      resetAddressForm();
      setAddrNotice({ type: 'ok', text: 'Endereço guardado com sucesso.' });
      await onRefreshAddresses();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/addresses`);
    } finally {
      setSavingAddr(false);
    }
  };

  const handleSetDefaultAddress = async (addr: UserAddress) => {
    try {
      const batch = writeBatch(db);
      addresses.forEach((existing) => {
        if (existing.id === addr.id || existing.isDefault) {
          batch.update(doc(db, 'users', user.uid, 'addresses', existing.id), {
            isDefault: existing.id === addr.id,
            updatedAt: serverTimestamp(),
          });
        }
      });
      batch.set(
        doc(db, 'users', user.uid, 'private', 'info'),
        {
          uid: user.uid,
          email: user.email || '',
          phone: addr.phone,
          province: addr.province,
          address: addr.address,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await batch.commit();
      setAddrNotice({ type: 'ok', text: `"${addr.label}" definido como endereço principal.` });
      await onRefreshAddresses();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/addresses/${addr.id}`);
    }
  };

  const handleDeleteAddress = async (addrId: string) => {
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'addresses', addrId));
      if (editingAddressId === addrId) resetAddressForm();
      await onRefreshAddresses();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/addresses/${addrId}`);
    }
  };

  const activeMonthKey = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}`;
  const todayKey = toDateKey(todayRef);
  const selectedDaySet = useMemo(() => new Set(selectedDayKeys), [selectedDayKeys]);

  const toggleSelectedDay = (dateKey: string) => {
    if (filterScope !== 'days') {
      setSelectedDayKeys([dateKey]);
      setFilterScope('days');
      return;
    }
    setSelectedDayKeys((prev) => {
      if (prev.includes(dateKey)) {
        const next = prev.filter((k) => k !== dateKey);
        if (next.length === 0) {
          setFilterScope('month');
        }
        return next;
      }
      return [...prev, dateKey].sort();
    });
  };

  const matchesSelectedPeriod = (ts?: Timestamp) => {
    if (filterScope === 'all') return true;
    const d = toDateObj(ts) || todayRef;
    if (filterScope === 'month') return toMonthKey(d) === activeMonthKey;
    return selectedDaySet.has(toDateKey(d));
  };

  // Monthly calendar cells & daily sales map
  const daysInActiveMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const firstWeekdayOffset = (new Date(calendarYear, calendarMonth, 1).getDay() + 6) % 7;

  const dailyStatsByDate = useMemo(() => {
    const map: Record<string, { totalOrders: number; validCount: number; revenueAoa: number }> = {};
    sellerOrders.forEach((order) => {
      const d = toDateObj(order.createdAt) || todayRef;
      const key = toDateKey(d);
      if (!map[key]) {
        map[key] = { totalOrders: 0, validCount: 0, revenueAoa: 0 };
      }
      map[key].totalOrders += 1;
      if (order.status !== 'cancelled') {
        map[key].validCount += 1;
        map[key].revenueAoa += order.totalAoa;
      }
    });
    return map;
  }, [sellerOrders, todayRef]);

  const periodOrders = sellerOrders.filter((o) => matchesSelectedPeriod(o.createdAt));
  const periodAbandonedCheckouts = abandonedCheckouts.filter(
    (a) => a.status === 'abandoned' && matchesSelectedPeriod(a.createdAt)
  );

  // Vendas Completas = pedidos pagos / em preparação / enviados / entregues
  const completeSalesOrders = periodOrders.filter(
    (o) =>
      o.status === 'paid' ||
      o.status === 'preparing' ||
      o.status === 'shipped' ||
      o.status === 'delivered'
  );
  const completeSalesAoa = completeSalesOrders.reduce((s, o) => s + o.totalAoa, 0);

  // Vendas Concluídas = pedidos entregues / finalizados
  const concludedSalesOrders = periodOrders.filter((o) => o.status === 'delivered');
  const concludedSalesAoa = concludedSalesOrders.reduce((s, o) => s + o.totalAoa, 0);

  // Vendas Pendentes (aguardando pagamento/confirmação)
  const pendingSalesOrders = periodOrders.filter((o) => o.status === 'pending');

  // Vendas Abandonadas = pedidos cancelados + carrinhos abandonados no checkout
  const cancelledOrders = periodOrders.filter((o) => o.status === 'cancelled');
  const abandonedCount = cancelledOrders.length + periodAbandonedCheckouts.length;
  const abandonedValueAoa =
    cancelledOrders.reduce((s, o) => s + o.totalAoa, 0) +
    periodAbandonedCheckouts.reduce((s, a) => s + a.subtotalAoa, 0);

  // Total de dinheiro que o proprietário já retirou
  const paidWithdrawalsTotal = withdrawals
    .filter((w) => w.status === 'paid')
    .reduce((s, w) => s + w.amountAoa, 0);
  const totalWithdrawnAoa = Math.max(wallet?.totalWithdrawnAoa || 0, paidWithdrawalsTotal);
  const pendingWithdrawalsAoa = withdrawals
    .filter((w) => w.status === 'pending' || w.status === 'approved')
    .reduce((s, w) => s + w.amountAoa, 0);

  // Performance metrics (including 10% platform commission sent to admin account)
  const validOrders = periodOrders.filter((o) => o.status !== 'cancelled');
  const validRevenueAoa = validOrders.reduce((s, o) => s + o.totalAoa, 0);
  const periodPlatformFeeAoa = validOrders.reduce(
    (s, o) => s + (o.platformFeeAoa ?? Math.round(o.subtotalAoa * PLATFORM_SALE_FEE_RATE)),
    0
  );
  const periodSellerNetAoa = Math.max(0, validRevenueAoa - periodPlatformFeeAoa);
  const averageTicketAoa =
    validOrders.length > 0 ? Math.round(validRevenueAoa / validOrders.length) : 0;
  const completionRate =
    periodOrders.length > 0
      ? Math.round((concludedSalesOrders.length / periodOrders.length) * 100)
      : 0;

  // Daily chart bars for the active calendar month
  const monthDailyBars = Array.from({ length: daysInActiveMonth }, (_, i) => {
    const dayNum = i + 1;
    const key = `${activeMonthKey}-${String(dayNum).padStart(2, '0')}`;
    const stat = dailyStatsByDate[key] || { totalOrders: 0, validCount: 0, revenueAoa: 0 };
    return {
      dayNum,
      key,
      ...stat,
    };
  });
  const maxMonthDayRevenue = Math.max(1, ...monthDailyBars.map((b) => b.revenueAoa));

  // Products ranked by total clicks (direct product clicks + affiliate link clicks)
  const affiliateClicksByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    affiliateLinks.forEach((link) => {
      map[link.productId] = (map[link.productId] || 0) + (link.clicks || 0);
    });
    return map;
  }, [affiliateLinks]);

  const topClickedProducts = useMemo(() => {
    return [...sellerProducts]
      .map((prod) => {
        const directClicks = prod.clicks || 0;
        const affClicks = affiliateClicksByProduct[prod.id] || 0;
        return {
          product: prod,
          directClicks,
          affClicks,
          totalClicks: directClicks + affClicks,
        };
      })
      .sort((a, b) => b.totalClicks - a.totalClicks);
  }, [sellerProducts, affiliateClicksByProduct]);

  const maxProductClicks = Math.max(1, topClickedProducts[0]?.totalClicks || 0);

  const handleShiftMonth = (delta: number) => {
    const next = new Date(calendarYear, calendarMonth + delta, 1);
    setCalendarYear(next.getFullYear());
    setCalendarMonth(next.getMonth());
    setFilterScope('month');
  };

  const activePeriodLabel =
    filterScope === 'all'
      ? 'Todo o histórico'
      : filterScope === 'month'
        ? `${MONTH_NAMES_PT[calendarMonth]} ${calendarYear}`
        : selectedDayKeys.length === 1
          ? selectedDayKeys[0].split('-').reverse().join('/')
          : selectedDayKeys.length <= 3
            ? selectedDayKeys.map((k) => k.split('-').reverse().slice(0, 2).join('/')).join(', ')
            : `${selectedDayKeys.length} dias selecionados`;

  if (mode === 'dashboard') {
    return (
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8">
        {/* Top Breadcrumb & Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D9E2F3] pb-5">
          <div>
            <div className="text-xs font-semibold text-[#0B4FD9]">
              Vendas · Painel Analítico do Vendedor
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
              Painel do Vendedor
            </h1>
            <p className="text-sm text-[#475569] mt-1 max-w-2xl">
              Filtra as vendas por dia ou mês no calendário, acompanha o desempenho, os saques já
              retirados e os produtos com mais cliques.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('wallet')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-[#0F1E3D] text-xs font-semibold hover:bg-[#EFF4FF] transition-colors cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              <Wallet className="w-4 h-4 text-[#0B4FD9]" aria-hidden="true" />
              <span>Sacar Saldo</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('add-product')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              <PackagePlus className="w-4 h-4" aria-hidden="true" />
              <span>Cadastrar Produto</span>
            </button>
          </div>
        </div>

        {/* Core Financial & Sales KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          <div className="bg-[#0B4FD9] text-white rounded-xl p-4 sm:p-5">
            <div className="text-xs text-white/85">Total Já Retirado</div>
            <div className="font-display text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">
              {formatAoa(totalWithdrawnAoa)}
            </div>
            <div className="text-[11px] text-[#BFDBFE] mt-1 tabular-nums">
              Disponível: {formatAoa(availableBalanceAoa)}
            </div>
          </div>

          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
            <div className="text-xs text-[#475569]">Número de Vendas</div>
            <div className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
              {periodOrders.length}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1 tabular-nums">
              {activePeriodLabel}
            </div>
          </div>

          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
            <div className="text-xs text-[#475569]">Vendas Completas</div>
            <div className="font-display text-lg sm:text-xl font-bold text-[#0B4FD9] mt-1 tabular-nums">
              {completeSalesOrders.length}
            </div>
            <div className="text-[11px] text-[#475569] mt-1 tabular-nums">
              {formatAoa(completeSalesAoa)}
            </div>
          </div>

          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
            <div className="text-xs text-[#475569]">Vendas Concluídas</div>
            <div className="font-display text-lg sm:text-xl font-bold text-emerald-700 mt-1 tabular-nums">
              {concludedSalesOrders.length}
            </div>
            <div className="text-[11px] text-[#475569] mt-1 tabular-nums">
              {formatAoa(concludedSalesAoa)}
            </div>
          </div>

          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
            <div className="text-xs text-[#475569]">Vendas Abandonadas</div>
            <div className="font-display text-lg sm:text-xl font-bold text-rose-700 mt-1 tabular-nums">
              {abandonedCount}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1 tabular-nums">
              {formatAoa(abandonedValueAoa)} perdidos
            </div>
          </div>

          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
            <div className="text-xs text-[#475569]">Saldo Disponível</div>
            <div className="font-display text-lg sm:text-xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
              {formatAoa(availableBalanceAoa)}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1 tabular-nums">
              {pendingWithdrawalsAoa > 0
                ? `${formatAoa(pendingWithdrawalsAoa)} em saque`
                : `${activeProductsCount} produtos ativos`}
            </div>
          </div>
        </div>

        {/* Calendar Filter + Sales Performance Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
          {/* Interactive Day & Month Sales Calendar */}
          <div className="lg:col-span-5 bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-[#0B4FD9]" aria-hidden="true" />
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0F1E3D]">
                    Calendário de Vendas
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  {filterScope === 'days' && selectedDayKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDayKeys([]);
                        setFilterScope('month');
                      }}
                      className="px-2.5 py-1.5 rounded-md border border-[#D9E2F3] text-xs font-semibold text-[#475569] hover:text-[#0F1E3D] hover:bg-[#F5F8FF] cursor-pointer whitespace-nowrap"
                    >
                      Limpar ({selectedDayKeys.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarYear(todayRef.getFullYear());
                      setCalendarMonth(todayRef.getMonth());
                      setSelectedDayKeys((prev) =>
                        prev.includes(todayKey) && filterScope === 'days'
                          ? prev
                          : filterScope === 'days'
                            ? [...prev, todayKey].sort()
                            : [todayKey]
                      );
                      setFilterScope('days');
                    }}
                    className="px-2.5 py-1.5 rounded-md border border-[#D9E2F3] text-xs font-semibold text-[#0B4FD9] hover:bg-[#EFF4FF] cursor-pointer whitespace-nowrap"
                  >
                    Hoje
                  </button>
                </div>
              </div>

              {/* Filter Mode Tabs */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFF4FF] border border-[#D9E2F3]">
                {(
                  [
                    ['month', 'Mês inteiro'],
                    [
                      'days',
                      selectedDayKeys.length > 0 && filterScope === 'days'
                        ? `Vários dias (${selectedDayKeys.length})`
                        : 'Selecionar dias',
                    ],
                    ['all', 'Todo histórico'],
                  ] as const
                ).map(([scope, lbl]) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => {
                      if (scope === 'days' && selectedDayKeys.length === 0) {
                        setSelectedDayKeys([todayKey]);
                      }
                      setFilterScope(scope);
                    }}
                    className={`flex-1 px-2 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      filterScope === scope
                        ? 'bg-white text-[#0B4FD9] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F1E3D]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {/* Month Navigation */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => handleShiftMonth(-1)}
                  aria-label="Mês anterior"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#D9E2F3] text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="font-display text-sm sm:text-base font-bold text-[#0F1E3D]">
                  {MONTH_NAMES_PT[calendarMonth]} {calendarYear}
                </div>
                <button
                  type="button"
                  onClick={() => handleShiftMonth(1)}
                  aria-label="Próximo mês"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#D9E2F3] text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[#64748B] pt-1">
                {WEEKDAY_LABELS_PT.map((wd) => (
                  <div key={wd} className="py-1">
                    {wd}
                  </div>
                ))}
              </div>

              {/* Calendar Days Grid */}
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstWeekdayOffset }).map((_, idx) => (
                  <div key={`empty-${idx}`} className="h-11 sm:h-12" />
                ))}
                {Array.from({ length: daysInActiveMonth }, (_, idx) => {
                  const dayNum = idx + 1;
                  const dateKey = `${activeMonthKey}-${String(dayNum).padStart(2, '0')}`;
                  const dayStat = dailyStatsByDate[dateKey];
                  const isSelected = filterScope === 'days' && selectedDaySet.has(dateKey);
                  const isToday = dateKey === todayKey;
                  const hasSales = Boolean(dayStat && dayStat.totalOrders > 0);

                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => toggleSelectedDay(dateKey)}
                      title={
                        dayStat
                          ? `${dayNum} ${MONTH_NAMES_PT[calendarMonth]}: ${dayStat.totalOrders} venda(s) · ${formatAoa(dayStat.revenueAoa)} (clica para adicionar/remover dia)`
                          : `${dayNum} ${MONTH_NAMES_PT[calendarMonth]}: sem vendas (clica para selecionar/desmarcar)`
                      }
                      className={`h-11 sm:h-12 rounded-lg border flex flex-col items-center justify-center transition-colors cursor-pointer tabular-nums ${
                        isSelected
                          ? 'bg-[#0B4FD9] border-[#0B4FD9] text-white font-bold'
                          : hasSales
                            ? 'bg-[#EFF4FF] border-[#BFDBFE] text-[#0F1E3D] hover:border-[#0B4FD9] font-semibold'
                            : isToday
                              ? 'bg-white border-[#0B4FD9]/50 text-[#0B4FD9] font-semibold'
                              : 'bg-white border-transparent text-[#334155] hover:bg-[#F5F8FF]'
                      }`}
                    >
                      <span className="text-xs leading-none">{dayNum}</span>
                      {hasSales && (
                        <span
                          className={`text-[10px] leading-none mt-1 ${
                            isSelected ? 'text-[#BFDBFE]' : 'text-[#0B4FD9]'
                          }`}
                        >
                          {dayStat.totalOrders}v
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-[#EFF4FF] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
              <span>Clica em 1 ou vários dias para selecionar/desmarcar juntos</span>
              <span className="font-semibold text-[#0B4FD9] tabular-nums">
                Filtro: {activePeriodLabel}
              </span>
            </div>
          </div>

          {/* Sales Performance Panel */}
          <div className="lg:col-span-7 bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EFF4FF] pb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#0B4FD9]" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0F1E3D]">
                    Desempenho de Venda
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Evolução diária de faturação em {MONTH_NAMES_PT[calendarMonth]} {calendarYear}{' '}
                    e resumo de {activePeriodLabel}
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-[#0B4FD9] tabular-nums">
                {formatAoa(validRevenueAoa)}
              </span>
            </div>

            {/* Performance Metrics Row (including 10% platform commission) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-[#EFF4FF] pb-4">
              <div>
                <div className="text-[11px] text-[#64748B]">Receita Bruta</div>
                <div className="font-display text-base sm:text-lg font-bold text-[#0F1E3D] tabular-nums mt-0.5">
                  {formatAoa(validRevenueAoa)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Taxa Plataforma (10%)</div>
                <div className="font-display text-base sm:text-lg font-bold text-rose-700 tabular-nums mt-0.5">
                  -{formatAoa(periodPlatformFeeAoa)}
                </div>
                <div className="text-[10px] text-[#64748B] tabular-nums">
                  Líquido: {formatAoa(periodSellerNetAoa)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Ticket Médio</div>
                <div className="font-display text-base sm:text-lg font-bold text-[#0F1E3D] tabular-nums mt-0.5">
                  {formatAoa(averageTicketAoa)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B]">Taxa de Conclusão</div>
                <div className="font-display text-base sm:text-lg font-bold text-[#0B4FD9] tabular-nums mt-0.5">
                  {completionRate}%
                </div>
              </div>
            </div>

            {/* Interactive Daily Revenue Bar Chart for Active Month */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span>Faturação por dia do mês (clica nas barras para selecionar dias)</span>
                <span className="tabular-nums">Pico: {formatAoa(maxMonthDayRevenue)}</span>
              </div>
              <div className="h-36 sm:h-40 flex items-end gap-1 pt-4 border-b border-[#D9E2F3]">
                {monthDailyBars.map((bar) => {
                  const pct =
                    bar.revenueAoa > 0
                      ? Math.max(10, Math.round((bar.revenueAoa / maxMonthDayRevenue) * 100))
                      : 4;
                  const isBarSelected = filterScope === 'days' && selectedDaySet.has(bar.key);
                  return (
                    <button
                      key={bar.key}
                      type="button"
                      onClick={() => toggleSelectedDay(bar.key)}
                      title={`Dia ${bar.dayNum}: ${bar.validCount} venda(s) · ${formatAoa(bar.revenueAoa)}`}
                      className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer"
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t-sm transition-colors ${
                          isBarSelected
                            ? 'bg-[#0B2252]'
                            : bar.revenueAoa > 0
                              ? 'bg-[#0B4FD9] group-hover:bg-[#083BA8]'
                              : 'bg-[#E2E8F0] group-hover:bg-[#CBD5E1]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] font-mono text-[#64748B] tabular-nums">
                <span>Dia 1</span>
                <span>Dia {Math.ceil(daysInActiveMonth / 2)}</span>
                <span>Dia {daysInActiveMonth}</span>
              </div>
            </div>

            {/* Status Breakdown Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
              <div className="py-2 border-t border-[#EFF4FF]">
                <div className="text-[#64748B]">Concluídas</div>
                <div className="font-bold text-emerald-700 tabular-nums mt-0.5">
                  {concludedSalesOrders.length} pedido(s)
                </div>
              </div>
              <div className="py-2 border-t border-[#EFF4FF]">
                <div className="text-[#64748B]">Completas (Pagas+)</div>
                <div className="font-bold text-[#0B4FD9] tabular-nums mt-0.5">
                  {completeSalesOrders.length} pedido(s)
                </div>
              </div>
              <div className="py-2 border-t border-[#EFF4FF]">
                <div className="text-[#64748B]">Aguardando Pag.</div>
                <div className="font-bold text-amber-700 tabular-nums mt-0.5">
                  {pendingSalesOrders.length} pedido(s)
                </div>
              </div>
              <div className="py-2 border-t border-[#EFF4FF]">
                <div className="text-[#64748B]">Abandonadas</div>
                <div className="font-bold text-rose-700 tabular-nums mt-0.5">
                  {cancelledOrders.length} canc. · {periodAbandonedCheckouts.length} carr.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Top Clicked Products + Filtered Period Orders */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Produtos com Mais Cliques */}
          <div className="lg:col-span-7 bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#D9E2F3] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MousePointerClick className="w-5 h-5 text-[#0B4FD9]" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#0F1E3D]">
                    Produtos com Mais Cliques
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Ranking dos teus artigos mais visualizados na loja e por afiliados
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('my-products')}
                className="text-xs font-semibold text-[#0B4FD9] hover:underline cursor-pointer whitespace-nowrap"
              >
                Ver Todos →
              </button>
            </div>

            {topClickedProducts.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-[#475569]">
                  Ainda não tens produtos publicados para medir cliques.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('add-product')}
                  className="px-4 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
                >
                  Cadastrar Primeiro Produto
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#EFF4FF]">
                {topClickedProducts.slice(0, 8).map((entry, idx) => {
                  const barPct =
                    entry.totalClicks > 0
                      ? Math.max(8, Math.round((entry.totalClicks / maxProductClicks) * 100))
                      : 0;
                  return (
                    <div
                      key={entry.product.id}
                      className="px-4 sm:px-5 py-3.5 flex items-center gap-3.5 hover:bg-[#F5F8FF]/60 transition-colors"
                    >
                      <span className="font-mono text-xs font-bold text-[#64748B] w-5 shrink-0 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <ProductMedia
                        product={entry.product}
                        className="w-12 h-12 rounded-lg shrink-0 overflow-hidden border border-[#D9E2F3]"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-[#0F1E3D] truncate">
                            {entry.product.title}
                          </div>
                          <div className="font-mono text-xs font-bold text-[#0B4FD9] shrink-0 tabular-nums">
                            {entry.totalClicks} clique{entry.totalClicks === 1 ? '' : 's'}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#475569] mt-0.5 tabular-nums">
                          <span>
                            {CATEGORY_LABELS[entry.product.category]} ·{' '}
                            {formatAoa(entry.product.priceAoa)}
                          </span>
                          <span>
                            {entry.directClicks} loja · {entry.affClicks} afiliados
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#EFF4FF] overflow-hidden">
                          <div
                            style={{ width: `${barPct}%` }}
                            className="h-full rounded-full bg-[#0B4FD9]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Vendas do Período Selecionado + Atalhos */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#D9E2F3] flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F1E3D]">
                    Pedidos em {activePeriodLabel}
                  </h2>
                  <p className="text-xs text-[#475569] tabular-nums">
                    {periodOrders.length} encomenda(s) encontrada(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('seller-sales')}
                  className="text-xs font-semibold text-[#0B4FD9] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Gerir Vendas →
                </button>
              </div>

              {periodOrders.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#475569]">
                  Nenhuma venda registada em {activePeriodLabel}. Seleciona outro dia ou mês no
                  calendário acima.
                </div>
              ) : (
                <div className="divide-y divide-[#EFF4FF] max-h-[340px] overflow-y-auto">
                  {periodOrders.slice(0, 10).map((order) => {
                    const st = ORDER_STATUS_LABELS[order.status];
                    return (
                      <div
                        key={order.id}
                        className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-[#0F1E3D]">{order.orderCode}</div>
                          <div className="text-[#475569] truncate">
                            {order.buyerName} · {order.province}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-[#0F1E3D] tabular-nums">
                            {formatAoa(order.totalAoa)}
                          </div>
                          <div className="text-[11px] font-medium text-[#475569]">{st.label}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  route: 'seller-sales' as AppRoute,
                  title: 'Minhas Vendas',
                  icon: Receipt,
                },
                {
                  route: 'my-products' as AppRoute,
                  title: 'Meus Produtos',
                  icon: LayoutDashboard,
                },
                {
                  route: 'addresses' as AppRoute,
                  title: 'Meus Endereços',
                  icon: MapPin,
                },
                {
                  route: 'wallet' as AppRoute,
                  title: 'Transações',
                  icon: Wallet,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.route}
                    type="button"
                    onClick={() => onNavigate(card.route)}
                    className="text-left bg-white border border-[#D9E2F3] rounded-xl p-4 hover:border-[#0B4FD9] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 text-[#0B4FD9] shrink-0" aria-hidden="true" />
                      <span className="text-xs font-bold text-[#0F1E3D] truncate">{card.title}</span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#0B4FD9] shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (mode === 'sales') {
    return (
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        <div className="border-b border-[#D9E2F3] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
              Vendas · Gestão de Encomendas
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
              Minhas Vendas ({sellerOrders.length})
            </h1>
            <p className="text-sm text-[#475569] mt-1">
              Acompanha os pedidos feitos pelos compradores e atualiza o estado de preparação e
              entrega.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('seller-dashboard')}
            className="self-start sm:self-auto px-4 py-2 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
          >
            Voltar ao Painel
          </button>
        </div>

        <div className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          {sellerOrders.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Receipt className="w-10 h-10 text-[#CBD5E1] mx-auto" strokeWidth={1.5} />
              <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
                Ainda não tens vendas registadas
              </h2>
              <p className="text-sm text-[#475569] max-w-md mx-auto">
                Quando um cliente comprar um dos teus produtos publicados, o pedido aparecerá aqui
                para preparação e envio.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('add-product')}
                className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
              >
                Cadastrar Produto
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {sellerOrders.map((order) => {
                const statusInfo = ORDER_STATUS_LABELS[order.status];
                const isExpanded = expandedOrderId === order.id;
                const items = orderItemsMap[order.id] || [];
                const canSellerUpdate =
                  order.status !== 'delivered' && order.status !== 'cancelled';
                return (
                  <div key={order.id} className="p-5 sm:p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#0F1E3D]">
                            {order.orderCode}
                          </span>
                          <span className="text-xs text-[#64748B]">·</span>
                          <span className="text-sm font-semibold text-[#0F1E3D]">
                            {order.buyerName}
                          </span>
                          <span className="text-xs text-[#475569]">({order.buyerPhone})</span>
                        </div>
                        <div className="text-xs text-[#475569] mt-0.5">
                          {order.province}
                          {order.deliveryMunicipality && order.deliveryNeighborhood
                            ? ` (${order.deliveryMunicipality} · ${order.deliveryNeighborhood}${
                                order.deliveryTier
                                  ? ` · ${DELIVERY_TIER_LABELS[order.deliveryTier].shortLabel}`
                                  : ''
                              })`
                            : ''}{' '}
                          — {order.deliveryAddress} ·{' '}
                          {PAYMENT_METHOD_LABELS[order.paymentMethod].name}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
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

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EFF4FF]">
                      <button
                        type="button"
                        onClick={() => handleToggleItems(order.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B4FD9] hover:underline cursor-pointer"
                      >
                        <span>{isExpanded ? 'Ocultar artigos' : 'Ver artigos da venda'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {canSellerUpdate && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#475569]">Atualizar envio:</span>
                          <select
                            disabled={updatingOrderId === order.id}
                            value={
                              SELLER_FULFILLMENT_STATUSES.includes(order.status)
                                ? order.status
                                : ''
                            }
                            onChange={(e) => {
                              if (e.target.value) {
                                handleSellerStatusChange(order, e.target.value as OrderStatus);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] focus:outline-none focus:border-[#0B4FD9]"
                          >
                            <option value="" disabled>
                              Selecionar estado...
                            </option>
                            {SELLER_FULFILLMENT_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {ORDER_STATUS_LABELS[st].label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="pt-3 border-t border-[#EFF4FF] space-y-2 text-xs">
                        {loadingItemsId === order.id ? (
                          <div className="text-[#475569]">A carregar artigos...</div>
                        ) : items.length === 0 ? (
                          <div className="text-[#475569]">Sem artigos encontrados.</div>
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

  // mode === 'addresses'
  return (
    <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="border-b border-[#D9E2F3] pb-6">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
          Vendas & Entregas · Moradas Guardadas
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
          Meus Endereços
        </h1>
        <p className="text-sm text-[#475569] mt-1 max-w-2xl">
          Guarda os teus endereços de entrega, loja ou ponto de recolha em Angola para agilizar
          vendas e encomendas.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSaveAddress}
          className="lg:col-span-5 bg-white border border-[#D9E2F3] rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[#EFF4FF]">
            <div className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-[#0B4FD9]" />
              <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
                {editingAddressId ? 'Editar Endereço' : 'Novo Endereço'}
              </h2>
            </div>
            {editingAddressId && (
              <button
                type="button"
                onClick={resetAddressForm}
                className="text-xs font-semibold text-[#475569] hover:text-[#0F1E3D] cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Etiqueta
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ex: Loja Maianga"
                className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Província
              </label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
              >
                {ANGOLA_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Nome do Responsável
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Telefone (+244)
              </label>
              <input
                type="tel"
                required
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+244 923 000 000"
                className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Endereço Completo / Referência
            </label>
            <textarea
              rows={2}
              required
              maxLength={240}
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="Rua, bairro, município, ponto de referência..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium text-[#0F1E3D] cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="w-4 h-4 accent-[#0B4FD9]"
            />
            <span>Definir como endereço principal para compras e entregas</span>
          </label>

          {addrNotice && (
            <div
              className={`flex items-center gap-2 text-xs p-3 rounded-lg border ${
                addrNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{addrNotice.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={savingAddr}
            className="w-full py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-50 cursor-pointer min-h-[44px]"
          >
            {savingAddr
              ? 'A guardar...'
              : editingAddressId
                ? 'Atualizar Endereço'
                : 'Guardar Endereço'}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white border border-[#D9E2F3] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#D9E2F3]">
            <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
              Endereços Registados ({addresses.length})
            </h2>
          </div>

          {addresses.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#475569]">
              Ainda não tens endereços guardados. Adiciona o teu endereço ao lado.
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2F3]">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#0F1E3D]">
                        {addr.label}
                      </span>
                      {addr.isDefault && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B4FD9]">
                          <Star className="w-3 h-3 fill-[#0B4FD9]" />
                          Principal
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#334155]">
                      {addr.recipientName} · {addr.phone}
                    </div>
                    <div className="text-xs text-[#475569]">
                      {addr.province} — {addr.address}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultAddress(addr)}
                        className="px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0B4FD9] hover:bg-[#EFF4FF] cursor-pointer"
                      >
                        Usar como Principal
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddressId(addr.id);
                        setLabel(addr.label);
                        setRecipientName(addr.recipientName);
                        setPhone(addr.phone);
                        setProvince(addr.province);
                        setAddressLine(addr.address);
                        setIsDefault(addr.isDefault);
                      }}
                      aria-label={`Editar ${addr.label}`}
                      className="p-2 rounded-lg border border-[#D9E2F3] text-[#475569] hover:text-[#0B4FD9] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr.id)}
                      aria-label={`Eliminar ${addr.label}`}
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
    </section>
  );
}
