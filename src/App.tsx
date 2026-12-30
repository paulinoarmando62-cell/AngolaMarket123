import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ArrowRight, Menu, PackagePlus, Search, ShoppingBag } from 'lucide-react';
import { AccountSettingsView } from './components/AccountSettingsView';
import { AdminPanel } from './components/AdminPanel';
import { AffiliateHub } from './components/AffiliateHub';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HeroBannerCarousel } from './components/HeroBannerCarousel';
import { NavigationDrawer, type AppRoute } from './components/NavigationDrawer';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { PurchasesAndCouponsView } from './components/PurchasesAndCouponsView';
import { ResolvedImage } from './components/ResolvedImage';
import { SalesWorkspace } from './components/SalesWorkspace';
import { SellerStudio } from './components/SellerStudio';
import { WalletView } from './components/WalletView';
import type { PromoBannerSlide } from './data/catalog';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAdminUser,
  isFirestoreOfflineError,
  OperationType,
  retryFirestoreRead,
} from './firebase';
import type {
  AbandonedCheckoutRecord,
  AccountVerificationRecord,
  AffiliateLinkRecord,
  CartItem,
  CouponRecord,
  DeliveryZone,
  OrderRecord,
  PlatformMarketplaceConfig,
  PlatformPaymentConfig,
  Product,
  ProductCategory,
  ProductType,
  UserAddress,
  UserPrivateInfo,
  UserProfile,
  WalletRecord,
  WithdrawalRecord,
} from './types';
import { CATEGORY_LABELS, generateAffiliateCode, sanitizeId } from './utils/format';

type SortMode = 'featured' | 'price_asc' | 'commission_desc';

const CART_STORAGE_KEY = 'angolamarket_cart_v1';
const BRAND_LOGO_URL = '/assets/aistudio/Gemini_Generated_Image_ej3ukjej3ukjej3u_b218171c.jpeg';

function AngolaMarketPlatform() {
  const [activeRoute, setActiveRoute] = useState<AppRoute>('catalog');
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Auth & User State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);

  // Catalog & Filtering (100% Firestore-backed)
  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [sellerProducts, setSellerProducts] = useState<Product[]>([]);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'todos'>('todos');
  const [typeFilter, setTypeFilter] = useState<ProductType | 'todos'>('todos');
  const [sortMode, setSortMode] = useState<SortMode>('featured');

  // Interactive Views
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [pendingCouponCode, setPendingCouponCode] = useState('');
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  // Orders, Sales, Addresses, Verification, Coupons, Affiliates & Wallet
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [sellerOrders, setSellerOrders] = useState<OrderRecord[]>([]);
  const [abandonedCheckouts, setAbandonedCheckouts] = useState<AbandonedCheckoutRecord[]>([]);
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [verification, setVerification] = useState<AccountVerificationRecord | null>(null);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [affiliateLinks, setAffiliateLinks] = useState<AffiliateLinkRecord[]>([]);
  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PlatformPaymentConfig | null>(null);
  const [marketplaceConfig, setMarketplaceConfig] = useState<PlatformMarketplaceConfig>({
    adminOnlySelling: true,
  });
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [referralCodeParam, setReferralCodeParam] = useState('');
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
      const snap = await retryFirestoreRead(() => getDocs(q));
      const list: Product[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Product, 'id'>),
      }));
      setFirestoreProducts(list);
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        showToast('Sem ligação ao servidor para carregar o catálogo. Tenta atualizar a página.');
      } else {
        handleFirestoreError(err, OperationType.LIST, 'products');
      }
    } finally {
      setLoadingProducts(false);
    }
  }, [showToast]);

  const loadPaymentConfig = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'platformSettings', 'payments'));
      setPaymentConfig(snap.exists() ? (snap.data() as PlatformPaymentConfig) : null);
    } catch {
      // Ignore if payment settings have not been configured yet
    }
  }, []);

  const loadMarketplaceConfig = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'platformSettings', 'marketplace'));
      if (snap.exists()) {
        const data = snap.data() as PlatformMarketplaceConfig;
        setMarketplaceConfig({
          adminOnlySelling: Boolean(data.adminOnlySelling),
          adminUid: data.adminUid,
          updatedAt: data.updatedAt,
        });
      } else {
        setMarketplaceConfig({ adminOnlySelling: true });
      }
    } catch {
      // Keep default adminOnlySelling: true if not yet configured
    }
  }, []);

  const loadDeliveryZones = useCallback(async () => {
    try {
      const snap = await getDocs(
        query(collection(db, 'deliveryZones'), where('active', '==', true), limit(100))
      );
      setDeliveryZones(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DeliveryZone, 'id'>),
        }))
      );
    } catch {
      // Ignore if delivery zones have not been created yet
    }
  }, []);

  // Fetch signed-in user's complete workspace from Firestore
  const loadUserWorkspace = useCallback(async (currentUser: User) => {
    const uid = currentUser.uid;
    try {
      const profileRef = doc(db, 'users', uid);
      const profileSnap = await retryFirestoreRead(() => getDoc(profileRef));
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
        const createdSnap = await retryFirestoreRead(() => getDoc(profileRef));
        if (createdSnap.exists()) {
          setProfile(createdSnap.data() as UserProfile);
        }
      }

      const privateRef = doc(db, 'users', uid, 'private', 'info');
      const privateSnap = await retryFirestoreRead(() => getDoc(privateRef));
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

      if (isAdminUser(currentUser)) {
        try {
          const mktRef = doc(db, 'platformSettings', 'marketplace');
          const mktSnap = await getDoc(mktRef);
          const mktData = mktSnap.exists() ? (mktSnap.data() as PlatformMarketplaceConfig) : null;
          if (!mktData || mktData.adminUid !== uid) {
            const adminOnly = mktData ? Boolean(mktData.adminOnlySelling) : true;
            await setDoc(mktRef, {
              adminOnlySelling: adminOnly,
              adminUid: uid,
              updatedAt: serverTimestamp(),
            });
            setMarketplaceConfig({ adminOnlySelling: adminOnly, adminUid: uid });
          }
        } catch {
          // Ignore silent adminUid sync failures
        }
      }

      const [
        sellerSnap,
        ordersSnap,
        sellerOrdersSnap,
        abandonedSnap,
        addressesSnap,
        verificationSnap,
        couponsSnap,
        linksSnap,
        walletSnap,
        withdrawalsSnap,
      ] = await retryFirestoreRead(() =>
        Promise.all([
          getDocs(query(collection(db, 'products'), where('sellerId', '==', uid), limit(50))),
          getDocs(query(collection(db, 'orders'), where('buyerId', '==', uid), limit(50))),
          getDocs(
            query(collection(db, 'orders'), where('sellerIds', 'array-contains', uid), limit(50))
          ),
          getDocs(
            query(
              collection(db, 'abandonedCheckouts'),
              where('sellerIds', 'array-contains', uid),
              limit(50)
            )
          ),
          getDocs(query(collection(db, 'users', uid, 'addresses'), limit(30))),
          getDoc(doc(db, 'verifications', uid)),
          getDocs(query(collection(db, 'coupons'), where('active', '==', true), limit(30))),
          getDocs(query(collection(db, 'affiliateLinks'), where('affiliateUid', '==', uid), limit(50))),
          getDoc(doc(db, 'wallets', uid)),
          getDocs(query(collection(db, 'withdrawals'), where('uid', '==', uid), limit(50))),
        ])
      );

      setSellerProducts(
        sellerSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Product, 'id'>),
        }))
      );

      setOrders(
        ordersSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }))
      );

      setSellerOrders(
        sellerOrdersSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderRecord, 'id'>),
        }))
      );

      setAbandonedCheckouts(
        abandonedSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AbandonedCheckoutRecord, 'id'>),
        }))
      );

      setAddresses(
        addressesSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserAddress, 'id'>),
        }))
      );

      setVerification(
        verificationSnap.exists()
          ? (verificationSnap.data() as AccountVerificationRecord)
          : null
      );

      setCoupons(
        couponsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CouponRecord, 'id'>),
        }))
      );

      setAffiliateLinks(
        linksSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AffiliateLinkRecord, 'id'>),
        }))
      );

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

      setWithdrawals(
        withdrawalsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WithdrawalRecord, 'id'>),
        }))
      );
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        showToast('Ligação ao servidor instável ou offline. A tentar reconectar...');
      } else {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    }
  }, [showToast]);

  useEffect(() => {
    loadPublicProducts();
    loadPaymentConfig();
    loadMarketplaceConfig();
    loadDeliveryZones();
  }, [loadPublicProducts, loadPaymentConfig, loadMarketplaceConfig, loadDeliveryZones]);

  // Keep cart & open product modal synced with latest Firestore product stock
  useEffect(() => {
    if (firestoreProducts.length === 0) return;
    const byId = new Map(firestoreProducts.map((p) => [p.id, p]));
    setCart((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        const fresh = byId.get(item.product.id);
        if (fresh && fresh.stock !== item.product.stock) {
          changed = true;
          return { ...item, product: fresh };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, [firestoreProducts]);

  useEffect(() => {
    if (!selectedProduct || firestoreProducts.length === 0) return;
    const fresh = firestoreProducts.find((p) => p.id === selectedProduct.id);
    if (fresh && fresh.stock !== selectedProduct.stock) {
      setSelectedProduct(fresh);
    }
  }, [firestoreProducts, selectedProduct]);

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
        setEditingProduct(null);
        setOrders([]);
        setSellerOrders([]);
        setAbandonedCheckouts([]);
        setAddresses([]);
        setVerification(null);
        setCoupons([]);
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
    setActiveRoute('catalog');
    showToast('Sessão terminada.');
  };

  const handleAddToCart = (product: Product, quantity = 1) => {
    const availableStock = Math.max(0, Math.floor(product.stock || 0));
    if (availableStock <= 0) {
      showToast(`${product.title} está esgotado de momento.`);
      return;
    }

    const maxAllowed =
      product.productType === 'digital'
        ? Math.min(5, availableStock)
        : Math.min(20, availableStock);
    const existing = cart.find((item) => item.product.id === product.id);
    const currentQty = existing ? existing.quantity : 0;

    if (currentQty >= maxAllowed) {
      showToast(
        `Já atingiste o limite disponível para ${product.title} (${availableStock} un. em stock).`
      );
      return;
    }

    const targetQty = Math.min(maxAllowed, currentQty + Math.max(1, quantity));
    setCart((prev) => {
      const found = prev.find((item) => item.product.id === product.id);
      if (found) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, product, quantity: targetQty } : item
        );
      }
      return [...prev, { product, quantity: targetQty }];
    });
    showToast(`${product.title} adicionado ao carrinho.`);
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    const currentItem = cart.find((item) => item.product.id === productId);
    if (currentItem && delta > 0) {
      const availableStock = Math.max(0, Math.floor(currentItem.product.stock || 0));
      const maxAllowed =
        currentItem.product.productType === 'digital'
          ? Math.min(5, availableStock)
          : Math.min(20, availableStock);
      if (currentItem.quantity >= maxAllowed) {
        showToast(
          availableStock <= 0
            ? `${currentItem.product.title} está esgotado.`
            : `Stock máximo atingido (${availableStock} un. disponíveis).`
        );
        return;
      }
    }

    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const availableStock = Math.max(0, Math.floor(item.product.stock || 0));
          const maxAllowed =
            item.product.productType === 'digital'
              ? Math.min(5, availableStock)
              : Math.min(20, availableStock);
          const nextQty = delta > 0 ? Math.min(maxAllowed, item.quantity + delta) : item.quantity + delta;
          return { ...item, quantity: nextQty };
        })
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
    if (Math.max(0, Math.floor(product.stock || 0)) <= 0) {
      showToast('Produto esgotado: a afiliação fica restrita até novas unidades ficarem disponíveis.');
      return null;
    }
    if (product.affiliateMode === 'nenhuma') {
      showToast('Este produto não aceita afiliados (venda direta apenas).');
      return null;
    }
    if (product.affiliateMode === 'fechada' && product.sellerId !== user.uid) {
      showToast('Este produto tem afiliação fechada pelo produtor.');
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

  const handleOpenProductDetail = useCallback(
    (product: Product) => {
      setSelectedProduct(product);
      if (user && user.emailVerified && product.status === 'active') {
        setFirestoreProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, clicks: (p.clicks || 0) + 1 } : p))
        );
        setSellerProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, clicks: (p.clicks || 0) + 1 } : p))
        );
        void updateDoc(doc(db, 'products', product.id), {
          clicks: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => {
          // Ignore silent click telemetry failures
        });
      }
    },
    [user]
  );

  const filteredProducts = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    const list = firestoreProducts.filter((item) => {
      if (activeRoute === 'academy' && item.productType !== 'digital') return false;
      if (activeRoute === 'catalog' && selectedCategory !== 'todos' && item.category !== selectedCategory) {
        return false;
      }
      if (activeRoute === 'catalog' && typeFilter !== 'todos' && item.productType !== typeFilter) {
        return false;
      }
      if (queryLower) {
        const hay = `${item.title} ${item.description} ${item.sellerName} ${item.provinceOrigin} ${item.brand || ''} ${item.model || ''} ${item.subcategory || ''} ${item.subcategoryArea || ''}`.toLowerCase();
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
  }, [firestoreProducts, activeRoute, selectedCategory, typeFilter, searchQuery, sortMode]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const adminAuthorized = isAdminUser(user);
  const canSell = adminAuthorized || !marketplaceConfig.adminOnlySelling;

  const navigateTo = (route: AppRoute) => {
    if (route !== 'add-product') {
      setEditingProduct(null);
    }
    setActiveRoute(route);
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBannerAction = (slide: PromoBannerSlide) => {
    if (slide.action === 'affiliates') {
      navigateTo('affiliates');
      return;
    }
    if (slide.action === 'add-product') {
      if (canSell) {
        setEditingProduct(null);
        navigateTo('add-product');
      } else {
        navigateTo('affiliates');
      }
      return;
    }
    if (slide.category) {
      setSelectedCategory(slide.category);
    } else {
      setSelectedCategory('todos');
    }
    setActiveRoute('catalog');
    window.setTimeout(() => {
      document.getElementById('catalogo-grid')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const hasFiltersActive =
    searchQuery.trim().length > 0 || selectedCategory !== 'todos' || typeFilter !== 'todos';

  const isSalesActive =
    activeRoute === 'seller-dashboard' ||
    activeRoute === 'seller-sales' ||
    activeRoute === 'addresses' ||
    activeRoute === 'wallet';
  const isProductsActive = activeRoute === 'my-products' || activeRoute === 'add-product';
  const isPurchasesActive = activeRoute === 'my-purchases' || activeRoute === 'coupons';
  const isAccountActive =
    activeRoute === 'profile' ||
    activeRoute === 'verify-account' ||
    activeRoute === 'promotions';

  return (
    <div className="min-h-[100dvh] w-full flex flex-col bg-[#F5F8FF] text-[#0F1E3D] overflow-x-hidden">
      {/* Top Bar: Royal Blue & Crisp White — Full-width responsive header */}
      <header className="sticky top-0 z-40 bg-[#0B4FD9] text-white border-b border-[#083BA8] shadow-sm w-full">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menu principal"
              className="min-h-[40px] min-w-[40px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-lg border border-white/25 text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigateTo('catalog')}
              className="inline-flex items-center gap-2 font-display text-base sm:text-xl font-bold tracking-tight text-white whitespace-nowrap min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-lg"
            >
              <img
                src={BRAND_LOGO_URL}
                alt="Logótipo AngolaMarket"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg object-cover border border-white/25 shadow-xs shrink-0"
              />
              <span className="truncate">AngolaMarket</span>
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-white/85">
            <button
              type="button"
              onClick={() => navigateTo('catalog')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeRoute === 'catalog' || activeRoute === 'academy'
                  ? 'border-white text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Catálogo
            </button>
            {canSell && (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo('seller-dashboard')}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    isSalesActive
                      ? 'border-white text-white font-semibold'
                      : 'border-transparent hover:text-white'
                  }`}
                >
                  Vendas
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('my-products')}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                    isProductsActive
                      ? 'border-white text-white font-semibold'
                      : 'border-transparent hover:text-white'
                  }`}
                >
                  Produtos
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => navigateTo('affiliates')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeRoute === 'affiliates'
                  ? 'border-white text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Para afiliados
            </button>
            <button
              type="button"
              onClick={() => navigateTo('my-purchases')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                isPurchasesActive
                  ? 'border-white text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              Compras
            </button>
            <button
              type="button"
              onClick={() => navigateTo('profile')}
              className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                isAccountActive
                  ? 'border-white text-white font-semibold'
                  : 'border-transparent hover:text-white'
              }`}
            >
              {authReady && user && (profile?.avatarUrl || user.photoURL) && (
                <ResolvedImage
                  src={profile?.avatarUrl || user.photoURL || ''}
                  fallbackSrc={user.photoURL || ''}
                  alt="Foto de perfil"
                  className="w-6 h-6 rounded-full object-cover border border-white/40 shrink-0"
                />
              )}
              <span>
                {authReady && user
                  ? (profile?.displayName || user.displayName || 'Perfil').split(' ')[0]
                  : 'Perfil'}
              </span>
            </button>
            {adminAuthorized && (
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeRoute === 'admin'
                    ? 'border-white text-white font-semibold'
                    : 'border-transparent hover:text-white'
                }`}
              >
                Admin
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {authReady && user && (
              <button
                type="button"
                onClick={() => navigateTo('profile')}
                aria-label="Abrir meu perfil"
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-white/25 hover:bg-white/15 transition-colors cursor-pointer overflow-hidden shrink-0"
              >
                {profile?.avatarUrl || user.photoURL ? (
                  <ResolvedImage
                    src={profile?.avatarUrl || user.photoURL || ''}
                    fallbackSrc={user.photoURL || ''}
                    alt="Foto de perfil"
                    className="w-7 h-7 rounded-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-bold text-white">
                    {(profile?.displayName || user.displayName || 'P').slice(0, 1).toUpperCase()}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg bg-white text-[#0B4FD9] text-xs font-semibold hover:bg-[#EFF4FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] shadow-xs"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">Carrinho ({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* Explicit Regional Delivery & Optional COD Notice Bar */}
        <div className="bg-[#0B2252] text-white border-b border-[#163470]">
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-2 flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-4 text-center sm:text-left text-[11px] sm:text-xs">
            <span className="font-medium">
              <strong className="text-[#93C5FD]">Atenção às Entregas:</strong> De momento só
              fazemos entregas nas províncias de <strong>Luanda</strong> e{' '}
              <strong>Icolo e Bengo</strong>.
            </span>
            <span className="text-white/90">
              Paga apenas no acto da entrega se quiseres (Cash on Delivery)
            </span>
          </div>
        </div>

        {(activeRoute === 'catalog' || activeRoute === 'academy') && (
          <>
            {activeRoute === 'catalog' ? (
              <section className="bg-white border-b border-[#D9E2F3]">
                <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-10 lg:py-12">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-stretch">
                    <div className="lg:col-span-5 flex flex-col justify-center space-y-4 sm:space-y-5">
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
                        Entregas em Luanda e Icolo e Bengo · Paga na Entrega se Quiseres
                      </div>
                      <h1 className="font-display text-2xl sm:text-4xl lg:text-[42px] font-bold text-[#0F1E3D] leading-[1.12] tracking-tight [text-wrap:balance]">
                        Compra online e paga só no acto da entrega se quiseres.
                      </h1>
                      <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-xl">
                        De momento realizamos entregas exclusivamente nas províncias de{' '}
                        <strong className="text-[#0F1E3D]">Luanda e Icolo e Bengo</strong>. Escolhe
                        pagar apenas no acto da entrega em dinheiro/TPA ou antecipa por Multicaixa
                        Express, PayPay e Referência.
                      </p>
                      <div className="pt-1 flex flex-wrap items-center gap-3 sm:gap-4">
                        <a
                          href="#catalogo-grid"
                          className="inline-flex items-center gap-2 px-5 sm:px-6 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors whitespace-nowrap min-h-[44px]"
                        >
                          <span>Explorar Produtos</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </a>
                        {canSell && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(null);
                              navigateTo('add-product');
                            }}
                            className="text-sm font-semibold text-[#0F1E3D] hover:text-[#0B4FD9] transition-colors whitespace-nowrap cursor-pointer py-2"
                          >
                            Cadastrar Produto →
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-7">
                      <HeroBannerCarousel onSlideAction={handleBannerAction} />
                    </div>
                  </div>

                  <div className="mt-8 sm:mt-10 pt-6 sm:pt-8 border-t border-[#D9E2F3] grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                    <div>
                      <div className="text-xs sm:text-sm font-semibold text-[#0F1E3D]">
                        Luanda e Icolo e Bengo
                      </div>
                      <div className="text-[11px] sm:text-xs text-[#475569] mt-1">
                        De momento entregamos exclusivamente em Luanda e Icolo e Bengo (24–48h)
                      </div>
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-semibold text-[#0F1E3D]">
                        Paga no Acto da Entrega se Quiseres
                      </div>
                      <div className="text-[11px] sm:text-xs text-[#475569] mt-1">
                        Cash on Delivery opcional: paga só ao receber o produto em mãos
                      </div>
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-semibold text-[#0F1E3D]">
                        Multicaixa Express & PayPay
                      </div>
                      <div className="text-[11px] sm:text-xs text-[#475569] mt-1">
                        Pagamentos digitais locais e Referência EMIS também disponíveis
                      </div>
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-semibold text-[#0F1E3D]">
                        {canSell ? 'Vendedores & Afiliados' : 'Loja Oficial & Afiliados'}
                      </div>
                      <div className="text-[11px] sm:text-xs text-[#475569] mt-1">
                        {canSell
                          ? 'Publica produtos ou ganha até 60% por venda em Kwanzas'
                          : 'Produtos selecionados pela loja oficial com comissões de afiliado'}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <section className="bg-[#0B2252] text-white border-b border-[#163470]">
                <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-10 sm:py-12 flex flex-col md:flex-row md:items-end justify-between gap-6">
                  <div className="space-y-3 max-w-2xl">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#60A5FA]">
                      AngolaMarket Academy · Produtos Digitais
                    </div>
                    <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight [text-wrap:balance]">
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

            <section id="catalogo-grid" className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-5 sm:space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
                <div className="relative flex-1 lg:max-w-md">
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

                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                  {activeRoute === 'catalog' && (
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

              {activeRoute === 'catalog' && (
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
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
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
                <div className="bg-white border border-[#D9E2F3] rounded-xl p-8 sm:p-12 text-center space-y-4">
                  <PackagePlus className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.5} />
                  <h2 className="font-display text-xl font-bold text-[#0F1E3D]">
                    {hasFiltersActive
                      ? 'Nenhum artigo corresponde aos filtros'
                      : 'Catálogo pronto para receber produtos reais'}
                  </h2>
                  <p className="text-sm text-[#475569] max-w-md mx-auto">
                    {hasFiltersActive
                      ? 'Limpa os filtros para visualizar todos os artigos disponíveis no AngolaMarket.'
                      : canSell
                        ? 'Ainda não existem produtos publicados. Abre o menu em Produtos → Cadastrar produtos para publicar o primeiro artigo.'
                        : 'Ainda não existem produtos publicados pela loja oficial AngolaMarket. Volta em breve!'}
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
                  ) : canSell ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(null);
                        navigateTo('add-product');
                      }}
                      className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
                    >
                      Cadastrar Primeiro Produto
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelect={handleOpenProductDetail}
                      onQuickAdd={(p) => handleAddToCart(p, 1)}
                    />
                  ))}
                </div>
              )}
            </section>

            <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-10">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                {canSell ? (
                  <div className="bg-white border border-[#D9E2F3] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
                        Para Empreendedores e Lojas
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] mt-2">
                        Vende os teus produtos sem criar loja do zero
                      </h2>
                      <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                        Publica artigos físicos ou digitais, aceita Multicaixa Express e acompanha as
                        tuas vendas, endereços e saques no painel do vendedor.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('seller-dashboard')}
                      className="self-start px-5 py-2.5 rounded-lg bg-[#0B2252] text-white text-xs font-semibold hover:bg-[#0B4FD9] transition-colors cursor-pointer"
                    >
                      Abrir Painel do Vendedor
                    </button>
                  </div>
                ) : (
                  <div className="bg-white border border-[#D9E2F3] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
                        Entregas em Luanda e Icolo e Bengo
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0F1E3D] mt-2">
                        Escolhe entrega até à paragem ou até à tua casa
                      </h2>
                      <p className="text-sm text-[#475569] mt-2 leading-relaxed">
                        Compra com confiança diretamente da loja oficial AngolaMarket, seleciona o
                        teu bairro no checkout e paga apenas no acto da entrega se preferires.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('my-purchases')}
                      className="self-start px-5 py-2.5 rounded-lg bg-[#0B2252] text-white text-xs font-semibold hover:bg-[#0B4FD9] transition-colors cursor-pointer"
                    >
                      Acompanhar Minhas Compras
                    </button>
                  </div>
                )}

                <div className="bg-[#0B4FD9] text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-sm">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#BFDBFE]">
                      Para Afiliados AngolaMarket
                    </div>
                    <h2 className="font-display text-xl sm:text-2xl font-bold mt-2">
                      Ganha comissões a recomendar produtos
                    </h2>
                    <p className="text-sm text-white/85 mt-2 leading-relaxed">
                      Explora a vitrine exclusiva para afiliados, escolhe produtos com comissões até
                      60% e recebe diretamente no teu IBAN angolano.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('affiliates')}
                    className="self-start px-5 py-2.5 rounded-lg bg-white text-[#0B4FD9] text-xs font-semibold hover:bg-[#EFF4FF] transition-colors cursor-pointer"
                  >
                    Abrir Vitrine de Afiliados
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {activeRoute === 'seller-dashboard' && (
          <SalesWorkspace
            mode="dashboard"
            user={user}
            canSell={canSell}
            sellerProducts={sellerProducts}
            sellerOrders={sellerOrders}
            abandonedCheckouts={abandonedCheckouts}
            affiliateLinks={affiliateLinks}
            wallet={wallet}
            withdrawals={withdrawals}
            addresses={addresses}
            onRequireAuth={handleSignIn}
            onNavigate={navigateTo}
            onRefreshSales={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onRefreshAddresses={async () => {
              if (user) await loadUserWorkspace(user);
            }}
          />
        )}

        {activeRoute === 'seller-sales' && (
          <SalesWorkspace
            mode="sales"
            user={user}
            canSell={canSell}
            sellerProducts={sellerProducts}
            sellerOrders={sellerOrders}
            wallet={wallet}
            withdrawals={withdrawals}
            addresses={addresses}
            onRequireAuth={handleSignIn}
            onNavigate={navigateTo}
            onRefreshSales={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onRefreshAddresses={async () => {
              if (user) await loadUserWorkspace(user);
            }}
          />
        )}

        {activeRoute === 'addresses' && (
          <SalesWorkspace
            mode="addresses"
            user={user}
            sellerProducts={sellerProducts}
            sellerOrders={sellerOrders}
            wallet={wallet}
            withdrawals={withdrawals}
            addresses={addresses}
            onRequireAuth={handleSignIn}
            onNavigate={navigateTo}
            onRefreshSales={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onRefreshAddresses={async () => {
              if (user) await loadUserWorkspace(user);
            }}
          />
        )}

        {activeRoute === 'wallet' && (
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

        {activeRoute === 'my-products' && (
          <SellerStudio
            mode="list"
            user={user}
            canSell={canSell}
            sellerProducts={sellerProducts}
            addresses={addresses}
            onEditProduct={(product) => {
              setEditingProduct(product);
              setActiveRoute('add-product');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGoToForm={() => {
              setEditingProduct(null);
              navigateTo('add-product');
            }}
            onGoToCatalog={() => navigateTo('catalog')}
            onRequireAuth={handleSignIn}
            onRefreshProducts={async () => {
              await loadPublicProducts();
              if (user) await loadUserWorkspace(user);
            }}
          />
        )}

        {activeRoute === 'add-product' && (
          <SellerStudio
            mode="form"
            user={user}
            canSell={canSell}
            sellerProducts={sellerProducts}
            addresses={addresses}
            editingProduct={editingProduct}
            onCancelEdit={() => setEditingProduct(null)}
            onGoToList={() => {
              setEditingProduct(null);
              navigateTo('my-products');
            }}
            onGoToCatalog={() => navigateTo('catalog')}
            onRequireAuth={handleSignIn}
            onRefreshProducts={async () => {
              await loadPublicProducts();
              if (user) await loadUserWorkspace(user);
            }}
          />
        )}

        {activeRoute === 'affiliates' && (
          <AffiliateHub
            user={user}
            canSell={canSell}
            affiliateCode={activeAffiliateCode}
            products={firestoreProducts}
            links={affiliateLinks}
            onRequireAuth={handleSignIn}
            onCreateLink={handleCreateAffiliateLink}
            onSimulateClick={handleSimulateClick}
            onDeleteLink={handleDeleteAffiliateLink}
            onSelectProduct={handleOpenProductDetail}
            onOpenSeller={() => {
              setEditingProduct(null);
              navigateTo('add-product');
            }}
          />
        )}

        {activeRoute === 'my-purchases' && (
          <PurchasesAndCouponsView
            mode="purchases"
            user={user}
            orders={orders}
            coupons={coupons}
            onSignIn={handleSignIn}
            onOrderCancelled={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onApplyCouponToCart={(code) => {
              setPendingCouponCode(code);
              setCartOpen(true);
            }}
            onGoToCatalog={() => navigateTo('catalog')}
          />
        )}

        {activeRoute === 'coupons' && (
          <PurchasesAndCouponsView
            mode="coupons"
            user={user}
            orders={orders}
            coupons={coupons}
            onSignIn={handleSignIn}
            onOrderCancelled={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onApplyCouponToCart={(code) => {
              setPendingCouponCode(code);
              setCartOpen(true);
            }}
            onGoToCatalog={() => navigateTo('catalog')}
          />
        )}

        {activeRoute === 'profile' && (
          <AccountSettingsView
            mode="profile"
            user={user}
            profile={profile}
            privateInfo={privateInfo}
            verification={verification}
            orders={orders}
            sellerProducts={sellerProducts}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onRefreshAccount={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onNavigate={navigateTo}
          />
        )}

        {activeRoute === 'verify-account' && (
          <AccountSettingsView
            mode="verify"
            user={user}
            profile={profile}
            privateInfo={privateInfo}
            verification={verification}
            orders={orders}
            sellerProducts={sellerProducts}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onRefreshAccount={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onNavigate={navigateTo}
          />
        )}

        {activeRoute === 'promotions' && (
          <AccountSettingsView
            mode="promotions"
            user={user}
            profile={profile}
            privateInfo={privateInfo}
            verification={verification}
            orders={orders}
            sellerProducts={sellerProducts}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onRefreshAccount={async () => {
              if (user) await loadUserWorkspace(user);
            }}
            onNavigate={navigateTo}
          />
        )}

        {activeRoute === 'admin' && (
          <AdminPanel
            user={user}
            onRequireAuth={handleSignIn}
            onCatalogMutated={loadPublicProducts}
            onPaymentConfigUpdated={loadPaymentConfig}
            onMarketplaceConfigUpdated={loadMarketplaceConfig}
            onDeliveryZonesUpdated={loadDeliveryZones}
            onTestValuesReset={async () => {
              if (user) await loadUserWorkspace(user);
            }}
          />
        )}
      </main>

      <footer className="bg-white border-t border-[#D9E2F3] mt-10 w-full">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-[#475569]">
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
              De momento entregamos exclusivamente em Luanda e Icolo e Bengo · Paga apenas no
              acto da entrega se quiseres (Cash on Delivery)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 sm:gap-6 font-medium">
            <button
              type="button"
              onClick={() => navigateTo('catalog')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              Loja
            </button>
            {canSell && (
              <>
                <button
                  type="button"
                  onClick={() => navigateTo('seller-dashboard')}
                  className="hover:text-[#0B4FD9] cursor-pointer"
                >
                  Vendas
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('my-products')}
                  className="hover:text-[#0B4FD9] cursor-pointer"
                >
                  Produtos
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => navigateTo('affiliates')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              Para afiliados
            </button>
            <button
              type="button"
              onClick={() => navigateTo('my-purchases')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              Compras
            </button>
            <button
              type="button"
              onClick={() => navigateTo('wallet')}
              className="hover:text-[#0B4FD9] cursor-pointer"
            >
              Transações (saques)
            </button>
          </div>
          <div>© 2026 AngolaMarket · Luanda, Angola</div>
        </div>
      </footer>

      <NavigationDrawer
        open={drawerOpen}
        activeRoute={activeRoute}
        user={user}
        profile={profile}
        adminAuthorized={adminAuthorized}
        canSell={canSell}
        logoUrl={BRAND_LOGO_URL}
        onClose={() => setDrawerOpen(false)}
        onNavigate={navigateTo}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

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
        coupons={coupons}
        paymentConfig={paymentConfig}
        deliveryZones={deliveryZones}
        adminUid={marketplaceConfig.adminUid || (adminAuthorized ? user?.uid : undefined)}
        initialReferralCode={referralCodeParam}
        initialCouponCode={pendingCouponCode}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onRequireAuth={handleSignIn}
        onRefreshProducts={loadPublicProducts}
        onOrderCreated={(newOrder) => {
          setOrders((prev) => [newOrder, ...prev]);
          void loadPublicProducts();
          if (user) {
            loadUserWorkspace(user);
          }
        }}
        onAbandonedCheckout={() => {
          if (user) {
            void loadUserWorkspace(user);
          }
        }}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 px-4 py-3 rounded-lg bg-[#0B2252] text-white text-xs font-semibold shadow-lg border border-white/15 text-center sm:text-left"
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
