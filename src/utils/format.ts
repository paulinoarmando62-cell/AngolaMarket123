import type {
  AffiliateMode,
  DeliveryDay,
  DeliveryTier,
  OrderStatus,
  PaymentMethod,
  ProductCategory,
  ProductCondition,
  WithdrawalMethod,
  WithdrawalStatus,
} from '../types';

export const PLATFORM_SALE_FEE_RATE = 0.1;
export const MIN_WITHDRAWAL_AOA = 500;
export const WITHDRAWAL_FEE_AOA = 200;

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
  acessorios_veiculos: 'Acessórios para Veículos',
  agro: 'Agro & Agricultura',
  alimentos_bebidas: 'Alimentos e Bebidas',
  animais: 'Animais & Pet Shop',
  antiguidades: 'Antiguidades & Coleções',
  bebes_criancas: 'Bebés & Crianças',
  construcao_ferramentas: 'Construção & Ferramentas',
  desporto_lazer: 'Desporto & Lazer',
  imoveis: 'Imóveis & Alojamento',
  industria_escritorio: 'Indústria & Escritório',
  jogos_brinquedos: 'Jogos & Brinquedos',
  livros_papelaria: 'Livros & Papelaria',
  saude_bem_estar: 'Saúde & Bem-Estar',
  servicos: 'Serviços Profissionais',
};

export interface SubcategoryNode {
  name: string;
  areas: string[];
}

export const PRODUCT_TAXONOMY: Record<ProductCategory, SubcategoryNode[]> = {
  eletronicos: [
    {
      name: 'Telemóveis & Tablets',
      areas: ['Smartphones', 'Tablets', 'Capas e Películas', 'Carregadores e Powerbanks', 'Auriculares Bluetooth'],
    },
    {
      name: 'Informática & Computadores',
      areas: ['Portáteis', 'Desktops & All-in-One', 'Monitores', 'Impressoras & Scanners', 'Redes & Routers', 'Armazenamento SSD/HDD'],
    },
    {
      name: 'TV, Áudio & Vídeo',
      areas: ['Smart TVs', 'Colunas & Soundbars', 'Microfones & Estúdio', 'Projetores', 'Box TV & Streaming'],
    },
    {
      name: 'Fotografia & Drones',
      areas: ['Câmaras Digitais', 'Drones', 'Tripés & Iluminação', 'Lentes & Acessórios'],
    },
  ],
  eletrodomesticos: [
    {
      name: 'Cozinha & Preparação',
      areas: ['Liquidificadores & Batedeiras', 'Fritadeiras Air Fryer', 'Micro-ondas', 'Fogões & Fornos', 'Cafeteiras & Chaleiras'],
    },
    {
      name: 'Refrigeração & Climatização',
      areas: ['Frigoríficos & Arcas', 'Ares Condicionados', 'Ventoinhas', 'Dispensadores de Água'],
    },
    {
      name: 'Lavandaria & Limpeza',
      areas: ['Máquinas de Lavar', 'Ferros de Engomar', 'Aspiradores', 'Máquinas de Costura'],
    },
    {
      name: 'Energia & Proteção',
      areas: ['Estabilizadores & UPS', 'Painéis Solares & Inversores', 'Geradores Portáteis'],
    },
  ],
  moda: [
    {
      name: 'Vestuário Masculino',
      areas: ['Camisas & T-Shirts', 'Calças & Jeans', 'Fatos & Blazers', 'Casacos & Polos', 'Roupa Desportiva'],
    },
    {
      name: 'Vestuário Feminino',
      areas: ['Vestidos', 'Blusas & Tops', 'Calças & Saias', 'Conjuntos & Trajes', 'Moda Africana / Samakaka'],
    },
    {
      name: 'Calçado',
      areas: ['Ténis & Sapatilhas', 'Sapatos Sociais', 'Sandálias & Chinelos', 'Botas'],
    },
    {
      name: 'Malas, Relógios & Acessórios',
      areas: ['Relógios', 'Óculos de Sol', 'Mochilas & Carteiras', 'Joalharia & Bijuteria', 'Cintos & Bonés'],
    },
  ],
  beleza: [
    {
      name: 'Cuidados com o Cabelo',
      areas: ['Fibras & Tónicos Capilares', 'Secadores & Pranchas', 'Champôs & Máscaras', 'Perucas & Extensões'],
    },
    {
      name: 'Perfumaria',
      areas: ['Perfumes Masculinos', 'Perfumes Femininos', 'Body Splash & Desodorizantes'],
    },
    {
      name: 'Maquilhagem & Pele',
      areas: ['Cremes Faciais & Hidratantes', 'Bases & Batons', 'Protetores Solares', 'Kits de Manicure'],
    },
    {
      name: 'Barbearia & Higiene',
      areas: ['Máquinas de Barbear & Cortar', 'Óleos de Barba', 'Higiene Corporal'],
    },
  ],
  casa: [
    {
      name: 'Móveis & Decoração',
      areas: ['Sofás & Poltronas', 'Mesas & Cadeiras', 'Camas & Colchões', 'Quadros & Espelhos', 'Cortinas & Tapetes'],
    },
    {
      name: 'Cozinha & Mesa',
      areas: ['Conjuntos de Panelas', 'Talheres & Loiça', 'Organizadores & Potes', 'Garrafas Térmicas'],
    },
    {
      name: 'Cama, Banho & Iluminação',
      areas: ['Lençóis & Edredões', 'Toalhas de Banho', 'Candeeiros & Fitas LED', 'Organização & Arrumação'],
    },
  ],
  cursos_digitais: [
    {
      name: 'Marketing & Negócios Digitais',
      areas: ['Marketing de Afiliados', 'Vendas pelo WhatsApp & Redes', 'Tráfego Pago (Meta/Google)', 'Gestão de E-commerce'],
    },
    {
      name: 'Tecnologia & Programação',
      areas: ['Desenvolvimento Web', 'Design Gráfico & UI', 'Excel & Análise de Dados', 'Edição de Vídeo'],
    },
    {
      name: 'Finanças & Empreendedorismo',
      areas: ['Finanças Pessoais', 'Contabilidade para PMEs', 'Importação & Logística'],
    },
    {
      name: 'E-books & Templates',
      areas: ['Playbooks em PDF', 'Planilhas Prontas', 'Kits de Artes Editáveis'],
    },
  ],
  acessorios_veiculos: [
    {
      name: 'Pneus, Jantes & Travões',
      areas: ['Pneus Ligeiros & SUV', 'Jantes Especiais', 'Pastilhas & Discos', 'Baterias Automóveis'],
    },
    {
      name: 'Som, Vídeo & Segurança Auto',
      areas: ['Rádios & Multimédia Android', 'Câmaras de Marcha-Atrás & Dashcams', 'Alarmes & Rastreadores GPS'],
    },
    {
      name: 'Motos & Peças',
      areas: ['Capacetes & Luvas', 'Peças para Motorizadas', 'Lubrificantes & Aditivos', 'Tapetes & Capas de Banco'],
    },
  ],
  agro: [
    {
      name: 'Sementes, Adubos & Proteção',
      areas: ['Sementes Hortícolas', 'Fertilizantes & Adubos', 'Fitossanitários'],
    },
    {
      name: 'Equipamentos & Rega',
      areas: ['Sistemas de Gota-a-Gota', 'Motobombas', 'Pulverizadores', 'Ferramentas Agrícolas'],
    },
    {
      name: 'Pecuária & Avicultura',
      areas: ['Rações & Suplementos', 'Bebedouros & Comedouros', 'Incubadoras'],
    },
  ],
  alimentos_bebidas: [
    {
      name: 'Mercearia & Produtos Nacionais',
      areas: ['Café, Mel & Especiarias', 'Cereais & Farinhas', 'Óleos & Conservas'],
    },
    {
      name: 'Bebidas',
      areas: ['Águas & Sumos Naturais', 'Vinhos & Espumantes', 'Cafés & Chás'],
    },
    {
      name: 'Pastelaria & Saudáveis',
      areas: ['Doces & Chocolates', 'Snacks & Frutos Secos', 'Produtos Sem Glúten/Açúcar'],
    },
  ],
  animais: [
    {
      name: 'Cães & Gatos',
      areas: ['Rações Secas & Húmidas', 'Coleiras, Guias & Camas', 'Brinquedos & Higiene Pet'],
    },
    {
      name: 'Aves, Peixes & Pequenos Animais',
      areas: ['Gaiolas & Viveiros', 'Aquários & Filtros', 'Sementes & Suplementos'],
    },
  ],
  antiguidades: [
    {
      name: 'Arte & Artesanato Angolano',
      areas: ['Esculturas em Madeira', 'Pinturas & Telas', 'Peças Culturais'],
    },
    {
      name: 'Colecionáveis & Vintage',
      areas: ['Moedas & Notas Antigas', 'Relógios Vintage', 'Discos de Vinil & Rádios'],
    },
  ],
  bebes_criancas: [
    {
      name: 'Passeio & Segurança',
      areas: ['Carrinhos de Bebé', 'Cadeiras Auto', 'Mochilas Canguru', 'Berços Portáteis'],
    },
    {
      name: 'Alimentação & Higiene Infantil',
      areas: ['Biberões & Esterilizadores', 'Fraldas & Toalhitas', 'Banheiras & Termómetros'],
    },
    {
      name: 'Moda Infantil',
      areas: ['Roupa Recém-Nascido', 'Conjuntos Menino/Menina', 'Calçado Infantil'],
    },
  ],
  construcao_ferramentas: [
    {
      name: 'Ferramentas Elétricas & Manuais',
      areas: ['Berbequins & Rebarbadoras', 'Malas de Ferramentas', 'Máquinas de Solda', 'Níveis a Laser'],
    },
    {
      name: 'Material de Obra & Acabamentos',
      areas: ['Tintas & Vernizes', 'Torneiras & Louça Sanitária', 'Fechaduras & Ferragens'],
    },
    {
      name: 'Material Elétrico & Segurança',
      areas: ['Cabos & Disjuntores', 'Câmaras CCTV', 'Equipamento de Proteção EPI'],
    },
  ],
  desporto_lazer: [
    {
      name: 'Fitness & Musculação',
      areas: ['Halteres & Barras', 'Passadeiras & Bicicletas', 'Tapetes de Yoga & Elásticos'],
    },
    {
      name: 'Futebol, Basquetebol & Lutas',
      areas: ['Bolas & Chuteiras', 'Camisolas Desportivas', 'Luvas de Boxe & Sacos'],
    },
    {
      name: 'Campismo, Praia & Mobilidade',
      areas: ['Tendas & Lanternas', 'Bicicletas & Trotinetes', 'Pranchas & Óculos de Natação'],
    },
  ],
  imoveis: [
    {
      name: 'Venda & Arrendamento Residencial',
      areas: ['Apartamentos', 'Vivendas & Moradias', 'Terrenos Urbanos', 'Quartos & Estúdios'],
    },
    {
      name: 'Espaços Comerciais',
      areas: ['Lojas & Escritórios', 'Armazéns & Galpões'],
    },
  ],
  industria_escritorio: [
    {
      name: 'Mobiliário & Equipamento de Escritório',
      areas: ['Cadeiras Ergonómicas', 'Secretárias', 'Fragmentadoras & Plastificadoras'],
    },
    {
      name: 'Comércio & Restauração',
      areas: ['Balcões & Vitrinas', 'Impressoras Térmicas & POS', 'Balanças Comerciais', 'Embalagens & Sacos'],
    },
  ],
  jogos_brinquedos: [
    {
      name: 'Consolas & Videojogos',
      areas: ['PlayStation & Xbox', 'Comandos & Headsets Gamer', 'Jogos Físicos & Digitais', 'Cadeiras Gamer'],
    },
    {
      name: 'Brinquedos Educativos & Infantis',
      areas: ['Jogos de Tabuleiro', 'Bonecos & Blocos de Montar', 'Carrinhos Telecomandados'],
    },
  ],
  livros_papelaria: [
    {
      name: 'Livros & Manuais',
      areas: ['Literatura & Ficção', 'Negócios & Desenvolvimento', 'Livros Escolares & Universitários'],
    },
    {
      name: 'Material Escolar & Escritório',
      areas: ['Cadernos & Agendas', 'Mochilas Escolares', 'Canetas, Tintas & Calculadoras'],
    },
  ],
  saude_bem_estar: [
    {
      name: 'Monitorização & Aparelhos Médicos',
      areas: ['Medidores de Tensão', 'Termómetros Digitais', 'Oxímetros & Nebulizadores'],
    },
    {
      name: 'Suplementos & Ortopedia',
      areas: ['Vitaminas & Proteínas', 'Corretores Posturais & Joelheiras', 'Massajadores Elétricos'],
    },
  ],
  servicos: [
    {
      name: 'Assistência Técnica & Manutenção',
      areas: ['Reparação de Telemóveis & PCs', 'Instalação de AC & Canalização', 'Eletricista & Energia Solar'],
    },
    {
      name: 'Serviços Digitais & Criativos',
      areas: ['Design & Identidade Visual', 'Criação de Websites & Lojas', 'Fotografia & Eventos'],
    },
    {
      name: 'Transporte & Entregas',
      areas: ['Frete & Mudanças', 'Estafetas em Luanda'],
    },
  ],
};

export const PRODUCT_CONDITION_LABELS: Record<ProductCondition, string> = {
  novo: 'Novo (Lacrado / Sem uso)',
  seminovo: 'Seminovo (Como novo)',
  usado: 'Usado (Em bom estado)',
  recondicionado: 'Recondicionado / Revisto',
};

export const AFFILIATE_MODE_LABELS: Record<
  AffiliateMode,
  { label: string; badge: string; description: string }
> = {
  aberta: {
    label: 'Afiliação Aberta',
    badge: 'Aberta a todos',
    description:
      'Qualquer afiliado da plataforma pode gerar o link e promover imediatamente este produto.',
  },
  fechada: {
    label: 'Afiliação Fechada',
    badge: 'Apenas por convite',
    description:
      'O produto fica no catálogo, mas apenas tu ou parceiros autorizados podem gerar links de afiliado.',
  },
  nenhuma: {
    label: 'Sem Afiliados',
    badge: 'Não quero afiliado',
    description:
      'Não quero ter afiliados neste produto. Venda exclusiva direta, sem comissão de afiliado (0%).',
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, { name: string; subtitle: string }> = {
  multicaixa_express: {
    name: 'Multicaixa Express',
    subtitle: 'Transferência imediata para o número Multicaixa Express da plataforma',
  },
  transferencia: {
    name: 'Transferência Bancária (IBAN)',
    subtitle: 'Transferência direta para o IBAN oficial da plataforma',
  },
  paypay: {
    name: 'PayPay AO',
    subtitle: 'Pagamento rápido com carteira digital PayPay',
  },
  referencia: {
    name: 'Pagamento por Referência',
    subtitle: 'Entidade e Referência da plataforma válidos em ATM ou Internet Banking',
  },
  entrega: {
    name: 'Cash on Delivery — Pagar apenas no Acto da Entrega',
    subtitle:
      'Se quiseres, não pagas nada agora: pagas em dinheiro ou TPA móvel apenas quando receberes em mãos em Angola',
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
  'Icolo e Bengo',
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

export const DELIVERY_PROVINCES = ['Luanda', 'Icolo e Bengo'] as const;

export const DELIVERY_TIER_LABELS: Record<
  DeliveryTier,
  { title: string; shortLabel: string; description: string }
> = {
  paragem: {
    title: 'Entrega até à paragem do bairro',
    shortLabel: 'Até à Paragem',
    description: 'Recebe a encomenda na paragem principal ou ponto de encontro do teu bairro.',
  },
  casa: {
    title: 'Entrega até à casa do cliente',
    shortLabel: 'Até à Casa',
    description: 'Estafeta entrega directamente à porta da tua residência ou trabalho.',
  },
};

export const DELIVERY_DAYS: DeliveryDay[] = [
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
  'domingo',
];

export const DELIVERY_DAY_LABELS: Record<DeliveryDay, { label: string; shortLabel: string }> = {
  segunda: { label: 'Segunda-feira', shortLabel: 'Seg' },
  terca: { label: 'Terça-feira', shortLabel: 'Ter' },
  quarta: { label: 'Quarta-feira', shortLabel: 'Qua' },
  quinta: { label: 'Quinta-feira', shortLabel: 'Qui' },
  sexta: { label: 'Sexta-feira', shortLabel: 'Sex' },
  sabado: { label: 'Sábado', shortLabel: 'Sáb' },
  domingo: { label: 'Domingo', shortLabel: 'Dom' },
};

const SHORT_MONTHS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

const FULL_MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export interface DeliveryScheduleOption {
  day: DeliveryDay;
  dateIso: string;
  dayNumber: number;
  monthShort: string;
  shortDate: string;
  fullLabel: string;
  isToday: boolean;
  isTomorrow: boolean;
}

export function getTodayIsoKey(baseDate: Date = new Date()): string {
  const y = baseDate.getFullYear();
  const m = String(baseDate.getMonth() + 1).padStart(2, '0');
  const d = String(baseDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getUpcomingDeliverySchedule(
  baseDate: Date = new Date()
): DeliveryScheduleOption[] {
  const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  return Array.from({ length: 7 }, (_, offset) => {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    const jsDay = dt.getDay();
    const day = DELIVERY_DAYS[jsDay === 0 ? 6 : jsDay - 1] || 'segunda';
    const dayNum = dt.getDate();
    const monthIdx = dt.getMonth();
    const year = dt.getFullYear();
    const dateIso = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    const shortDate = `${String(dayNum).padStart(2, '0')}/${String(monthIdx + 1).padStart(2, '0')}`;
    const weekdayLabel = DELIVERY_DAY_LABELS[day].label;
    const tag = offset === 0 ? ' (Hoje)' : offset === 1 ? ' (Amanhã)' : '';
    return {
      day,
      dateIso,
      dayNumber: dayNum,
      monthShort: SHORT_MONTHS_PT[monthIdx],
      shortDate,
      fullLabel: `${weekdayLabel}, ${dayNum} de ${FULL_MONTHS_PT[monthIdx]}${tag}`,
      isToday: offset === 0,
      isTomorrow: offset === 1,
    };
  });
}

export function formatDeliverySchedule(
  deliveryDay?: DeliveryDay,
  deliveryDate?: string
): string {
  if (deliveryDate && /^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) {
    const [yStr, mStr, dStr] = deliveryDate.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    const dt = new Date(y, m - 1, d);
    const jsDay = dt.getDay();
    const resolvedDay = deliveryDay || DELIVERY_DAYS[jsDay === 0 ? 6 : jsDay - 1] || 'segunda';
    return `${DELIVERY_DAY_LABELS[resolvedDay].label}, ${dStr}/${mStr}/${yStr}`;
  }
  if (deliveryDay) {
    return DELIVERY_DAY_LABELS[deliveryDay].label;
  }
  return '';
}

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

