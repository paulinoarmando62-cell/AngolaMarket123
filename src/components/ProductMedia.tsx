import { useEffect, useState } from 'react';
import { BookOpen, Coffee, Package, Sparkles } from 'lucide-react';
import type { Product } from '../types';
import { useResolvedImageUrl } from '../utils/image';

interface ProductMediaProps {
  product: Product;
  overrideUrl?: string;
  className?: string;
}

export function ProductMedia({ product, overrideUrl, className = '' }: ProductMediaProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const displayUrl = overrideUrl || product.imageUrls?.[0] || product.imageUrl;
  const { resolvedSrc, isLoading } = useResolvedImageUrl(displayUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc, displayUrl]);

  if (isLoading && !resolvedSrc) {
    return <div className={`relative overflow-hidden bg-[#EBF1FC] animate-pulse ${className}`} />;
  }

  if (resolvedSrc && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#EBF1FC] ${className}`}>
        <img
          src={resolvedSrc}
          alt={product.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  // Custom editorial SVG/CSS artwork for secondary or user-created items without a photo
  const variant = product.svgVariant || (product.productType === 'digital' ? 'playbook' : 'default');

  const renderIllustration = () => {
    if (variant === 'playbook') {
      return (
        <div className="relative w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0B2252] via-[#0E3A8A] to-[#0B4FD9] p-6">
          <div className="w-40 h-52 rounded-lg bg-white border border-white/25 p-4 flex flex-col justify-between shadow-lg transform -rotate-2 group-hover:rotate-0 transition-transform duration-300">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#0B4FD9] font-semibold">
              <span>ANGOLAMARKET ACADEMY</span>
              <span>PDF + VÍDEO</span>
            </div>
            <div>
              <BookOpen className="w-7 h-7 text-[#0F1E3D] mb-2" strokeWidth={1.6} />
              <div className="font-display text-sm font-bold text-[#0F1E3D] leading-tight line-clamp-3">
                {product.title}
              </div>
            </div>
            <div className="border-t border-[#D9E2F3] pt-2 text-[10px] text-[#475569] font-medium">
              Edição Angola 2026
            </div>
          </div>
        </div>
      );
    }

    if (variant === 'skincare') {
      return (
        <div className="relative w-full h-full flex items-center justify-center bg-gradient-to-br from-[#EFF4FF] via-[#E2ECFF] to-[#D4E2FC] p-6">
          <div className="flex items-end gap-3">
            <div className="w-16 h-28 rounded-t-xl rounded-b-md bg-white border border-[#C7D7F5] flex flex-col items-center justify-center p-2 shadow-sm">
              <div className="w-5 h-3 bg-[#0B4FD9] rounded-t-sm -mt-5 mb-3" />
              <Sparkles className="w-5 h-5 text-[#0B4FD9] mb-1" strokeWidth={1.6} />
              <span className="text-[9px] font-mono text-[#0F1E3D] tracking-tight">VIT-C 15%</span>
            </div>
            <div className="w-20 h-36 rounded-t-2xl rounded-b-md bg-[#0B2252] text-white flex flex-col items-center justify-center p-2 shadow-md">
              <div className="w-7 h-4 bg-[#C7D7F5] rounded-t-sm -mt-6 mb-4" />
              <span className="text-[10px] font-display font-bold tracking-tight text-center">
                ESSÊNCIA
              </span>
              <span className="text-[8px] text-white/75 mt-0.5">FPS 50 · 50ml</span>
            </div>
          </div>
        </div>
      );
    }

    if (variant === 'coffee') {
      return (
        <div className="relative w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F1F5FF] via-[#E5EEFF] to-[#D8E5FC] p-6">
          <div className="flex items-center gap-4">
            <div className="w-24 h-32 rounded-xl bg-gradient-to-b from-slate-100 to-slate-200 border border-[#C7D7F5] flex flex-col items-center justify-center shadow-sm">
              <Coffee className="w-8 h-8 text-[#0F1E3D] mb-1" strokeWidth={1.6} />
              <span className="text-[10px] font-mono text-[#0F1E3D] font-semibold">INOX 304</span>
            </div>
            <div className="w-14 h-20 rounded-lg bg-[#0B2252] border border-[#1E3A8A] flex flex-col items-center justify-center text-white shadow-sm">
              <span className="text-[9px] font-mono text-[#60A5FA]">MOEDOR</span>
              <span className="text-[9px] text-white/75 mt-1">CERÂMICA</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#EFF4FF] to-[#DCE7FC] p-6 text-center">
        <Package className="w-10 h-10 text-[#0B4FD9]/70 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#475569] line-clamp-2 max-w-[180px]">
          {product.title}
        </span>
      </div>
    );
  };

  return <div className={`relative overflow-hidden ${className}`}>{renderIllustration()}</div>;
}
