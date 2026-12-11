import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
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
  where,
} from 'firebase/firestore';
import { ArrowRight, Menu, PackagePlus, Search, ShoppingBag, X } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AffiliateHub } from './components/AffiliateHub';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OrdersAndAccountView } from './components/OrdersAndAccountView';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SellerStudio } from './components/SellerStudio';
import { WalletView } from './components/WalletView';
import { HERO_IMAGE_URL } from './data/catalog';
import { auth, db, googleProvider, handleFirestoreError, isAdminUser, OperationType } from './firebase';
import type {
  AffiliateLinkRecord,
  CartItem,
  OrderRecord,
  Product,
  ProductCategory,
  ProductType,
  UserPrivateInfo,
  UserProfile,
  WalletRecord,
  WithdrawalRecord,
} from './types';
import { CATEGORY_LABELS, generateAffiliateCode, sanitizeId } from './utils/format';

type ActiveTab = 'catalog' | 'academy' | 'affiliates' | 'seller' | 'wallet' | 'account' | 'admin';
type SortMode = 'featured' | 'price_asc' | 'commission_desc';

const CART_STORAGE_KEY = 'angolamarket_cart_v1';

function AngolaMarketPlatform() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('catalog');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth & User State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);

  // Catalog & Filtering (100% Firestore-backed)
  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [sellerProducts, setSellerProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'todos'>('todos');
  const [typeFilter, setTypeFilter] = useState<ProductType | 'todos'>('todos');
  const [sortMode, setSortMode] = useState<SortMode>('featured');

  // Interactive Views
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  // Orders, Affiliates & Wallet
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [affiliateLinks, setAffiliateLinks] = useState<AffiliateLinkRecord[]>([]);
  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [referralCodeParam, setReferralCodeParam] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  // Read URL referral / product params once Firestore products load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    const prodId = params.get('prod');
    if (ref) {
      setReferralCodeParam(ref.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32));
    }
    if (prodId && firestoreProducts.length > 0) {
      const found = firestoreProducts.find((p) => p.id === prodId);
      if (found) {
        setSelectedProduct(found);
      }
    }
  }, [firestoreProducts]);

  // Fetch public active products from Firestore
  const loadPublicProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const q = query(collection(db, 'products'), where('status', '==', 'active'), limit(50));
      const snap = await getDocs(q);
      const list: Product[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Product, 'id'>),
      }));
      setFirestoreProducts(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'products');
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  // Fetch signed-in user's profile, private PII, seller products, orders, and affiliate links
  const loadUserWorkspace = useCallback(async (currentUser: User) => {
    const uid = currentUser.uid;
    try {
      const profileRef = doc(db, 'users', uid);
      const profileSnap = await getDoc(profileRef);
      if (profileSnap.exists()) {
        setProfile(profileSnap.data() as UserProfile);
      } else {
        const displayName = (currentUser.displayName || 'Utilizador AngolaMarket').slice(0, 80);
        const affiliateCode = generateAffiliateCode(displayName, uid);
        await setDoc(profileRef, {
          uid,
          displayName,
          role: 'buyer',
          affiliateCode,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const createdSnap = await getDoc(profileRef);
        if (createdSnap.exists()) {
          setProfile(createdSnap.data() as UserProfile);
        }
      }

      const privateRef = doc(db, 'users', uid, 'private', 'info');
      const privateSnap = await getDoc(privateRef);
      if (privateSnap.exists()) {
        setPrivateInfo(privateSnap.data() as UserPrivateInfo);
      } else if (currentUser.email) {
        await setDoc(privateRef, {
          uid,
          email: currentUser.email,
          updatedAt: serverTimestamp(),
        });
        setPrivateInfo({ uid, email: currentUser.email });
      }

      const sellerQ = query(collection(db, 'products'), where('sellerId', '==', uid), limit(50));
      const sellerSnap = await getDocs(sellerQ);
      setSellerProducts(
        sellerSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }))
      );

      const ordersQ = query(collection(db, 'orders'), where('buyerId', '==', uid), limit(50));
      const ordersSnap = await getDocs(ordersQ);
      setOrders(
        ordersSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }))
      );

      const linksQ = query(
        collection(db, 'affiliateLinks'),
        where('affiliateUid', '==', uid),
        limit(50)
      );
      const linksSnap = await getDocs(linksQ);
      setAffiliateLinks(
        linksSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AffiliateLinkRecord, 'id'>),
        }))
      );

      const walletRef = doc(db, 'wallets', uid);
      const walletSnap = await getDoc(walletRef);
      if (walletSnap.exists()) {
        setWallet(walletSnap.data() as WalletRecord);
      } else {
        setWallet({
          uid,
          sellerBalanceAoa: 0,
          affiliateBalanceAoa: 0,
          totalWithdrawnAoa: 0,
        });
      }

      const withdrawalsQ = query(
        collection(db, 'withdrawals'),
        where('uid', '==', uid),
        limit(50)
      );
      const withdrawalsSnap = await getDocs(withdrawalsQ);
      setWithdrawals(
        withdrawalsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WithdrawalRecord, 'id'>),
        }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  }, []);

  useEffect(() => {
    loadPublicProducts();
  }, [loadPublicProducts]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        loadUserWorkspace(nextUser);
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setSellerProducts([]);
        setOrders([]);
        setAffiliateLinks([]);
        setWallet(null);
        setWithdrawals([]);
      }
    });
    return unsub;
  }, [loadUserWorkspace]);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Sessão iniciada com sucesso.');
    } catch {
      showToast('Início de sessão cancelado.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Sessão terminada.');
  };

  const handleAddToCart = (product: Product, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: Math.min(20, item.quantity + quantity) }
            : item
        );
      }
      return [...prev, { product, quantity }];
    });
    showToast(`${product.title} adicionado ao carrinho.`);
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const activeAffiliateCode =
    profile?.affiliateCode ||
    (user ? generateAffiliateCode(user.displayName || 'AMK', user.uid) : 'ANGOLAMKT26');

  const handleCreateAffiliateLink = async (product: Product): Promise<string | null> => {
    const shareUrl = `${window.location.origin}/?ref=${activeAffiliateCode}&prod=${product.id}`;
    if (!user) {
      await handleSignIn();
      return null;
    }

    const linkId = sanitizeId(`${user.uid.slice(0, 12)}_${product.id}`);
    try {
      const existingSnap = await getDoc(doc(db, 'affiliateLinks', linkId));
      if (!existingSnap.exists()) {
        await setDoc(doc(db, 'affiliateLinks', linkId), {
          affiliateUid: user.uid,
          affiliateCode: activeAffiliateCode,
          productId: product.id,
          productTitle: product.title.slice(0, 120),
          priceAoa: product.priceAoa,
          commissionRate: product.commissionRate,
          clicks: 0,
          conversions: 0,
          earningsAoa: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await loadUserWorkspace(user);
      showToast('Link de afiliado guardado e copiado.');
      return shareUrl;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `affiliateLinks/${linkId}`);
      return null;
    }
  };

  const handleSimulateClick = async (link: AffiliateLinkRecord) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'affiliateLinks', link.id), {
        clicks: link.clicks + 1,
        updatedAt: serverTimestamp(),
      });
      await loadUserWorkspace(user);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `affiliateLinks/${link.id}`);
    }
  };

  const handleDeleteAffiliateLink = async (linkId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'affiliateLinks', linkId));
      await loadUserWorkspace(user);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `affiliateLinks/${linkId}`);
    }
  };

  const filteredProducts = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const list = firestoreProducts.filter((item) => {
      if (activeTab === 'academy' && item.productType !== 'digital') return false;
      if (activeTab === 'catalog' && selectedCategory !== 'todos' && item.category !== selectedCategory) {
        return false;
      }
      if (activeTab === 'catalog' && typeFilter !== 'todos' && item.productType !== typeFilter) {
        return false;
      }
      if (queryLower) {
        const hay = `${item.title} ${item.description} ${item.sellerName} ${item.provinceOrigin}`.toLowerCase();
        if (!hay.includes(queryLower)) return false;
      }
      return true;
    });

    if (sortMode === 'price_asc') {
      return [...list].sort((a, b) => a.priceAoa - b.priceAoa);
    }
    if (sortMode === 'commission_desc') {
      return [...list].sort((a, b) => b.commissionRate - a.commissionRate);
    }
    return [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  }, [firestoreProducts, activeTab, selectedCategory, typeFilter, searchQuery, sortMode]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const adminAuthorized = isAdminUser(user);

  const navigateTo = (tab: ActiveTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasFiltersActive =
    searchQuery.trim().length > 0 || selectedCategory !== 'todos' || typeFilter !== 'todos';

  const BRAND_LOGO_URL = '/assets/aistudio/Gemini_Generated_Image_ej3ukjej3ukjej3u_b218171c.jpeg';

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FF] text-[#0F1E3D]">
      {/* Top Bar: Royal Blue & Crisp White */}
      <header className="sticky top-0 z-40 bg-[#0B4FD9] text-white border-b border-[#083BA8] shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigateTo('catalog')}
            className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-lg"
          >
            <img
              src={BRAND_LOGO_URL}
              alt="Logótipo AngolaMarket"
              className="w-9 h-9 rounded-lg object-cover border border-white/25 shadow-xs"
            />
            <span>AngolaMarket</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-white/85">
            <button
              type="button"
              onClick={() => navigateTo('catalog')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'catalog'
                  ? 'border-white text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => navigateTo('affiliates')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'affiliates'
                  ? 'border-white text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Afiliados
            </button>
            <button
              type="button"
              onClick={() => navigateTo('seller')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'seller'
                  ? 'border-white text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Vender
            </button>
            <button
              type="button"
              onClick={() => navigateTo('wallet')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'wallet'
                  ? 'border-white text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Carteira
            </button>
            {adminAuthorized && (
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'admin'
                    ? 'border-white text-white font-semibold'
                    : 'border-transparent hover:text-white'
                }`}
              >
                Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateTo('account')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'account'
                  ? 'border-white text-white font-semibold'
                    : 'border-transparent hover:text-white'
              }`}
            >
              {authReady && user
                ? (profile?.displayName || user.displayName || 'Conta').split(' ')[0]
                : 'Entrar'}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-[#0B4FD9] text-xs font-semibold hover:bg-[#EFF4FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] shadow-xs"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span className="tabular-nums">Carrinho ({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Abrir menu"
              className="md:hidden p-2 rounded-lg border border-white/25 text-white hover:bg-white/10 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#D9E2F3] bg-white px-4 py-3 space-y-1 text-[#0F1E3D]">
            {(
              [
                ['catalog', 'Catálogo'],
                ['academy', 'AngolaMarket Academy'],
                ['affiliates', 'Afiliados'],
                ['seller', 'Vender'],
                ['wallet', 'Carteira'],
                ...(adminAuthorized ? ([['admin', 'Painel Admin']] as Array<[ActiveTab, string]>) : []),
                ['account', user ? 'Meus Pedidos & Conta' : 'Entrar'],
              ] as Array<[ActiveTab, string]>
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => navigateTo(tab)}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  activeTab === tab
                    ? 'bg-[#EFF4FF] text-[#0B4FD9] font-semibold'
                    : 'text-[#0F1E3D]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">
        {(activeTab === 'catalog' || activeTab === 'academy') && (
          <>
            {activeTab === 'catalog' ? (
              <section className="bg-white border-b border-[#D9E2F3]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                    <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
                        Marketplace de Angola · Produtos Físicos e Digitais
                      </div>
                      <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#0F1E3D] leading-[1.08] tracking-tight [text-wrap:balance]">
                        Compra, vende e lucra com comissões em Kwanzas.
                      </h1>
                      <p className="text-base text-[#475569] leading-relaxed max-w-xl">
                        Encontra eletrónicos, electrodomésticos, moda e cursos digitais da
                        AngolaMarket Academy com pagamento seguro por Multicaixa Express, PayPay e
                        Referência Bancária.
                      </p>
                      <div className="pt-2 flex flex-wrap items-center gap-4">
                        <a
                          href="#catalogo-grid"
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors whitespace-nowrap min-h-[44px]"
                        >
                          <span>Explorar Produtos</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => navigateTo('seller')}
                          className="text-sm font-semibold text-[#0F1E3D] hover:text-[#0B4FD9] transition-colors whitespace-nowrap cursor-pointer py-2"
                        >
                          Publicar Produto →
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-6">
                      <div className="w-full h-full min-h-[260px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-[#D9E2F3] bg-[#EFF4FF]">
                        {!heroImgFailed ? (
                          <img
                            src={HERO_IMAGE_URL}
                            alt="Coleção em destaque no AngolaMarket"
                            referrerPolicy="no-referrer"
                            onError={() => setHeroImgFailed(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#0B4FD9] text-white gap-3">
                            <img
                              src={BRAND_LOGO_URL}
                              alt="AngolaMarket"
                              className="w-20 h-20 rounded-2xl object-cover border border-white/25"
                            />
                            <span className="font-display text-2xl font-bold">AngolaMarket</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-10 pt-8 border-t border-[#D9E2F3] grid grid-cols-2 lg:grid-cols-4 gap-6">
                    <div>
                      <div className="text-sm font-semibold text-[#0F1E3D]">
                        Multicaixa Express & PayPay
                      </div>
                      <div className="text-xs text-[#475569] mt-1">
                        Pagamentos locais instantâneos e referência EMIS
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F1E3D]">
                        Entrega em 18 Províncias
                      </div>
                      <div className="text-xs text-[#475569] mt-1">
                        Envios em 24–48h em Luanda e rede nacional
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F1E3D]">
                        AngolaMarket Associados
                      </div>
                      <div className="text-xs text-[#475569] mt-1">
                        Comissões definidas por cada vendedor por venda
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0F1E3D]">
                        Dropshipping & Vendedores
                      </div>
                      <div className="text-xs text-[#475569] mt-1">
                        Publica produtos físicos ou cursos digitais em minutos
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <section className="bg-[#0B2252] text-white border-b border-[#163470]">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
                  <div className="space-y-3 max-w-2xl">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#60A5FA]">
                      AngolaMarket Academy · Produtos Digitais
                    </div>
                    <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight [text-wrap:balance]">
                      Formações e playbooks práticos de comércio digital em Angola.
                    </h1>
                    <p className="text-sm text-white/80 leading-relaxed">
                      Acesso imediato após pagamento. Cursos e materiais digitais publicados por
                      criadores e lojas verificadas no AngolaMarket.
                    </p>
                  </div>
                </div>
              </section>
            )}

            <section id="catalogo-grid" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search
                    className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Pesquisar produtos, lojas ou cursos..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {activeTab === 'catalog' && (
                    <div className="inline-flex items-center p-1 rounded-lg bg-[#EBF1FC] border border-[#D9E2F3]">
                      {(
                        [
                          ['todos', 'Todos'],
                          ['fisico', 'Físicos'],
                          ['digital', 'Digitais'],
                        ] as Array<[ProductType | 'todos', string]>
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setTypeFilter(val)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            typeFilter === val
                              ? 'bg-white text-[#0B4FD9] shadow-sm'
                              : 'text-[#475569] hover:text-[#0F1E3D]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}

                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="Ordenar produtos"
                    className="px-3 py-2 rounded-lg bg-white border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] focus:outline-none focus:border-[#0B4FD9]"
                  >
                    <option value="featured">Ordenar: Destaques</option>
                    <option value="price_asc">Menor Preço (Kz)</option>
                    <option value="commission_desc">Maior Comissão (%)</option>
                  </select>
                </div>
              </div>

              {activeTab === 'catalog' && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {(Object.keys(CATEGORY_LABELS) as Array<ProductCategory | 'todos'>).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                        selectedCategory === cat
                          ? 'bg-[#0B4FD9] text-white'
                          : 'bg-white border border-[#D9E2F3] text-[#475569] hover:text-[#0B4FD9] hover:border-[#0B4FD9]/40'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              )}

              {loadingProducts ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((slot) => (
                    <div
                      key={slot}
                      className="bg-white border border-[#D9E2F3] rounded-xl overflow-hidden animate-pulse"
                    >
                      <div className="aspect-[4/3] bg-[#EBF1FC]" />
                      <div className="p-5 space-y-3">
                        <div className="h-3 w-24 bg-[#EBF1FC] rounded" />
                        <div className="h-5 w-3/4 bg-[#EBF1FC] rounded" />
                        <div className="h-4 w-1/3 bg-[#EBF1FC] rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white border border-[#D9E2F3] rounded-xl p-12 text-center space-y-4">
                  <PackagePlus className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.5} />
                  <h2 className="font-display text-xl font-bold text-[#0F1E3D]">
                    {hasFiltersActive
                      ? 'Nenhum artigo corresponde aos filtros'
                      : 'Catálogo pronto para receber produtos reais'}
                  </h2>
                  <p className="text-sm text-[#475569] max-w-md mx-auto">
                    {hasFiltersActive
                      ? 'Limpa os filtros para visualizar todos os artigos disponíveis no AngolaMarket.'
                      : 'Ainda não existem produtos publicados. Abre o painel de vendedor para publicar o primeiro artigo físico ou digital.'}
                  </p>
                  {hasFiltersActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('todos');
                        setTypeFilter('todos');
                      }}
                      className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
                    >
                      Repor Filtros
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigateTo('seller')}
                      className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
                    >
                      Publicar Primeiro Produto
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelect={setSelectedProduct}
                      onQuickAdd={(p) => handleAddToCart(p, 1)}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-[#D9E2F3] rounded-2xl p-8 flex flex-col justify-between gap-6">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
                      Para Empreendedores e Lojas
                    </div>
                    <h2 className="font-display text-2xl font-bold text-[#0F1E3D] mt-2">
                      Vende os teus produtos sem criar loja do zero
                    </h2>
                    <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                      Publica artigos físicos ou digitais, aceita Multicaixa Express e conta com
                      afiliados prontos a divulgar o teu stock.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('seller')}
                    className="self-start px-5 py-2.5 rounded-lg bg-[#0B2252] text-white text-xs font-semibold hover:bg-[#0B4FD9] transition-colors cursor-pointer"
                  >
                    Abrir Painel do Vendedor
                  </button>
                </div>

                <div className="bg-[#0B4FD9] text-white rounded-2xl p-8 flex flex-col justify-between gap-6 shadow-sm">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#BFDBFE]">
                      AngolaMarket Associados
                    </div>
                    <h2 className="font-display text-2xl font-bold mt-2">
                      Ganha comissões a recomendar produtos
                    </h2>
                    <p className="text-sm text-white/85 mt-2 leading-relaxed">
                      Gera o teu link exclusivo para qualquer artigo do catálogo, acompanha os
                      cliques e recebe comissões diretamente no teu IBAN angolano.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('affiliates')}
                    className="self-start px-5 py-2.5 rounded-lg bg-white text-[#0B4FD9] text-xs font-semibold hover:bg-[#EFF4FF] transition-colors cursor-pointer"
                  >
                    Aceder ao Portal de Afiliados
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'affiliates' && (
          <AffiliateHub
            user={user}
            affiliateCode={activeAffiliateCode}
            products={firestoreProducts}
            links={affiliateLinks}
            onRequireAuth={handleSignIn}
            onCreateLink={handleCreateAffiliateLink}
            onSimulateClick={handleSimulateClick}
            onDeleteLink={handleDeleteAffiliateLink}
            onOpenSeller={() => navigateTo('seller')}
          />
        )}

        {activeTab === 'seller' && (
          <SellerStudio
            user={user}
            sellerProducts={sellerProducts}
            onRequireAuth={handleSignIn}
            onRefreshProducts={async () => {
              await loadPublicProducts();
              if (user) await loadUserWorkspace(user);
            }}
          />
        )}

        {activeTab === 'wallet' && (
          <WalletView
            user={user}
            privateInfo={privateInfo}
            wallet={wallet}
            affiliateLinks={affiliateLinks}
            withdrawals={withdrawals}
            onRequireAuth={handleSignIn}
            onRefreshWallet={async () => {
              if (user) await loadUserWorkspace(user);
            }}
          />
        )}

        {activeTab === 'account' && (
          <OrdersAndAccountView
            user={user}
            profile={profile}
            privateInfo={privateInfo}
            orders={orders}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onProfileSaved={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onOrderCancelled={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onOpenAdmin={adminAuthorized ? () => navigateTo('admin') : undefined}
          />
        )}

        {activeTab === 'admin' && (
          <AdminPanel
            user={user}
            onRequireAuth={handleSignIn}
            onCatalogMutated={loadPublicProducts}
          />
        )}
      </main>

      <footer className="bg-white border-t border-[#D9E2F3] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-[#475569]">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <img
                src={BRAND_LOGO_URL}
                alt="AngolaMarket"
                className="w-8 h-8 rounded-lg object-cover border border-[#D9E2F3]"
              />
              <span className="font-display text-base font-bold text-[#0F1E3D]">AngolaMarket</span>
            </div>
            <p className="mt-1.5">
              Marketplace angolano de comércio eletrónico · Multicaixa Express · PayPay · Referência
              EMIS
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 font-medium">
            <button
              type="button"
              onClick={() => navigateTo('catalog')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => navigateTo('academy')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              AngolaMarket Academy
            </button>
            <button
              type="button"
              onClick={() => navigateTo('affiliates')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              Afiliados
            </button>
            <button
              type="button"
              onClick={() => navigateTo('seller')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              Vender
            </button>
            <button
              type="button"
              onClick={() => navigateTo('wallet')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              Carteira
            </button>
          </div>
          <div>© 2026 AngolaMarket · Luanda, Angola</div>
        </div>
      </footer>

      <ProductDetailModal
        product={selectedProduct}
        user={user}
        profile={profile}
        affiliateCode={activeAffiliateCode}
        onClose={() => setSelectedProduct(null)}
        onRequireAuth={handleSignIn}
        onAddToCart={handleAddToCart}
        onGenerateAffiliateLink={handleCreateAffiliateLink}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        user={user}
        privateInfo={privateInfo}
        initialReferralCode={referralCodeParam}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onRequireAuth={handleSignIn}
        onOrderCreated={(newOrder) => {
          setOrders((prev) => [newOrder, ...prev]);
          if (user) {
            loadUserWorkspace(user);
          }
        }}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg bg-[#0B2252] text-white text-xs font-semibold shadow-lg border border-white/15"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AngolaMarketPlatform />
    </ErrorBoundary>
  );
}
