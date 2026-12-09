import { useCallback, useEffect, useState } from 'react';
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
} from 'firebase/firestore';
import {
  Award,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react';
import { ADMIN_EMAIL, db, handleFirestoreError, isAdminUser, OperationType } from '../firebase';
import type {
  AffiliateLinkRecord,
  OrderRecord,
  OrderStatus,
  Product,
  UserProfile,
  UserRole,
} from '../types';
import {
  CATEGORY_LABELS,
  formatAoa,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from '../utils/format';

interface AdminPanelProps {
  user: User | null;
  onRequireAuth: () => Promise<void>;
  onCatalogMutated: () => Promise<void>;
}

type AdminSection = 'orders' | 'products' | 'users' | 'affiliates';

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'paid',
  'preparing',
  'shipped',
  'delivered',
  'cancelled',
];

export function AdminPanel({ user, onRequireAuth, onCatalogMutated }: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('orders');
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [affiliateLinks, setAffiliateLinks] = useState<AffiliateLinkRecord[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const authorized = isAdminUser(user);

  const notify = (text: string) => {
    setNotice(text);
    setTimeout(() => {
      setNotice((curr) => (curr === text ? null : curr));
    }, 2800);
  };

  const loadAdminData = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    try {
      const [ordersSnap, productsSnap, usersSnap, linksSnap] = await Promise.all([
        getDocs(query(collection(db, 'orders'), limit(50))),
        getDocs(query(collection(db, 'products'), limit(50))),
        getDocs(query(collection(db, 'users'), limit(50))),
        getDocs(query(collection(db, 'affiliateLinks'), limit(50))),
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
        <div className="max-w-md mx-auto bg-white border border-[#E7E5E0] rounded-2xl p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-[#C2410C] mx-auto" strokeWidth={1.6} />
          <h1 className="font-display text-2xl font-bold text-[#14171F]">
            Painel de Administração
          </h1>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Inicia sessão com a conta de administrador ({ADMIN_EMAIL}) para gerir encomendas,
            produtos, utilizadores e afiliados.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="w-full py-3 rounded-lg bg-[#C2410C] text-white text-sm font-semibold hover:bg-[#9A3412] transition-colors cursor-pointer"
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
          <h1 className="font-display text-xl font-bold text-[#14171F]">Acesso Restrito</h1>
          <p className="text-sm text-[#57534E]">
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

  const grossRevenue = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalAoa, 0);
  const activeProductsCount = products.filter((p) => p.status === 'active').length;
  const totalAffiliateEarnings = affiliateLinks.reduce((sum, l) => sum + l.earningsAoa, 0);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E7E5E0] pb-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#C2410C]">
            Administração · {ADMIN_EMAIL}
          </div>
          <h1 className="font-display text-3xl font-bold text-[#14171F] mt-1">
            Painel de Controlo AngolaMarket
          </h1>
          <p className="text-sm text-[#57534E] mt-1">
            Gere encomendas, modera anúncios de vendedores, administra contas e aprova comissões de
            afiliados.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAdminData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E7E5E0] bg-white text-xs font-semibold text-[#14171F] hover:bg-[#FAF9F7] cursor-pointer self-start sm:self-auto"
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="text-xs text-[#57534E]">Volume de Vendas</div>
          <div className="font-display text-2xl font-bold text-[#14171F] mt-1 tabular-nums">
            {formatAoa(grossRevenue)}
          </div>
          <div className="text-xs text-[#78716C] mt-1 tabular-nums">{orders.length} pedidos</div>
        </div>
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="text-xs text-[#57534E]">Produtos no Catálogo</div>
          <div className="font-display text-2xl font-bold text-[#14171F] mt-1 tabular-nums">
            {activeProductsCount} / {products.length}
          </div>
          <div className="text-xs text-[#78716C] mt-1">Ativos / Total</div>
        </div>
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="text-xs text-[#57534E]">Utilizadores Registados</div>
          <div className="font-display text-2xl font-bold text-[#14171F] mt-1 tabular-nums">
            {users.length}
          </div>
          <div className="text-xs text-[#78716C] mt-1">Compradores, vendedores e afiliados</div>
        </div>
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="text-xs text-[#57534E]">Comissões Afiliados</div>
          <div className="font-display text-2xl font-bold text-[#C2410C] mt-1 tabular-nums">
            {formatAoa(totalAffiliateEarnings)}
          </div>
          <div className="text-xs text-[#78716C] mt-1 tabular-nums">
            {affiliateLinks.length} links ativos
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F3F1EC] border border-[#E7E5E0] rounded-lg w-fit overflow-x-auto max-w-full">
        {(
          [
            ['orders', `Pedidos (${orders.length})`],
            ['products', `Produtos (${products.length})`],
            ['users', `Utilizadores (${users.length})`],
            ['affiliates', `Afiliados (${affiliateLinks.length})`],
          ] as Array<[AdminSection, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              section === key
                ? 'bg-white text-[#14171F] shadow-sm'
                : 'text-[#57534E] hover:text-[#14171F]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Orders Management */}
      {section === 'orders' && (
        <div className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
          {orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#57534E]">
              Ainda não existem pedidos registados na plataforma.
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E0]">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#14171F]">
                        {order.orderCode}
                      </span>
                      <span className="text-xs text-[#57534E]">·</span>
                      <span className="text-sm font-semibold text-[#14171F]">
                        {order.buyerName}
                      </span>
                      <span className="text-xs text-[#57534E]">({order.buyerPhone})</span>
                    </div>
                    <div className="text-xs text-[#57534E]">
                      {order.province} — {order.deliveryAddress}
                    </div>
                    <div className="text-xs text-[#57534E] tabular-nums">
                      {PAYMENT_METHOD_LABELS[order.paymentMethod].name} · Ref:{' '}
                      <span className="font-mono">{order.paymentReference || '—'}</span>
                      {order.affiliateCode ? ` · Afiliado: ${order.affiliateCode}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <span className="font-bold text-sm text-[#14171F] tabular-nums">
                      {formatAoa(order.totalAoa)}
                    </span>

                    <select
                      value={order.status}
                      aria-label={`Estado do pedido ${order.orderCode}`}
                      onChange={(e) =>
                        handleOrderStatusChange(order, e.target.value as OrderStatus)
                      }
                      className="px-3 py-2 rounded-lg border border-[#E7E5E0] text-xs font-semibold bg-white focus:outline-none focus:border-[#C2410C]"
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
                      className="p-2 rounded-lg border border-[#E7E5E0] text-[#78716C] hover:text-rose-700 cursor-pointer"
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
        <div className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
          {products.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#57534E]">
              Sem produtos publicados no momento.
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E0]">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#57534E]">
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
                    <div className="text-sm font-semibold text-[#14171F] truncate">
                      {product.title}
                    </div>
                    <div className="text-xs text-[#57534E] tabular-nums">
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
                          ? 'border-[#C2410C] bg-[#FFF7ED] text-[#C2410C]'
                          : 'border-[#E7E5E0] text-[#57534E] hover:text-[#14171F]'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>{product.featured ? 'Em Destaque' : 'Destacar'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleProductStatus(product)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E7E5E0] text-xs font-semibold text-[#14171F] hover:bg-[#FAF9F7] cursor-pointer"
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
                      className="p-2 rounded-lg border border-[#E7E5E0] text-[#78716C] hover:text-rose-700 cursor-pointer"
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

      {/* Users Management */}
      {section === 'users' && (
        <div className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
          {users.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#57534E]">
              Sem utilizadores registados.
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E0]">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#14171F]">{u.displayName}</div>
                    <div className="text-xs text-[#57534E] font-mono mt-0.5">
                      Código Afiliado: {u.affiliateCode}
                      {u.storeName ? ` · Loja: ${u.storeName}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <select
                      value={u.role}
                      aria-label={`Função de ${u.displayName}`}
                      onChange={(e) => handleUserRoleChange(u, e.target.value as UserRole)}
                      className="px-3 py-2 rounded-lg border border-[#E7E5E0] text-xs font-semibold bg-white focus:outline-none focus:border-[#C2410C]"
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
        <div className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
          {affiliateLinks.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#57534E]">
              Ainda não existem links de afiliado gerados.
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E0]">
              {affiliateLinks.map((link) => (
                <div
                  key={link.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-[#14171F] truncate">
                      {link.productTitle}
                    </div>
                    <div className="text-xs text-[#57534E] tabular-nums">
                      Código: <span className="font-mono font-semibold">{link.affiliateCode}</span>{' '}
                      · {link.clicks} cliques · {link.conversions} conversões ·{' '}
                      <strong className="text-[#14171F]">{formatAoa(link.earningsAoa)}</strong>{' '}
                      creditados
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCreditAffiliateConversion(link)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14171F] text-white text-xs font-semibold hover:bg-[#C2410C] transition-colors cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Creditar Venda (+{link.commissionRate}%)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteAffiliateLink(link.id)}
                      aria-label="Eliminar link"
                      className="p-2 rounded-lg border border-[#E7E5E0] text-[#78716C] hover:text-rose-700 cursor-pointer"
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
    </section>
  );
}
