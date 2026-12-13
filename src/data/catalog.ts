import type { ProductCategory } from '../types';

export const HERO_IMAGE_URL = '/src/assets/images/banner_showcase_angola_clean_1797120855015.jpg';

export interface PromoBannerSlide {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  imageUrl: string;
  action: 'catalog' | 'affiliates' | 'add-product';
  category?: ProductCategory;
}

export const PROMO_BANNERS: PromoBannerSlide[] = [
  {
    id: 'luanda-icolo-delivery',
    kicker: 'Entregas Exclusivas · Luanda e Icolo e Bengo',
    title: 'Entregas de Momento Apenas em Luanda e Icolo e Bengo',
    subtitle:
      'De momento realizamos entregas exclusivamente nas províncias de Luanda e Icolo e Bengo, com envio rápido ao domicílio.',
    ctaLabel: 'Ver Produtos Disponíveis',
    imageUrl: '/src/assets/images/banner_delivery_angola_hero_1797120855503.jpg',
    action: 'catalog',
  },
  {
    id: 'pay-on-delivery',
    kicker: 'Cash on Delivery · Compra Sem Risco',
    title: 'Paga Apenas no Acto da Entrega se Quiseres',
    subtitle:
      'Não precisas pagar antes de receber: escolhe Pagamento na Entrega no checkout e liquida em dinheiro ou TPA móvel em Luanda e Icolo e Bengo.',
    ctaLabel: 'Explorar e Comprar',
    imageUrl: '/src/assets/images/banner_cash_on_delivery_1797120111033.jpg',
    action: 'catalog',
  },
  {
    id: 'electronics-home',
    kicker: 'Electrónicos & Electrodomésticos',
    title: 'Tecnologia e Casa com Entrega em Luanda e Icolo e Bengo',
    subtitle:
      'Telemóveis, áudio, cozinha e acessórios selecionados com garantia e opção de pagar apenas no acto da entrega.',
    ctaLabel: 'Ver Electrónicos',
    imageUrl: '/src/assets/images/banner_electronics_promo_1797120110213.jpg',
    action: 'catalog',
    category: 'eletronicos',
  },
  {
    id: 'marketplace-affiliates',
    kicker: 'Rede AngolaMarket',
    title: 'Vende ou Ganha Comissões até 60% em Kwanzas',
    subtitle:
      'Cadastra os teus produtos ou promove artigos da vitrine de afiliados com entregas em Luanda e Icolo e Bengo.',
    ctaLabel: 'Abrir Vitrine de Afiliados',
    imageUrl: '/src/assets/images/banner_showcase_angola_clean_1797120855015.jpg',
    action: 'affiliates',
  },
];
