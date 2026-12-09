import { useState } from 'react';
import { BookOpen, Coffee, Package, Sparkles } from 'lucide-react';
import type { Product } from '../types';

interface ProductMediaProps {
  product: Product;
  className?: string;
}

export function ProductMedia({ product, className = '' }: ProductMediaProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (product.imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#F3F1EC] ${className}`}>
        <img
          src={product.imageUrl}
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
        <div className="relative w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1C212B] via-[#262C38] to-[#14171F] p-6">
          <div className="w-40 h-52 rounded-lg bg-[#FAF9F7] border border-white/20 p-4 flex flex-col justify-between shadow-lg transform -rotate-2 group-hover:rotate-0 transition-transform duration-300">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#C2410C] font-semibold">
              <span>ANGOLAMARKET ACADEMY</span>
              <span>PDF + VÍDEO</span>
            </div>
            <div>
              <BookOpen className="w-7 h-7 text-[#14171F] mb-2" strokeWidth={1.6} />
              <div className="font-display text-sm font-bold text-[#14171F] leading-tight line-clamp-3">
                {product.title}
              </div>
            </div>
            <div className="border-t border-[#E7E5E0] pt-2 text-[10px] text-[#57534E] font-medium">
              Edição Angola 2026
            </div>
          </div>
        </div>
      );
    }

    if (variant === 'skincare') {
      return (
        <div className="relative w-full h-full flex items-center justify-center bg-gradient-to-br from-[#F4EFEA] via-[#EBE4DC] to-[#E2D8CD] p-6">
          <div className="flex items-end gap-3">
            <div className="w-16 h-28 rounded-t-xl rounded-b-md bg-white border border-[#D6CFC5] flex flex-col items-center justify-center p-2 shadow-sm">
              <div className="w-5 h-3 bg-[#C2410C] rounded-t-sm -mt-5 mb-3" />
              <Sparkles className="w-5 h-5 text-[#C2410C] mb-1" strokeWidth={1.6} />
              <span className="text-[9px] font-mono text-[#14171F] tracking-tight">VIT-C 15%</span>
            </div>
            <div className="w-20 h-36 rounded-t-2xl rounded-b-md bg-[#1C212B] text-white flex flex-col items-center justify-center p-2 shadow-md">
              <div className="w-7 h-4 bg-[#D6CFC5] rounded-t-sm -mt-6 mb-4" />
              <span className="text-[10px] font-display font-bold tracking-tight text-center">
                ESSÊNCIA
              </span>
              <span className="text-[8px] text-white/70 mt-0.5">FPS 50 · 50ml</span>
            </div>
          </div>
        </div>
      );
    }

    if (variant === 'coffee') {
      return (
        <div className="relative w-full h-full flex items-center justify-center bg-gradient-to-br from-[#EFECE6] via-[#E6E2DA] to-[#DBD5CA] p-6">
          <div className="flex items-center gap-4">
            <div className="w-24 h-32 rounded-xl bg-gradient-to-b from-slate-200 to-slate-300 border border-slate-400/50 flex flex-col items-center justify-center shadow-sm">
              <Coffee className="w-8 h-8 text-[#14171F] mb-1" strokeWidth={1.6} />
              <span className="text-[10px] font-mono text-[#14171F] font-semibold">INOX 304</span>
            </div>
            <div className="w-14 h-20 rounded-lg bg-[#292524] border border-[#44403C] flex flex-col items-center justify-center text-white shadow-sm">
              <span className="text-[9px] font-mono text-[#F97316]">MOEDOR</span>
              <span className="text-[9px] text-white/75 mt-1">CERÂMICA</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#F3F1EC] to-[#E7E3DA] p-6 text-center">
        <Package className="w-10 h-10 text-[#78716C] mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#57534E] line-clamp-2 max-w-[180px]">
          {product.title}
        </span>
      </div>
    );
  };

  return <div className={`relative overflow-hidden ${className}`}>{renderIllustration()}</div>;
}
