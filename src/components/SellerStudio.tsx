import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Ban,
  Calculator,
  ImagePlus,
  Layers,
  Lock,
  MapPin,
  Package,
  PackagePlus,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Store,
  Tag,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, isAdminUser, OperationType } from '../firebase';
import type {
  AffiliateMode,
  Product,
  ProductCategory,
  ProductCondition,
  ProductType,
  UserAddress,
} from '../types';
import { VALIDATION_LIMITS } from '../types';
import {
  AFFILIATE_MODE_LABELS,
  ANGOLA_PROVINCES,
  CATEGORY_LABELS,
  formatAoa,
  PRODUCT_CONDITION_LABELS,
  PRODUCT_TAXONOMY,
  sanitizeId,
} from '../utils/format';
import { formatUploadError, isSupportedImageFile, uploadImageFile } from '../utils/image';
import { ProductMedia } from './ProductMedia';
import { ResolvedImage } from './ResolvedImage';

interface SellerStudioProps {
  mode?: 'list' | 'form' | 'both';
  user: User | null;
  canSell?: boolean;
  sellerProducts: Product[];
  addresses?: UserAddress[];
  editingProduct?: Product | null;
  onEditProduct?: (product: Product) => void;
  onCancelEdit?: () => void;
  onGoToForm?: () => void;
  onGoToList?: () => void;
  onGoToCatalog?: () => void;
  onRequireAuth: () => Promise<void>;
  onRefreshProducts: () => Promise<void>;
}

const PLATFORM_FEE_RATE = 10;
const MAX_PRODUCT_IMAGES = 3;

const DEFAULT_SUBCATEGORY = PRODUCT_TAXONOMY.eletronicos[0]?.name || '';
const DEFAULT_SUBCATEGORY_AREA = PRODUCT_TAXONOMY.eletronicos[0]?.areas[0] || '';

const QUICK_VARIANT_PRESETS = [
  'Cor: Preto',
  'Cor: Branco',
  'Cor: Azul',
  'Tamanho: M',
  'Tamanho: L',
  'Tamanho: XL',
  '128GB',
  '256GB',
];

export function SellerStudio({
  mode = 'both',
  user,
  canSell = true,
  sellerProducts,
  addresses = [],
  editingProduct = null,
  onEditProduct,
  onCancelEdit,
  onGoToForm,
  onGoToList,
  onGoToCatalog,
  onRequireAuth,
  onRefreshProducts,
}: SellerStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ProductCategory>('eletronicos');
  const [subcategory, setSubcategory] = useState(DEFAULT_SUBCATEGORY);
  const [subcategoryArea, setSubcategoryArea] = useState(DEFAULT_SUBCATEGORY_AREA);
  const [productType, setProductType] = useState<ProductType>('fisico');
  const [affiliateMode, setAffiliateMode] = useState<AffiliateMode>('aberta');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [condition, setCondition] = useState<ProductCondition>('novo');
  const [weightKg, setWeightKg] = useState('0.5');
  const [variants, setVariants] = useState<string[]>([]);
  const [variantInput, setVariantInput] = useState('');

  const [priceAoa, setPriceAoa] = useState('');
  const [compareAtPriceAoa, setCompareAtPriceAoa] = useState('');
  const [commissionRate, setCommissionRate] = useState('15');
  const [stock, setStock] = useState('10');
  const [sellerName, setSellerName] = useState(user?.displayName || '');
  const [provinceOrigin, setProvinceOrigin] = useState('Luanda');
  const [originAddress, setOriginAddress] = useState('');
  const [selectedAddressId, setSelectedAddressId] = useState('');

  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // List filter state
  const [listSearch, setListSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');

  const availableSubcategories = useMemo(() => {
    return PRODUCT_TAXONOMY[category] || [];
  }, [category]);

  const availableAreas = useMemo(() => {
    const matched = availableSubcategories.find((s) => s.name === subcategory);
    return matched ? matched.areas : availableSubcategories[0]?.areas || [];
  }, [availableSubcategories, subcategory]);

  const handleCategoryChange = (nextCategory: ProductCategory) => {
    setCategory(nextCategory);
    const nodes = PRODUCT_TAXONOMY[nextCategory] || [];
    const firstSub = nodes[0]?.name || '';
    const firstArea = nodes[0]?.areas[0] || '';
    setSubcategory(firstSub);
    setSubcategoryArea(firstArea);
    if (nextCategory === 'cursos_digitais') {
      setProductType('digital');
    }
  };

  const handleSubcategoryChange = (nextSubcategory: string) => {
    setSubcategory(nextSubcategory);
    const matched = (PRODUCT_TAXONOMY[category] || []).find((s) => s.name === nextSubcategory);
    setSubcategoryArea(matched?.areas[0] || '');
  };

  const populateFormFromProduct = (product: Product) => {
    const nodes = PRODUCT_TAXONOMY[product.category] || [];
    const resolvedSub =
      product.subcategory && nodes.some((n) => n.name === product.subcategory)
        ? product.subcategory
        : nodes[0]?.name || '';
    const matchedSubNode = nodes.find((n) => n.name === resolvedSub) || nodes[0];
    const resolvedArea =
      product.subcategoryArea && matchedSubNode?.areas.includes(product.subcategoryArea)
        ? product.subcategoryArea
        : matchedSubNode?.areas[0] || '';

    setEditingId(product.id);
    setTitle(product.title);
    setDescription(product.description);
    setCategory(product.category);
    setSubcategory(resolvedSub);
    setSubcategoryArea(resolvedArea);
    setProductType(product.productType);
    setAffiliateMode(product.affiliateMode || 'aberta');
    setBrand(product.brand || '');
    setModel(product.model || '');
    setCondition(product.condition || 'novo');
    setWeightKg(
      typeof product.weightKg === 'number' && Number.isFinite(product.weightKg)
        ? String(product.weightKg)
        : product.productType === 'digital'
          ? '0'
          : '0.5'
    );
    setVariants(Array.isArray(product.variants) ? product.variants.slice(0, 10) : []);
    setVariantInput('');
    setPriceAoa(String(product.priceAoa));
    setCompareAtPriceAoa(product.compareAtPriceAoa ? String(product.compareAtPriceAoa) : '');
    setCommissionRate(String(product.commissionRate));
    setStock(String(product.stock));
    setSellerName(product.sellerName);
    setProvinceOrigin(
      product.productType === 'digital' ? 'Luanda' : product.provinceOrigin || 'Luanda'
    );
    setOriginAddress(product.originAddress || '');
    setSelectedAddressId('');
    const existingGallery =
      product.imageUrls && product.imageUrls.length > 0
        ? product.imageUrls.slice(0, MAX_PRODUCT_IMAGES)
        : product.imageUrl
          ? [product.imageUrl]
          : [];
    setImageUrls(existingGallery);
  };

  useEffect(() => {
    if (editingProduct) {
      setFeedback(null);
      populateFormFromProduct(editingProduct);
    }
  }, [editingProduct]);

  // Pre-fill default address on new physical product if originAddress is still blank
  useEffect(() => {
    if (!editingId && !originAddress && addresses.length > 0) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      if (def) {
        setSelectedAddressId(def.id);
        setProvinceOrigin(def.province);
        setOriginAddress(def.address);
      }
    }
  }, [addresses, editingId, originAddress]);

  useEffect(() => {
    if (!sellerName && user?.displayName) {
      setSellerName(user.displayName);
    }
  }, [user, sellerName]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCategory('eletronicos');
    setSubcategory(DEFAULT_SUBCATEGORY);
    setSubcategoryArea(DEFAULT_SUBCATEGORY_AREA);
    setProductType('fisico');
    setAffiliateMode('aberta');
    setBrand('');
    setModel('');
    setCondition('novo');
    setWeightKg('0.5');
    setVariants([]);
    setVariantInput('');
    setPriceAoa('');
    setCompareAtPriceAoa('');
    setCommissionRate('15');
    setStock('10');
    setImageUrls([]);
    const def = addresses.find((a) => a.isDefault) || addresses[0];
    setSelectedAddressId(def?.id || '');
    setProvinceOrigin(def?.province || 'Luanda');
    setOriginAddress(def?.address || '');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onCancelEdit?.();
  };

  const startEditing = (product: Product) => {
    if (mode === 'list' && onEditProduct) {
      onEditProduct(product);
      return;
    }
    setFeedback(null);
    populateFormFromProduct(product);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSavedAddress = (addrId: string) => {
    setSelectedAddressId(addrId);
    const chosen = addresses.find((a) => a.id === addrId);
    if (chosen) {
      setProvinceOrigin(chosen.province);
      setOriginAddress(chosen.address);
    }
  };

  const handleAddVariant = (rawValue?: string) => {
    const clean = (rawValue ?? variantInput).trim().slice(0, VALIDATION_LIMITS.variantMax);
    if (!clean) return;
    if (variants.length >= VALIDATION_LIMITS.maxVariants) {
      setFeedback({ type: 'err', text: 'Limite máximo de 10 variantes por produto.' });
      return;
    }
    if (variants.some((v) => v.toLowerCase() === clean.toLowerCase())) {
      setVariantInput('');
      return;
    }
    setVariants((prev) => [...prev, clean]);
    if (!rawValue) {
      setVariantInput('');
    }
  };

  const handleRemoveVariant = (idx: number) => {
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleImageFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;
    setFeedback(null);

    const remainingSlots = MAX_PRODUCT_IMAGES - imageUrls.length;
    if (remainingSlots <= 0) {
      setFeedback({ type: 'err', text: 'Já atingiste o limite máximo de 3 fotos por produto.' });
      return;
    }

    const filesToUpload = selectedFiles.slice(0, remainingSlots);
    if (selectedFiles.length > remainingSlots) {
      setFeedback({
        type: 'err',
        text: `Limite máximo de 3 fotos. Foram selecionadas apenas as primeiras ${remainingSlots}.`,
      });
    }

    for (const file of filesToUpload) {
      if (!isSupportedImageFile(file)) {
        setFeedback({ type: 'err', text: 'Seleciona apenas imagens JPEG, PNG ou WebP.' });
        return;
      }
    }

    setUploadingImage(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of filesToUpload) {
        const url = await uploadImageFile(file, { maxDim: 960, visibility: 'public' });
        uploadedUrls.push(url);
      }

      setImageUrls((prev) => [...prev, ...uploadedUrls].slice(0, MAX_PRODUCT_IMAGES));
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatUploadError(err, 'Erro ao carregar as imagens.'),
      });
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveImage = (index: number) => {
    setImageUrls((prev) => prev.filter((_, idx) => idx !== index));
  };

  const isAdminAccount = isAdminUser(user);
  const effectivePlatformFeeRate = isAdminAccount ? 0 : PLATFORM_FEE_RATE;
  const numericPrice = Math.max(0, Number(priceAoa) || 0);
  const numericCommission =
    affiliateMode === 'nenhuma' ? 0 : Math.max(0, Math.min(60, Number(commissionRate) || 0));
  const platformFeeAoa = Math.round((numericPrice * effectivePlatformFeeRate) / 100);
  const affiliateFeeAoa = Math.round((numericPrice * numericCommission) / 100);
  const sellerNetWithAffiliate = Math.max(0, numericPrice - platformFeeAoa - affiliateFeeAoa);
  const sellerNetDirect = Math.max(0, numericPrice - platformFeeAoa);
  const sellerNetPercent = Math.max(0, 100 - effectivePlatformFeeRate - numericCommission);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!user) {
      await onRequireAuth();
      return;
    }

    const cleanTitle = title.trim().slice(0, VALIDATION_LIMITS.titleMax);
    const cleanDesc = description.trim().slice(0, VALIDATION_LIMITS.descriptionMax);
    const cleanSeller = (sellerName.trim() || user.displayName || 'Vendedor AngolaMarket').slice(
      0,
      VALIDATION_LIMITS.sellerNameMax
    );
    const cleanOriginAddress = originAddress.trim().slice(0, VALIDATION_LIMITS.originAddressMax);
    const cleanBrand = brand.trim().slice(0, VALIDATION_LIMITS.brandMax);
    const cleanModel = model.trim().slice(0, VALIDATION_LIMITS.modelMax);
    const cleanSubcategory = subcategory.trim().slice(0, 80);
    const cleanArea = subcategoryArea.trim().slice(0, 80);
    const cleanVariants = variants
      .map((v) => v.trim().slice(0, VALIDATION_LIMITS.variantMax))
      .filter(Boolean)
      .slice(0, VALIDATION_LIMITS.maxVariants);

    const cleanGallery = imageUrls.slice(0, MAX_PRODUCT_IMAGES).map((u) => u.trim().slice(0, 300));
    const priceNum = Number(priceAoa);
    const compareNum = compareAtPriceAoa.trim() ? Number(compareAtPriceAoa) : 0;
    const commNum = affiliateMode === 'nenhuma' ? 0 : Number(commissionRate);
    const stockNum = Number(stock);
    const weightNum = productType === 'digital' ? 0 : Number(weightKg || 0);

    if (cleanTitle.length < VALIDATION_LIMITS.titleMin) {
      setFeedback({ type: 'err', text: 'O título precisa de pelo menos 3 caracteres.' });
      return;
    }
    if (cleanDesc.length < VALIDATION_LIMITS.descriptionMin) {
      setFeedback({ type: 'err', text: 'A descrição precisa de pelo menos 10 caracteres.' });
      return;
    }
    if (productType === 'fisico' && cleanOriginAddress.length < 4) {
      setFeedback({
        type: 'err',
        text: 'Indica o endereço completo de saída do produto (município, bairro ou rua).',
      });
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0 || priceNum > VALIDATION_LIMITS.priceMax) {
      setFeedback({ type: 'err', text: 'Indica um preço válido em Kwanzas.' });
      return;
    }
    if (
      compareAtPriceAoa.trim() &&
      (!Number.isFinite(compareNum) || compareNum < 0 || compareNum > VALIDATION_LIMITS.priceMax)
    ) {
      setFeedback({ type: 'err', text: 'Preço promocional de referência inválido.' });
      return;
    }
    if (
      affiliateMode !== 'nenhuma' &&
      (!Number.isFinite(commNum) || commNum < 1 || commNum > VALIDATION_LIMITS.commissionMax)
    ) {
      setFeedback({ type: 'err', text: 'A comissão deve estar entre 1% e 60%.' });
      return;
    }
    if (
      productType === 'fisico' &&
      (!Number.isFinite(weightNum) || weightNum < 0 || weightNum > VALIDATION_LIMITS.weightMaxKg)
    ) {
      setFeedback({
        type: 'err',
        text: 'Indica um peso válido em quilogramas (entre 0 e 10.000 kg).',
      });
      return;
    }

    setSubmitting(true);

    const basePayload = {
      title: cleanTitle,
      description: cleanDesc,
      category,
      subcategory: cleanSubcategory,
      subcategoryArea: cleanArea,
      productType,
      affiliateMode,
      brand: cleanBrand || 'Genérica',
      model: cleanModel || 'Padrão',
      variants: cleanVariants,
      condition,
      weightKg: Number(weightNum.toFixed(2)),
      priceAoa: Math.round(priceNum),
      ...(compareNum > 0 ? { compareAtPriceAoa: Math.round(compareNum) } : {}),
      commissionRate: affiliateMode === 'nenhuma' ? 0 : Math.round(commNum),
      platformFeeRate: effectivePlatformFeeRate,
      stock: Math.max(0, Math.min(VALIDATION_LIMITS.stockMax, Math.round(stockNum || 0))),
      sellerName: cleanSeller,
      provinceOrigin: productType === 'digital' ? 'Digital · Instantâneo' : provinceOrigin,
      originAddress:
        productType === 'digital' ? 'Entrega Digital Online' : cleanOriginAddress,
      imageUrl: cleanGallery[0] || '',
      imageUrls: cleanGallery,
      svgVariant: productType === 'digital' ? 'playbook' : 'default',
      featured: true,
    };

    if (editingId) {
      try {
        await updateDoc(doc(db, 'products', editingId), {
          ...basePayload,
          updatedAt: serverTimestamp(),
        });
        resetForm();
        setFeedback({ type: 'ok', text: 'Artigo atualizado com sucesso no catálogo!' });
        await onRefreshProducts();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `products/${editingId}`);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const newDocRef = doc(collection(db, 'products'));
    const productId = sanitizeId(newDocRef.id);

    try {
      await setDoc(doc(db, 'products', productId), {
        ...basePayload,
        sellerId: user.uid,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      resetForm();
      setFeedback({
        type: 'ok',
        text: 'Produto publicado com sucesso no marketplace AngolaMarket!',
      });
      await onRefreshProducts();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `products/${productId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (product: Product) => {
    if (!user) return;
    const nextStatus = product.status === 'active' ? 'paused' : 'active';
    try {
      await updateDoc(doc(db, 'products', product.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await onRefreshProducts();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

  const handleDelete = async (productId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'products', productId));
      if (editingId === productId) {
        resetForm();
      }
      await onRefreshProducts();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const filteredSellerProducts = sellerProducts.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (listSearch.trim()) {
      const q = listSearch.trim().toLowerCase();
      if (
        !`${item.title} ${item.category} ${item.subcategory || ''} ${item.brand || ''} ${item.model || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const headingLabel =
    mode === 'list'
      ? 'Meus Produtos'
      : mode === 'form'
        ? editingId
          ? 'Editar Produto'
          : 'Cadastrar Produtos'
        : 'Vender no AngolaMarket';

  const subtitleLabel =
    mode === 'list'
      ? 'Gere todos os produtos publicados na tua loja, edita preços, pausa ou remove anúncios.'
      : 'Preenche todas as secções técnicas: endereço de saída, categoria automática, marca, modelo, variantes, estado, peso e modalidade de afiliação.';

  const formCard = (
    <form
      onSubmit={handleSubmit}
      className={`${
        mode === 'form' ? 'max-w-4xl mx-auto' : 'lg:col-span-5'
      } bg-white border border-[#D9E2F3] rounded-xl p-5 sm:p-6 space-y-6`}
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFF4FF]">
        <div className="flex items-center gap-2">
          <PackagePlus className="w-5 h-5 text-[#0B4FD9]" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
            {editingId ? 'Editar Produto' : 'Publicar Novo Produto'}
          </h2>
        </div>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] hover:text-[#0F1E3D] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancelar edição</span>
          </button>
        )}
      </div>

      {/* Secção 1: Identificação & Fotos */}
      <div className="space-y-4">
        <div className="text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
          1. Identificação e Fotos
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Nome do Produto
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={VALIDATION_LIMITS.titleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Liquidificador Profissional 1200W"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Nome da Loja</label>
            <input
              type="text"
              required
              maxLength={VALIDATION_LIMITS.sellerNameMax}
              value={sellerName}
              onChange={(e) => setSellerName(e.target.value)}
              placeholder="Ex: Loja Maianga"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>
        </div>

        {/* Up to 3 Product Images Upload */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-[#0F1E3D]">
              Fotos do Produto (máx. 3)
            </label>
            <span className="text-[11px] font-mono text-[#475569] tabular-nums">
              {imageUrls.length} / {MAX_PRODUCT_IMAGES}
            </span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={handleImageFilesChange}
            className="sr-only"
            id="seller-product-image-upload"
          />

          {imageUrls.length > 0 && (
            <div className="grid grid-cols-3 gap-2.5 mb-2.5">
              {imageUrls.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="relative aspect-[4/3] rounded-lg overflow-hidden bg-[#F5F8FF] border border-[#D9E2F3]"
                >
                  <ResolvedImage
                    src={url}
                    alt={`Foto ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(idx)}
                    aria-label={`Remover foto ${idx + 1}`}
                    className="absolute top-1.5 right-1.5 p-1 rounded-md bg-[#0B2252]/80 text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                  <span className="absolute bottom-1 left-1.5 text-[10px] font-semibold text-white drop-shadow">
                    {idx === 0 ? 'Principal' : `Foto ${idx + 1}`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {imageUrls.length < MAX_PRODUCT_IMAGES && (
            <label
              htmlFor="seller-product-image-upload"
              className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-[#93C5FD] rounded-xl p-4 bg-[#F5F8FF] hover:border-[#0B4FD9] hover:bg-[#EFF4FF] transition-colors cursor-pointer text-center"
            >
              <ImagePlus className="w-5 h-5 text-[#0B4FD9]" strokeWidth={1.6} />
              <div className="text-xs font-semibold text-[#0F1E3D]">
                {uploadingImage
                  ? 'A otimizar e enviar fotos...'
                  : `Adicionar ${imageUrls.length === 0 ? 'até 3 fotos' : `mais ${MAX_PRODUCT_IMAGES - imageUrls.length} foto(s)`}`}
              </div>
              <div className="text-[11px] text-[#64748B]">JPEG, PNG ou WebP</div>
            </label>
          )}
        </div>
      </div>

      {/* Secção 2: Endereço (de onde o produto sai) */}
      <div className="rounded-xl border border-[#D9E2F3] bg-[#F5F8FF] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
            <MapPin className="w-4 h-4" aria-hidden="true" />
            <span>2. Endereço (de onde o produto sai)</span>
          </div>
          {addresses.length > 0 && productType === 'fisico' && (
            <span className="text-[11px] text-[#475569]">
              {addresses.length} endereço(s) guardado(s)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Formato</label>
            <select
              value={productType}
              onChange={(e) => setProductType(e.target.value as ProductType)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
            >
              <option value="fisico">Produto Físico (com envio)</option>
              <option value="digital">Produto Digital (entrega online)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Província de Saída
            </label>
            <select
              value={provinceOrigin}
              disabled={productType === 'digital'}
              onChange={(e) => setProvinceOrigin(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white disabled:bg-[#EFF4FF] focus:outline-none focus:border-[#0B4FD9]"
            >
              {ANGOLA_PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
        </div>

        {productType === 'fisico' ? (
          <div className="space-y-2.5">
            {addresses.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                  Selecionar dos Meus Endereços (opcional)
                </label>
                <select
                  value={selectedAddressId}
                  onChange={(e) => handleSelectSavedAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs bg-white focus:outline-none focus:border-[#0B4FD9]"
                >
                  <option value="">-- Digitar endereço manualmente ou escolher guardado --</option>
                  {addresses.map((addr) => (
                    <option key={addr.id} value={addr.id}>
                      {addr.label} · {addr.province} — {addr.address}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
                Endereço Completo de Origem / Levantamento
              </label>
              <input
                type="text"
                required
                maxLength={VALIDATION_LIMITS.originAddressMax}
                value={originAddress}
                onChange={(e) => setOriginAddress(e.target.value)}
                placeholder="Ex: Município da Maianga, Rua Comandante Gika, Loja 14"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] bg-white text-sm focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#475569] bg-white border border-[#D9E2F3] rounded-lg px-3 py-2.5">
            Produto digital com entrega automática imediata após confirmação de pagamento.
          </div>
        )}
      </div>

      {/* Secção 3: Categoria, Subcategoria e Área da Subcategoria (Automáticas) */}
      <div className="rounded-xl border border-[#D9E2F3] bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
            <Layers className="w-4 h-4" aria-hidden="true" />
            <span>3. Categoria, Subcategoria e Área (Automáticas)</span>
          </div>
          <span className="text-[11px] font-medium text-[#475569]">Seleção em cascata</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Categoria</label>
            <select
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as ProductCategory)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
            >
              {(Object.keys(CATEGORY_LABELS) as Array<ProductCategory | 'todos'>)
                .filter((k): k is ProductCategory => k !== 'todos')
                .map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Subcategoria (automática)
            </label>
            <select
              value={subcategory}
              onChange={(e) => handleSubcategoryChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
            >
              {availableSubcategories.map((node) => (
                <option key={node.name} value={node.name}>
                  {node.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Área da Subcategoria (automática)
            </label>
            <select
              value={subcategoryArea}
              onChange={(e) => setSubcategoryArea(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
            >
              {availableAreas.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="text-[11px] text-[#475569] bg-[#F5F8FF] border border-[#D9E2F3] rounded-lg px-3 py-2">
          Classificação selecionada:{' '}
          <strong className="text-[#0F1E3D]">
            {CATEGORY_LABELS[category]} &rsaquo; {subcategory} &rsaquo; {subcategoryArea}
          </strong>
        </div>
      </div>

      {/* Secção 4: Marca, Modelo, Estado, Peso & Variantes */}
      <div className="rounded-xl border border-[#D9E2F3] bg-white p-4 space-y-4">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
          <Tag className="w-4 h-4" aria-hidden="true" />
          <span>4. Marca, Modelo, Estado, Peso e Variantes</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Marca</label>
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.brandMax}
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="Ex: Samsung, Nike, LG..."
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">Modelo</label>
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.modelMax}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Ex: Galaxy A55 / Pro Max"
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Estado do Produto
            </label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as ProductCondition)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm bg-white focus:outline-none focus:border-[#0B4FD9]"
            >
              {(Object.keys(PRODUCT_CONDITION_LABELS) as ProductCondition[]).map((cond) => (
                <option key={cond} value={cond}>
                  {PRODUCT_CONDITION_LABELS[cond]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Peso do Produto (kg)
            </label>
            <input
              type="number"
              step="0.01"
              min={0}
              max={VALIDATION_LIMITS.weightMaxKg}
              disabled={productType === 'digital'}
              value={productType === 'digital' ? '0' : weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="Ex: 1.25"
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm tabular-nums disabled:bg-[#EFF4FF] focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>
        </div>

        {/* Variantes do Produto */}
        <div className="space-y-2.5 pt-2 border-t border-[#EFF4FF]">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-[#0F1E3D]">
              Variantes do Produto (cores, tamanhos, capacidades)
            </label>
            <span className="text-[11px] font-mono text-[#475569] tabular-nums">
              {variants.length} / {VALIDATION_LIMITS.maxVariants}
            </span>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              maxLength={VALIDATION_LIMITS.variantMax}
              value={variantInput}
              onChange={(e) => setVariantInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddVariant();
                }
              }}
              placeholder="Ex: Cor: Preto, Tamanho: 42, 256GB..."
              className="flex-1 px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs focus:outline-none focus:border-[#0B4FD9]"
            />
            <button
              type="button"
              onClick={() => handleAddVariant()}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_VARIANT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleAddVariant(preset)}
                disabled={variants.includes(preset) || variants.length >= VALIDATION_LIMITS.maxVariants}
                className="px-2.5 py-1 rounded-md border border-[#D9E2F3] bg-[#F5F8FF] text-[11px] font-medium text-[#334155] hover:border-[#0B4FD9] hover:text-[#0B4FD9] disabled:opacity-40 cursor-pointer"
              >
                + {preset}
              </button>
            ))}
          </div>

          {variants.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {variants.map((variant, idx) => (
                <div
                  key={`${variant}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#0B4FD9]/30 bg-[#EFF4FF] text-xs font-semibold text-[#0F1E3D]"
                >
                  <span>{variant}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveVariant(idx)}
                    aria-label={`Remover variante ${variant}`}
                    className="text-[#475569] hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Secção 5: Preço, Stock & Modalidade de Afiliação */}
      <div className="space-y-4">
        <div className="text-xs font-bold uppercase tracking-wider text-[#0B4FD9]">
          5. Preço, Stock e Modalidade de Afiliação
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(['aberta', 'fechada', 'nenhuma'] as AffiliateMode[]).map((modeOption) => {
            const info = AFFILIATE_MODE_LABELS[modeOption];
            const active = affiliateMode === modeOption;
            return (
              <button
                key={modeOption}
                type="button"
                onClick={() => {
                  setAffiliateMode(modeOption);
                  if (modeOption !== 'nenhuma' && Number(commissionRate) < 1) {
                    setCommissionRate('15');
                  }
                }}
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? modeOption === 'nenhuma'
                      ? 'border-[#0F1E3D] bg-[#F1F5F9]'
                      : 'border-[#0B4FD9] bg-[#EFF4FF]'
                    : 'border-[#D9E2F3] bg-white hover:border-[#93C5FD]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F1E3D]">
                    {modeOption === 'aberta' ? (
                      <Unlock className="w-3.5 h-3.5 text-[#0B4FD9]" />
                    ) : modeOption === 'fechada' ? (
                      <Lock className="w-3.5 h-3.5 text-[#0B2252]" />
                    ) : (
                      <Ban className="w-3.5 h-3.5 text-[#475569]" />
                    )}
                    <span>{info.label}</span>
                  </div>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      active
                        ? modeOption === 'nenhuma'
                          ? 'text-[#0F1E3D]'
                          : 'text-[#0B4FD9]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {active ? 'Selecionado' : info.badge}
                  </span>
                </div>
                <p className="text-[11px] text-[#475569] mt-1.5 leading-relaxed">
                  {info.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Preço de Venda (Kz)
            </label>
            <input
              type="number"
              required
              min={1}
              max={VALIDATION_LIMITS.priceMax}
              value={priceAoa}
              onChange={(e) => setPriceAoa(e.target.value)}
              placeholder="45000"
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm tabular-nums focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Preço Anterior
            </label>
            <input
              type="number"
              min={0}
              max={VALIDATION_LIMITS.priceMax}
              value={compareAtPriceAoa}
              onChange={(e) => setCompareAtPriceAoa(e.target.value)}
              placeholder="55000"
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm tabular-nums focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Comissão Afiliados (%)
            </label>
            <input
              type="number"
              required={affiliateMode !== 'nenhuma'}
              disabled={affiliateMode === 'nenhuma'}
              min={affiliateMode === 'nenhuma' ? 0 : 1}
              max={60}
              value={affiliateMode === 'nenhuma' ? '0' : commissionRate}
              onChange={(e) => setCommissionRate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm tabular-nums disabled:bg-[#EFF4FF] disabled:text-[#64748B] disabled:cursor-not-allowed focus:outline-none focus:border-[#0B4FD9]"
            />
            {affiliateMode === 'nenhuma' && (
              <p className="text-[10px] text-[#64748B] mt-1">Desativado (0%)</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
              Stock Disponível
            </label>
            <input
              type="number"
              required
              min={0}
              max={VALIDATION_LIMITS.stockMax}
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D9E2F3] text-sm tabular-nums focus:outline-none focus:border-[#0B4FD9]"
            />
          </div>
        </div>

        {/* Real-Time Seller Earnings Calculator */}
        <div className="rounded-xl border border-[#D9E2F3] bg-[#F5F8FF] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D9E2F3]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F1E3D]">
              <Calculator className="w-4 h-4 text-[#0B4FD9]" aria-hidden="true" />
              <span>Calculadora de Ganhos em Tempo Real</span>
            </div>
            <span className="text-[11px] text-[#475569] tabular-nums">
              Margem líquida: {sellerNetPercent}%
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-[#475569]">
              <span>Preço ao cliente</span>
              <span className="font-semibold text-[#0F1E3D] tabular-nums">
                {formatAoa(numericPrice)}
              </span>
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>
                {isAdminAccount
                  ? 'Taxa da plataforma (Conta Admin · Isento 0%)'
                  : `Taxa da plataforma (${PLATFORM_FEE_RATE}%)`}
              </span>
              {isAdminAccount ? (
                <span className="text-emerald-700 font-semibold tabular-nums">
                  Isento ({formatAoa(0)})
                </span>
              ) : (
                <span className="text-rose-700 font-medium tabular-nums">
                  - {formatAoa(platformFeeAoa)}
                </span>
              )}
            </div>
            <div className="flex justify-between text-[#475569]">
              <span>
                {affiliateMode === 'nenhuma'
                  ? 'Comissão do afiliado (Sem afiliados)'
                  : `Comissão do afiliado (${numericCommission}%)`}
              </span>
              {affiliateMode === 'nenhuma' ? (
                <span className="text-[#64748B] font-medium tabular-nums">
                  {formatAoa(0)}
                </span>
              ) : (
                <span className="text-rose-700 font-medium tabular-nums">
                  - {formatAoa(affiliateFeeAoa)}
                </span>
              )}
            </div>
          </div>

          <div className="pt-2.5 border-t border-[#D9E2F3] space-y-1">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-[#0F1E3D]">
                {affiliateMode === 'nenhuma'
                  ? 'Vendedor recebe (venda direta)'
                  : 'Vendedor recebe (venda por afiliado)'}
              </span>
              <span className="font-display text-lg font-bold text-[#0B4FD9] tabular-nums">
                {formatAoa(affiliateMode === 'nenhuma' ? sellerNetDirect : sellerNetWithAffiliate)}
              </span>
            </div>
            {affiliateMode !== 'nenhuma' && (
              <div className="flex items-baseline justify-between text-[11px] text-[#475569]">
                <span>Venda direta (sem afiliado)</span>
                <span className="font-semibold text-[#0F1E3D] tabular-nums">
                  {formatAoa(sellerNetDirect)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#0F1E3D] mb-1">
          Descrição Detalhada
        </label>
        <textarea
          rows={3}
          required
          minLength={10}
          maxLength={VALIDATION_LIMITS.descriptionMax}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Especificações, garantia, conteúdo da embalagem, tempo de entrega e detalhes para o cliente..."
          className="w-full px-3.5 py-2.5 rounded-lg border border-[#D9E2F3] text-sm focus:outline-none focus:border-[#0B4FD9]"
        />
      </div>

      {feedback && (
        <div
          className={`text-xs rounded-lg p-3 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={submitting || uploadingImage}
          className="flex-1 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] disabled:opacity-50 transition-colors cursor-pointer min-h-[44px]"
        >
          {submitting
            ? 'A guardar...'
            : uploadingImage
              ? 'A aguardar fotos...'
              : editingId
                ? 'Guardar Alterações'
                : 'Publicar no Catálogo'}
        </button>
        {mode === 'form' && onGoToList && (
          <button
            type="button"
            onClick={onGoToList}
            className="px-4 py-3 rounded-lg border border-[#D9E2F3] bg-white text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer min-h-[44px]"
          >
            Ver Meus Produtos
          </button>
        )}
      </div>
    </form>
  );

  const listCard = (
    <div
      className={`${
        mode === 'list' ? 'w-full' : 'lg:col-span-7'
      } bg-white border border-[#D9E2F3] rounded-xl overflow-hidden`}
    >
      <div className="px-5 sm:px-6 py-4 border-b border-[#D9E2F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Package className="w-5 h-5 text-[#0B4FD9]" />
          <h2 className="font-display text-lg font-bold text-[#0F1E3D]">
            Os Meus Produtos ({filteredSellerProducts.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'list' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Filtrar produtos..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[#D9E2F3] text-xs focus:outline-none focus:border-[#0B4FD9]"
              />
            </div>
          )}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#EBF1FC] border border-[#D9E2F3]">
            {(
              [
                ['all', 'Todos'],
                ['active', 'Ativos'],
                ['paused', 'Pausados'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  statusFilter === val
                    ? 'bg-white text-[#0B4FD9] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F1E3D]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredSellerProducts.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm text-[#475569]">
            {sellerProducts.length === 0
              ? 'Ainda não publicaste nenhum artigo com esta conta.'
              : 'Nenhum produto corresponde aos filtros selecionados.'}
          </p>
          {mode === 'list' && onGoToForm && sellerProducts.length === 0 && (
            <button
              type="button"
              onClick={onGoToForm}
              className="px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] cursor-pointer"
            >
              Cadastrar Primeiro Produto
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[#D9E2F3]">
          {filteredSellerProducts.map((item) => {
            const itemFeeRate =
              typeof item.platformFeeRate === 'number'
                ? item.platformFeeRate
                : isAdminAccount
                  ? 0
                  : PLATFORM_FEE_RATE;
            const effectiveItemCommission =
              item.affiliateMode === 'nenhuma' ? 0 : item.commissionRate;
            const netReceive = Math.round(
              item.priceAoa * ((100 - itemFeeRate - effectiveItemCommission) / 100)
            );
            const photoCount = item.imageUrls?.length || (item.imageUrl ? 1 : 0);
            const affLabel =
              item.affiliateMode === 'nenhuma'
                ? 'Sem Afiliados'
                : item.affiliateMode === 'fechada'
                  ? 'Afiliação Fechada'
                  : 'Afiliação Aberta';
            return (
              <div
                key={item.id}
                className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <ProductMedia
                    product={item}
                    className="w-14 h-14 rounded-lg shrink-0 overflow-hidden border border-[#D9E2F3]"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                      <span>{CATEGORY_LABELS[item.category]}</span>
                      {item.subcategory && (
                        <>
                          <span aria-hidden="true">&rsaquo;</span>
                          <span>{item.subcategory}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{photoCount} foto(s)</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          item.affiliateMode === 'nenhuma' ? 'text-[#64748B]' : 'text-[#0B4FD9]'
                        }`}
                      >
                        {affLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          item.status === 'active'
                            ? 'text-emerald-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {item.status === 'active' ? 'Ativo' : 'Pausado'}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#0F1E3D] truncate mt-0.5">
                      {item.title}
                    </div>
                    <div className="text-xs text-[#475569] tabular-nums mt-0.5">
                      {formatAoa(item.priceAoa)} ·{' '}
                      {item.affiliateMode === 'nenhuma' ? 'Líquido:' : 'Líquido c/ afiliado:'}{' '}
                      <strong className="text-[#0F1E3D]">{formatAoa(netReceive)}</strong> ·{' '}
                      {item.stock <= 0 ? (
                        <strong className="text-rose-700">Esgotado (0 un.)</strong>
                      ) : (
                        <>Stock: {item.stock}</>
                      )}
                      {item.brand ? ` · ${item.brand}` : ''}
                      {typeof item.weightKg === 'number' && item.weightKg > 0
                        ? ` · ${item.weightKg} kg`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditing(item)}
                    aria-label={`Editar ${item.title}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D9E2F3] text-xs font-semibold text-[#0F1E3D] hover:bg-[#EFF4FF] cursor-pointer"
                  >
                    {item.status === 'active' ? (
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
                    onClick={() => handleDelete(item.id)}
                    aria-label={`Remover ${item.title}`}
                    className="p-2 rounded-lg border border-[#D9E2F3] text-[#64748B] hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <section className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <div className="border-b border-[#D9E2F3] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0B4FD9]">
            Produtos · Loja AngolaMarket
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F1E3D] mt-1">
            {headingLabel}
          </h1>
          <p className="text-sm text-[#475569] mt-1 max-w-2xl">{subtitleLabel}</p>
        </div>

        {mode === 'list' && onGoToForm && (
          <button
            type="button"
            onClick={onGoToForm}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B4FD9] text-white text-xs font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer min-h-[44px]"
          >
            <PackagePlus className="w-4 h-4" />
            <span>Cadastrar Produto</span>
          </button>
        )}
      </div>

      {!canSell ? (
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-10 text-center max-w-xl mx-auto space-y-4">
          <Lock className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          <h2 className="font-display text-xl font-bold text-[#0F1E3D]">
            Publicação de produtos exclusiva à loja oficial
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            De momento apenas a administração do AngolaMarket está a publicar e entregar produtos
            para garantir o controlo das entregas em Luanda e Icolo e Bengo. Em breve esta opção
            será aberta a todos os vendedores.
          </p>
          {onGoToCatalog && (
            <button
              type="button"
              onClick={onGoToCatalog}
              className="px-6 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
            >
              Voltar ao Catálogo
            </button>
          )}
        </div>
      ) : !user ? (
        <div className="bg-white border border-[#D9E2F3] rounded-xl p-10 text-center max-w-xl mx-auto space-y-4">
          <Store className="w-10 h-10 text-[#0B4FD9] mx-auto" strokeWidth={1.6} />
          <h2 className="font-display text-xl font-bold text-[#0F1E3D]">
            Abre a tua loja no AngolaMarket
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Inicia sessão com a tua conta Google para publicar produtos, definir comissões para a
            rede AngolaMarket Associados e gerir o teu stock em tempo real.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-6 py-3 rounded-lg bg-[#0B4FD9] text-white text-sm font-semibold hover:bg-[#083BA8] transition-colors cursor-pointer"
          >
            Entrar como Vendedor
          </button>
        </div>
      ) : mode === 'list' ? (
        listCard
      ) : mode === 'form' ? (
        formCard
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {formCard}
          {listCard}
        </div>
      )}
    </section>
  );
}
