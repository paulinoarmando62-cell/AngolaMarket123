import type {
  OrderStatus,
  PaymentMethod,
  ProductCategory,
  WithdrawalMethod,
  WithdrawalStatus,
} from '../types';

export function formatAoa(amount: number): string {
  return (
    new Intl.NumberFormat('pt-AO', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.round(amount)) + ' Kz'
  );
}

export const CATEGORY_LABELS: Record<ProductCategory | 'todos', string> = {
  todos: 'Todos os Artigos',
  eletronicos: 'Electrónicos',
  eletrodomesticos: 'Electrodomésticos',
  moda: 'Moda & Calçado',
  beleza: 'Beleza & Cuidado',
  casa: 'Casa & Cozinha',
  cursos_digitais: 'AngolaMarket Academy',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, { name: string; subtitle: string }> = {
  multicaixa_express: {
    name: 'Multicaixa Express',
    subtitle: 'Confirmação imediata no telemóvel via MCX Express',
  },
  paypay: {
    name: 'PayPay AO',
    subtitle: 'Pagamento rápido com carteira digital PayPay',
  },
  referencia: {
    name: 'Pagamento por Referência',
    subtitle: 'Entidade 00412 · Válido em qualquer ATM ou Internet Banking',
  },
  entrega: {
    name: 'Pagamento na Entrega',
    subtitle: 'TPA móvel ou numerário à receção (Luanda e Benguela)',
  },
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, { label: string; tone: string }> = {
  pending: { label: 'Aguarda Pagamento', tone: 'text-amber-800 bg-amber-50 border-amber-200' },
  paid: { label: 'Pagamento Confirmado', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  preparing: { label: 'Em Preparação', tone: 'text-sky-800 bg-sky-50 border-sky-200' },
  shipped: { label: 'Em Rota de Entrega', tone: 'text-indigo-800 bg-indigo-50 border-indigo-200' },
  delivered: { label: 'Entregue', tone: 'text-emerald-900 bg-emerald-100 border-emerald-300' },
  cancelled: { label: 'Cancelado', tone: 'text-rose-800 bg-rose-50 border-rose-200' },
};

export const WITHDRAWAL_METHOD_LABELS: Record<WithdrawalMethod, string> = {
  iban: 'Transferência Bancária (IBAN)',
  multicaixa_express: 'Multicaixa Express',
  paypay: 'PayPay AO',
};

export const WITHDRAWAL_STATUS_LABELS: Record<WithdrawalStatus, { label: string; tone: string }> = {
  pending: { label: 'Pendente', tone: 'text-amber-800 bg-amber-50 border-amber-200' },
  approved: { label: 'Aprovado', tone: 'text-sky-800 bg-sky-50 border-sky-200' },
  paid: { label: 'Pago', tone: 'text-emerald-900 bg-emerald-100 border-emerald-300' },
  cancelled: { label: 'Cancelado', tone: 'text-rose-800 bg-rose-50 border-rose-200' },
};

export const ANGOLA_PROVINCES = [
  'Luanda',
  'Benguela',
  'Huambo',
  'Huíla',
  'Cabinda',
  'Namibe',
  'Cuanza Sul',
  'Malanje',
  'Uíge',
  'Zaire',
  'Bengo',
  'Bié',
  'Cunene',
  'Lunda Sul',
  'Lunda Norte',
  'Moxico',
  'Cuando Cubango',
  'Cuanza Norte',
] as const;

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

export function generateAffiliateCode(displayName: string, uid: string): string {
  const cleanName = displayName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
  return `KIK${cleanName || 'USER'}${suffix || '2026'}`.slice(0, 16);
}

export interface CouponCandidate {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAoa: number;
  active: boolean;
  expiresLabel?: string;
  isStarter?: boolean;
}

export const STARTER_COUPONS: CouponCandidate[] = [
  {
    id: 'starter_bemvindo10',
    code: 'BEMVINDO10',
    title: '10% de Desconto de Boas-Vindas',
    description: 'Válido em compras a partir de 20.000 Kz em qualquer categoria.',
    discountType: 'percent',
    discountValue: 10,
    minOrderAoa: 20000,
    active: true,
    expiresLabel: 'Válido na primeira ou próxima compra',
    isStarter: true,
  },
  {
    id: 'starter_luanda2500',
    code: 'LUANDA2500',
    title: '2.500 Kz de Desconto Direto',
    description: 'Desconto imediato de 2.500 Kz no valor total em compras desde 15.000 Kz.',
    discountType: 'fixed',
    discountValue: 2500,
    minOrderAoa: 15000,
    active: true,
    expiresLabel: 'Campanha AngolaMarket 2026',
    isStarter: true,
  },
];

export function calculateCouponDiscount(coupon: CouponCandidate, subtotalAoa: number): number {
  if (!coupon.active || subtotalAoa < coupon.minOrderAoa) {
    return 0;
  }
  if (coupon.discountType === 'percent') {
    return Math.min(subtotalAoa, Math.round((subtotalAoa * coupon.discountValue) / 100));
  }
  return Math.min(subtotalAoa, Math.round(coupon.discountValue));
}

