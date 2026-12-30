import type { Timestamp } from 'firebase/firestore';

export type ProductCategory =
  | 'eletronicos'
  | 'eletrodomesticos'
  | 'moda'
  | 'beleza'
  | 'casa'
  | 'cursos_digitais'
  | 'acessorios_veiculos'
  | 'agro'
  | 'alimentos_bebidas'
  | 'animais'
  | 'antiguidades'
  | 'bebes_criancas'
  | 'construcao_ferramentas'
  | 'desporto_lazer'
  | 'imoveis'
  | 'industria_escritorio'
  | 'jogos_brinquedos'
  | 'livros_papelaria'
  | 'saude_bem_estar'
  | 'servicos';

export type ProductType = 'fisico' | 'digital';

export type ProductCondition = 'novo' | 'seminovo' | 'usado' | 'recondicionado';

export type AffiliateMode = 'aberta' | 'fechada' | 'nenhuma';

export type PaymentMethod =
  | 'multicaixa_express'
  | 'transferencia'
  | 'paypay'
  | 'referencia'
  | 'entrega';

export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type UserRole = 'buyer' | 'seller' | 'affiliate';

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export type DeliveryTier = 'paragem' | 'casa';

export type DeliveryDay =
  | 'segunda'
  | 'terca'
  | 'quarta'
  | 'quinta'
  | 'sexta'
  | 'sabado'
  | 'domingo';

export type DeliveryProvince = 'Luanda' | 'Icolo e Bengo';

export const VALIDATION_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  titleMin: 3,
  titleMax: 120,
  descriptionMin: 10,
  descriptionMax: 1600,
  priceMax: 50000000,
  commissionMin: 0,
  commissionMax: 60,
  stockMax: 100000,
  sellerNameMin: 2,
  sellerNameMax: 80,
  provinceMax: 60,
  addressMax: 240,
  originAddressMax: 240,
  brandMax: 60,
  modelMax: 60,
  variantMax: 60,
  maxVariants: 10,
  weightMaxKg: 10000,
  phoneMin: 6,
  phoneMax: 30,
  ibanMax: 40,
  affiliateCodeMin: 4,
  affiliateCodeMax: 32,
  reviewCommentMin: 5,
  reviewCommentMax: 600,
} as const;

export interface Product {
  id: string;
  title: string;
  description: string;
  category: ProductCategory;
  subcategory?: string;
  subcategoryArea?: string;
  productType: ProductType;
  affiliateMode?: AffiliateMode;
  priceAoa: number;
  compareAtPriceAoa?: number;
  commissionRate: number;
  platformFeeRate?: number;
  stock: number;
  sellerId: string;
  sellerName: string;
  provinceOrigin: string;
  originAddress?: string;
  brand?: string;
  model?: string;
  variants?: string[];
  condition?: ProductCondition;
  weightKg?: number;
  imageUrl?: string;
  imageUrls?: string[];
  svgVariant?: string;
  featured?: boolean;
  status: 'active' | 'paused';
  clicks?: number;
  isBundled?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ProductReview {
  id: string;
  productId: string;
  authorId: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  affiliateCode: string;
  storeName?: string;
  avatarUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  province?: string;
  address?: string;
  iban?: string;
  promoAlerts?: boolean;
  newsUpdates?: boolean;
  orderAlerts?: boolean;
  affiliateTips?: boolean;
  updatedAt?: Timestamp;
}

export interface UserAddress {
  id: string;
  uid: string;
  label: string;
  recipientName: string;
  phone: string;
  province: string;
  address: string;
  isDefault: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AccountVerificationRecord {
  uid: string;
  displayName: string;
  accountType: 'particular' | 'empresa';
  documentNumber: string;
  phone: string;
  province: string;
  documentPhotoUrl?: string;
  status: VerificationStatus;
  reviewNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CouponRecord {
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderRecord {
  id: string;
  orderCode: string;
  buyerId: string;
  sellerIds?: string[];
  buyerName: string;
  buyerPhone: string;
  province: string;
  deliveryMunicipality?: string;
  deliveryNeighborhood?: string;
  deliveryTier?: DeliveryTier;
  deliveryDay?: DeliveryDay;
  deliveryDate?: string;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  status: OrderStatus;
  subtotalAoa: number;
  shippingAoa: number;
  discountAoa?: number;
  couponCode?: string;
  totalAoa: number;
  platformFeeAoa?: number;
  sellerNetAoa?: number;
  walletSettled?: boolean;
  itemsCount: number;
  affiliateCode?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  buyerId: string;
  sellerId?: string;
  productId: string;
  title: string;
  productType: ProductType;
  unitPriceAoa: number;
  quantity: number;
  lineTotalAoa: number;
}

export interface AffiliateLinkRecord {
  id: string;
  affiliateUid: string;
  affiliateCode: string;
  productId: string;
  productTitle: string;
  priceAoa: number;
  commissionRate: number;
  clicks: number;
  conversions: number;
  earningsAoa: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type WithdrawalMethod = 'iban' | 'multicaixa_express' | 'paypay';

export type WithdrawalStatus = 'pending' | 'approved' | 'paid' | 'cancelled';

export interface WalletRecord {
  uid: string;
  sellerBalanceAoa: number;
  affiliateBalanceAoa: number;
  platformFeesAoa?: number;
  totalWithdrawnAoa: number;
  updatedAt?: Timestamp;
}

export interface WithdrawalRecord {
  id: string;
  uid: string;
  userName: string;
  amountAoa: number;
  feeAoa?: number;
  netAmountAoa?: number;
  method: WithdrawalMethod;
  destination: string;
  status: WithdrawalStatus;
  note?: string;
  feeSettled?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AbandonedCheckoutRecord {
  id: string;
  buyerId: string;
  sellerIds: string[];
  itemsCount: number;
  subtotalAoa: number;
  productSummary: string;
  status: 'abandoned' | 'recovered';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlatformPaymentConfig {
  iban: string;
  ibanHolder?: string;
  multicaixaExpressNumber: string;
  referenceEntity: string;
  referenceCode: string;
  updatedAt?: Timestamp;
}

export interface PlatformMarketplaceConfig {
  adminOnlySelling: boolean;
  adminUid?: string;
  updatedAt?: Timestamp;
}

export interface DeliveryZone {
  id: string;
  province: DeliveryProvince;
  municipality: string;
  neighborhood: string;
  stopFeeAoa: number;
  homeFeeAoa: number;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

