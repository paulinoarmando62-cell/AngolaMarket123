import type { Timestamp } from 'firebase/firestore';

export type ProductCategory =
  | 'eletronicos'
  | 'eletrodomesticos'
  | 'moda'
  | 'beleza'
  | 'casa'
  | 'cursos_digitais';

export type ProductType = 'fisico' | 'digital';

export type PaymentMethod =
  | 'multicaixa_express'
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

export const VALIDATION_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  titleMin: 3,
  titleMax: 120,
  descriptionMin: 10,
  descriptionMax: 1600,
  priceMax: 50000000,
  commissionMin: 1,
  commissionMax: 60,
  stockMax: 100000,
  sellerNameMin: 2,
  sellerNameMax: 80,
  provinceMax: 60,
  addressMax: 240,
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
  productType: ProductType;
  priceAoa: number;
  compareAtPriceAoa?: number;
  commissionRate: number;
  stock: number;
  sellerId: string;
  sellerName: string;
  provinceOrigin: string;
  imageUrl?: string;
  imageUrls?: string[];
  svgVariant?: string;
  featured?: boolean;
  status: 'active' | 'paused';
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
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  paymentReference?: string;
  status: OrderStatus;
  subtotalAoa: number;
  shippingAoa: number;
  discountAoa?: number;
  couponCode?: string;
  totalAoa: number;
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
  totalWithdrawnAoa: number;
  updatedAt?: Timestamp;
}

export interface WithdrawalRecord {
  id: string;
  uid: string;
  userName: string;
  amountAoa: number;
  method: WithdrawalMethod;
  destination: string;
  status: WithdrawalStatus;
  note?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
