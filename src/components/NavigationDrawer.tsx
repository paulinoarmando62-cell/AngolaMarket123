import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  BadgeCheck,
  BellRing,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Package,
  PackagePlus,
  Receipt,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Store,
  TicketPercent,
  UserCircle,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types';
import { ResolvedImage } from './ResolvedImage';

export type AppRoute =
  | 'catalog'
  | 'academy'
  | 'seller-dashboard'
  | 'seller-sales'
  | 'addresses'
  | 'wallet'
  | 'my-products'
  | 'add-product'
  | 'affiliates'
  | 'my-purchases'
  | 'coupons'
  | 'profile'
  | 'verify-account'
  | 'promotions'
  | 'admin';

interface NavigationDrawerProps {
  open: boolean;
  activeRoute: AppRoute;
  user: User | null;
  profile: UserProfile | null;
  adminAuthorized: boolean;
  canSell?: boolean;
  logoUrl: string;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

type SectionKey = 'vendas' | 'produtos' | 'compras' | 'definicoes';

export function NavigationDrawer({
  open,
  activeRoute,
  user,
  profile,
  adminAuthorized,
  canSell = true,
  logoUrl,
  onClose,
  onNavigate,
  onSignIn,
  onSignOut,
}: NavigationDrawerProps) {
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    vendas: true,
    produtos: true,
    compras: true,
    definicoes: false,
  });

  if (!open) return null;

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleGo = (route: AppRoute) => {
    onNavigate(route);
    onClose();
  };

  const subItemClass = (route: AppRoute) =>
    `w-full flex items-center gap-3 pl-9 pr-4 py-3 text-left text-sm transition-colors cursor-pointer min-h-[44px] rounded-lg ${
      activeRoute === route
        ? 'bg-[#EFF4FF] text-[#0B4FD9] font-semibold'
        : 'text-[#334155] hover:bg-[#F5F8FF] hover:text-[#0B4FD9]'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex bg-[#0B2252]/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Menu principal AngolaMarket"
    >
      <div className="w-full md:w-[360px] h-[100dvh] bg-white flex flex-col shadow-2xl border-r border-[#D9E2F3]">
        {/* Top Drawer Header */}
        <div className="px-4 py-3.5 bg-[#0B4FD9] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ResolvedImage
              src={user ? profile?.avatarUrl || user.photoURL || logoUrl : logoUrl}
              fallbackSrc={user?.photoURL || logoUrl}
              alt={user ? profile?.displayName || 'Foto de perfil' : 'AngolaMarket'}
              className={`w-9 h-9 object-cover border border-white/30 shrink-0 ${
                user && (profile?.avatarUrl || user.photoURL) ? 'rounded-full' : 'rounded-lg'
              }`}
            />
            <div className="min-w-0">
              <div className="font-display text-base font-bold truncate">Menu AngolaMarket</div>
              <div className="text-[11px] text-white/80 truncate">
                {user
                  ? profile?.displayName || user.displayName || user.email
                  : 'Visita a vitrine ou inicia sessão'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar menu"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Menu Hierarchy */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          <button
            type="button"
            onClick={() => handleGo('catalog')}
            className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer min-h-[44px] ${
              activeRoute === 'catalog'
                ? 'bg-[#0B4FD9] text-white'
                : 'bg-[#F5F8FF] text-[#0F1E3D] hover:bg-[#EFF4FF]'
            }`}
          >
            <span className="flex items-center gap-3">
              <Store className="w-4 h-4" aria-hidden="true" />
              <span>Loja / Vitrine Principal</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>

          <div className="h-px bg-[#D9E2F3] my-2" />

          {canSell && (
            <>
              {/* 1. VENDAS */}
              <div className="rounded-xl border border-[#EBF1FC] overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('vendas')}
                  className="w-full flex items-center justify-between px-3.5 py-3 text-sm font-bold text-[#0F1E3D] hover:bg-[#F5F8FF] cursor-pointer min-h-[44px]"
                >
                  <span className="flex items-center gap-3">
                    <LayoutDashboard className="w-4 h-4 text-[#0B4FD9]" aria-hidden="true" />
                    <span>Vendas</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#64748B] transition-transform ${
                      openSections.vendas ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.vendas && (
                  <div className="px-2 pb-2 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleGo('seller-dashboard')}
                      className={subItemClass('seller-dashboard')}
                    >
                      <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Painel do vendedor</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGo('seller-sales')}
                      className={subItemClass('seller-sales')}
                    >
                      <Receipt className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Minhas vendas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGo('addresses')}
                      className={subItemClass('addresses')}
                    >
                      <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Meus endereços</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGo('wallet')}
                      className={subItemClass('wallet')}
                    >
                      <ArrowLeftRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Transações (saques)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 2. PRODUTOS */}
              <div className="rounded-xl border border-[#EBF1FC] overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('produtos')}
                  className="w-full flex items-center justify-between px-3.5 py-3 text-sm font-bold text-[#0F1E3D] hover:bg-[#F5F8FF] cursor-pointer min-h-[44px]"
                >
                  <span className="flex items-center gap-3">
                    <Package className="w-4 h-4 text-[#0B4FD9]" aria-hidden="true" />
                    <span>Produtos</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#64748B] transition-transform ${
                      openSections.produtos ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.produtos && (
                  <div className="px-2 pb-2 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => handleGo('my-products')}
                      className={subItemClass('my-products')}
                    >
                      <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Meus produtos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGo('add-product')}
                      className={subItemClass('add-product')}
                    >
                      <PackagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Cadastrar produtos</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* 3. PARA AFILIADOS */}
          <button
            type="button"
            onClick={() => handleGo('affiliates')}
            className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl border text-left transition-colors cursor-pointer min-h-[48px] ${
              activeRoute === 'affiliates'
                ? 'border-[#0B4FD9] bg-[#EFF4FF] text-[#0B4FD9]'
                : 'border-[#EBF1FC] bg-white text-[#0F1E3D] hover:bg-[#F5F8FF]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Share2 className="w-4 h-4 text-[#0B4FD9] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-sm font-bold">Para afiliados</div>
                <div className="text-[11px] text-[#64748B] truncate">
                  Vitrine de produtos para se afiliar
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#64748B] shrink-0" />
          </button>

          {/* 4. COMPRAS */}
          <div className="rounded-xl border border-[#EBF1FC] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('compras')}
              className="w-full flex items-center justify-between px-3.5 py-3 text-sm font-bold text-[#0F1E3D] hover:bg-[#F5F8FF] cursor-pointer min-h-[44px]"
            >
              <span className="flex items-center gap-3">
                <ShoppingBag className="w-4 h-4 text-[#0B4FD9]" aria-hidden="true" />
                <span>Compras</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#64748B] transition-transform ${
                  openSections.compras ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openSections.compras && (
              <div className="px-2 pb-2 space-y-0.5">
                <button
                  type="button"
                  onClick={() => handleGo('my-purchases')}
                  className={subItemClass('my-purchases')}
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Minhas compras</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGo('coupons')}
                  className={subItemClass('coupons')}
                >
                  <TicketPercent className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Meus cupons</span>
                </button>
              </div>
            )}
          </div>

          {/* 5. PERFIL */}
          <button
            type="button"
            onClick={() => handleGo('profile')}
            className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl border text-sm font-bold transition-colors cursor-pointer min-h-[44px] ${
              activeRoute === 'profile'
                ? 'border-[#0B4FD9] bg-[#EFF4FF] text-[#0B4FD9]'
                : 'border-[#EBF1FC] bg-white text-[#0F1E3D] hover:bg-[#F5F8FF]'
            }`}
          >
            <span className="flex items-center gap-3">
              {user && (profile?.avatarUrl || user.photoURL) ? (
                <ResolvedImage
                  src={profile?.avatarUrl || user.photoURL || ''}
                  fallbackSrc={user.photoURL || ''}
                  alt="Perfil"
                  className="w-5 h-5 rounded-full object-cover border border-[#D9E2F3]"
                />
              ) : (
                <UserCircle className="w-4 h-4 text-[#0B4FD9]" aria-hidden="true" />
              )}
              <span>Perfil</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[#64748B]" />
          </button>

          {/* 6. DEFINIÇÕES DA CONTA */}
          <div className="rounded-xl border border-[#EBF1FC] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('definicoes')}
              className="w-full flex items-center justify-between px-3.5 py-3 text-sm font-bold text-[#0F1E3D] hover:bg-[#F5F8FF] cursor-pointer min-h-[44px]"
            >
              <span className="flex items-center gap-3">
                <Settings className="w-4 h-4 text-[#0B4FD9]" aria-hidden="true" />
                <span>Definições da conta</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#64748B] transition-transform ${
                  openSections.definicoes ? 'rotate-180' : ''
                }`}
              />
            </button>
            {openSections.definicoes && (
              <div className="px-2 pb-2 space-y-0.5">
                <button
                  type="button"
                  onClick={() => handleGo('verify-account')}
                  className={subItemClass('verify-account')}
                >
                  <BadgeCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Verificar minha conta</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGo('promotions')}
                  className={subItemClass('promotions')}
                >
                  <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Promoções e novidades</span>
                </button>
              </div>
            )}
          </div>

          {adminAuthorized && (
            <button
              type="button"
              onClick={() => handleGo('admin')}
              className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl border text-sm font-bold transition-colors cursor-pointer min-h-[44px] ${
                activeRoute === 'admin'
                  ? 'border-[#0B2252] bg-[#0B2252] text-white'
                  : 'border-[#D9E2F3] bg-[#F5F8FF] text-[#0B2252] hover:bg-[#EFF4FF]'
              }`}
            >
              <span className="flex items-center gap-3">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Painel Admin</span>
              </span>
              <ChevronRight className="w-4 h-4 opacity-70" />
            </button>
          )}
        </nav>

        {/* Bottom Auth Action */}
        <div className="p-3 border-t border-[#D9E2F3] bg-[#F5F8FF] shrink-0">
          {user ? (
            <button
              type="button"
              onClick={async () => {
                await onSignOut();
                onClose();
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-rose-200 bg-white text-rose-700 text-sm font-semibold hover:bg-rose-50 transition-colors cursor-pointer min-h-[44px]"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Terminar sessão</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                await onSignIn();
                onClose();
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer min-h-[44px]"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Entrar com Conta Google</span>
            </button>
          )}
        </div>
      </div>

      {/* Clickable backdrop on desktop */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar menu lateral"
        className="hidden md:block flex-1 cursor-pointer"
      />
    </div>
  );
}
