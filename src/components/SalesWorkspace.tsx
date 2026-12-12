import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  LayoutDashboard,
  MapPin,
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
  formatAoa,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  sanitizeId,
} from '../utils/format';
import type { AppRoute } from './NavigationDrawer';

interface SalesWorkspaceProps {
  mode: 'dashboard' | 'sales' | 'addresses';
  user: User | null;
  sellerProducts: Product[];
  sellerOrders: OrderRecord[];
  wallet: WalletRecord | null;
  withdrawals: WithdrawalRecord[];
  addresses: UserAddress[];
  onRequireAuth: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onRefreshSales: () => Promise<void>;
  onRefreshAddresses: () => Promise<void>;
}

const SELLER_FULFILLMENT_STATUSES: OrderStatus[] = ['preparing', 'shipped', 'delivered'];

export function SalesWorkspace({
  mode,
  user,
  sellerProducts,
  sellerOrders,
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

  if (mode === 'dashboard') {
    return (
      <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D9E2F3] pb-6">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
              Vendas · Central do Vendedor
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
              Painel do Vendedor
            </h1>
            <p className="text-sm text-[#475569] mt-1 max-w-2xl">
              Resumo em tempo real dos teus produtos, encomendas recebidas e saldo disponível para
              saque.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('add-product')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer min-h-[44px]"
          >
            <PackagePlus className="w-4 h-4" />
            <span>Cadastrar Novo Produto</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <div className="bg-[#0B4FD9] text-white rounded-xl p-4 sm:p-5 shadow-sm">
            <div className="text-xs text-white/80">Saldo para Saque</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-white mt-1 tabular-nums">
              {formatAoa(availableBalanceAoa)}
            </div>
            <div className="text-[11px] text-[#BFDBFE] mt-1">Carteira AngolaMarket</div>
          </div>
          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
            <div className="text-xs text-[#475569]">Volume em Vendas</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
              {formatAoa(totalSalesVolumeAoa)}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1 tabular-nums">
              {sellerOrders.length} encomenda(s)
            </div>
          </div>
          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
            <div className="text-xs text-[#475569]">Produtos Ativos</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
              {activeProductsCount} / {sellerProducts.length}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1">Publicados na loja</div>
          </div>
          <div className="bg-white border border-[#D9E2F3] rounded-xl p-4 sm:p-5">
            <div className="text-xs text-[#475569]">Endereços Guardados</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] mt-1 tabular-nums">
              {addresses.length}
            </div>
            <div className="text-[11px] text-[#64748B] mt-1">Recolha e entrega</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              route: 'seller-sales' as AppRoute,
              title: 'Minhas Vendas',
              desc: 'Ver pedidos dos clientes e atualizar envio',
              icon: Receipt,
            },
            {
              route: 'my-products' as AppRoute,
              title: 'Meus Produtos',
              desc: 'Editar anúncios, preços, fotos e stock',
              icon: LayoutDashboard,
            },
            {
              route: 'addresses' as AppRoute,
              title: 'Meus Endereços',
              desc: 'Gerir moradas de loja e recolha',
              icon: MapPin,
            },
            {
              route: 'wallet' as AppRoute,
              title: 'Transações (Saques)',
              desc: 'Solicitar levantamento para IBAN ou MCX',
              icon: Wallet,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.route}
                type="button"
                onClick={() => onNavigate(card.route)}
                className="text-left bg-white border border-[#D9E2F3] rounded-xl p-5 hover:border-[#0B4FD9] hover:shadow-sm transition-all flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-[#EFF4FF] text-[#0B4FD9] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-display text-base font-bold text-[#0F1E3D] flex items-center justify-between gap-2">
                    <span>{card.title}</span>
                    <ArrowRight className="w-4 h-4 text-[#0B4FD9]" />
                  </div>
                  <p className="text-xs text-[#475569] mt-1">{card.desc}</p>
                </div>
              </button>
            );
          })}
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
                          {order.province} — {order.deliveryAddress} ·{' '}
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
