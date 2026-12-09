import { useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, doc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ChevronDown, ChevronUp, LogOut, PackageCheck, ShieldCheck, UserCheck } from 'lucide-react';
import { db, handleFirestoreError, isAdminUser, OperationType } from '../firebase';
import type { OrderItemRecord, OrderRecord, UserPrivateInfo, UserProfile, UserRole } from '../types';
import {
  ANGOLA_PROVINCES,
  formatAoa,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from '../utils/format';

interface OrdersAndAccountViewProps {
  user: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  orders: OrderRecord[];
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onProfileSaved: () => Promise<void>;
  onOrderCancelled: () => Promise<void>;
  onOpenAdmin?: () => void;
}

export function OrdersAndAccountView({
  user,
  profile,
  privateInfo,
  orders,
  onSignIn,
  onSignOut,
  onProfileSaved,
  onOrderCancelled,
  onOpenAdmin,
}: OrdersAndAccountViewProps) {
  const [displayName, setDisplayName] = useState(
    profile?.displayName || user?.displayName || ''
  );
  const [role, setRole] = useState<UserRole>(profile?.role || 'buyer');
  const [storeName, setStoreName] = useState(profile?.storeName || '');
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [province, setProvince] = useState(privateInfo?.province || 'Luanda');
  const [address, setAddress] = useState(privateInfo?.address || '');
  const [iban, setIban] = useState(privateInfo?.iban || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItemRecord[]>>({});
  const [loadingItemsId, setLoadingItemsId] = useState<string | null>(null);

  const handleToggleItems = async (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(orderId);
    if (orderItemsMap[orderId]) return;

    setLoadingItemsId(orderId);
    try {
      const snap = await getDocs(queryLimitItems(orderId));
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

  function queryLimitItems(orderId: string) {
    return query(collection(db, 'orders', orderId, 'items'), limit(50));
  }

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSaving(true);
    setSavedNotice('');

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: (displayName.trim() || user.displayName || 'Utilizador').slice(0, 80),
        role,
        ...(storeName.trim() ? { storeName: storeName.trim().slice(0, 80) } : {}),
        updatedAt: serverTimestamp(),
      });

      await setDoc(
        doc(db, 'users', user.uid, 'private', 'info'),
        {
          uid: user.uid,
          email: user.email || '',
          phone: phone.trim().slice(0, 30),
          province: province.slice(0, 60),
          address: address.trim().slice(0, 240),
          iban: iban.trim().slice(0, 40),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setSavedNotice('Dados da conta e morada guardados.');
      await onProfileSaved();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setSaving(false);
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

  if (!user) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-md mx-auto bg-white border border-[#E7E5E0] rounded-2xl p-8 text-center space-y-4">
          <UserCheck className="w-10 h-10 text-[#C2410C] mx-auto" strokeWidth={1.6} />
          <h1 className="font-display text-2xl font-bold text-[#14171F]">
            Acede à tua conta AngolaMarket
          </h1>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Acompanha as tuas encomendas, guarda moradas de entrega em Angola e configura o teu IBAN
            para receber comissões de afiliado ou vendas.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-3 rounded-lg bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] transition-colors cursor-pointer"
          >
            Entrar com Conta Google
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E5E0] pb-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#C2410C]">
            Área Pessoal
          </div>
          <h1 className="font-display text-3xl font-bold text-[#14171F] mt-1">
            Olá, {profile?.displayName || user.displayName || 'Cliente'}
          </h1>
          <p className="text-sm text-[#57534E] mt-0.5">
            {user.email} · Código AngolaMarket Associados:{' '}
            <span className="font-mono font-semibold text-[#14171F]">
              {profile?.affiliateCode || '—'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          {isAdminUser(user) && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C2410C] text-white text-xs font-semibold hover:bg-[#9A3412] transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Painel de Administração</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E7E5E0] bg-white text-xs font-semibold text-[#14171F] hover:bg-[#FAF9F7] cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Terminar Sessão</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PackageCheck className="w-5 h-5 text-[#C2410C]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#14171F]">
                Meus Pedidos ({orders.length})
              </h2>
            </div>
          </div>

          {orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#57534E]">
              Ainda não efetuaste nenhuma encomenda nesta conta.
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E0]">
              {orders.map((order) => {
                const statusInfo = ORDER_STATUS_LABELS[order.status];
                const canCancel = order.status === 'pending' || order.status === 'paid';
                const isExpanded = expandedOrderId === order.id;
                const items = orderItemsMap[order.id] || [];
                return (
                  <div key={order.id} className="p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-mono text-sm font-bold text-[#14171F]">
                          {order.orderCode}
                        </div>
                        <div className="text-xs text-[#57534E] mt-0.5">
                          {order.itemsCount} {order.itemsCount === 1 ? 'artigo' : 'artigos'} ·{' '}
                          {PAYMENT_METHOD_LABELS[order.paymentMethod].name} · {order.province}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${statusInfo.tone}`}
                        >
                          {statusInfo.label}
                        </span>
                        <span className="font-bold text-sm text-[#14171F] tabular-nums">
                          {formatAoa(order.totalAoa)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E] pt-2 border-t border-[#F3F1EC]">
                      <span>Entrega: {order.deliveryAddress}</span>
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => handleToggleItems(order.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[#14171F] hover:text-[#C2410C] cursor-pointer"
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
                      <div className="mt-2 pt-3 border-t border-[#F3F1EC] space-y-2 text-xs">
                        {loadingItemsId === order.id ? (
                          <div className="text-[#57534E]">A carregar artigos...</div>
                        ) : items.length === 0 ? (
                          <div className="text-[#57534E]">Sem detalhes de artigos registados.</div>
                        ) : (
                          items.map((it) => (
                            <div
                              key={it.id}
                              className="flex items-center justify-between text-[#14171F]"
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

        <form
          onSubmit={handleSaveAccount}
          className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#14171F] pb-2 border-b border-[#F3F1EC]">
            Dados de Entrega & Pagamentos
          </h2>

          <div>
            <label className="block text-xs font-semibold text-[#14171F] mb-1">Nome</label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E7E5E0] text-sm focus:outline-none focus:border-[#C2410C]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14171F] mb-1">
                Perfil Principal
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E0] text-sm bg-white focus:outline-none focus:border-[#C2410C]"
              >
                <option value="buyer">Comprador</option>
                <option value="seller">Vendedor</option>
                <option value="affiliate">Afiliado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14171F] mb-1">
                Nome da Loja (opcional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Ex: Loja Luanda Sul"
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E0] text-sm focus:outline-none focus:border-[#C2410C]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#14171F] mb-1">Telefone</label>
              <input
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+244 923 000 000"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E7E5E0] text-sm focus:outline-none focus:border-[#C2410C]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#14171F] mb-1">Província</label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#E7E5E0] text-sm bg-white focus:outline-none focus:border-[#C2410C]"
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
              Endereço Padrão
            </label>
            <input
              type="text"
              maxLength={240}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Rua, bairro, município..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E7E5E0] text-sm focus:outline-none focus:border-[#C2410C]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#14171F] mb-1">
              IBAN (para receber comissões / vendas)
            </label>
            <input
              type="text"
              maxLength={40}
              value={iban}
              onChange={(e) => setIban(e.target.value)}
              placeholder="AO06 0040 0000 ..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E7E5E0] text-sm font-mono focus:outline-none focus:border-[#C2410C]"
            />
          </div>

          {savedNotice && (
            <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              {savedNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-lg bg-[#14171F] text-white text-sm font-semibold hover:bg-[#C2410C] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {saving ? 'A guardar...' : 'Guardar Dados da Conta'}
          </button>
        </form>
      </div>
    </section>
  );
}
