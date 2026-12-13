import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { useResolvedImageUrl } from '../utils/image';

interface ResolvedImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallbackSrc?: string;
}

export function ResolvedImage({
  src,
  fallbackSrc = '',
  alt = '',
  className = '',
  onError,
  ...rest
}: ResolvedImageProps) {
  const { resolvedSrc, isLoading } = useResolvedImageUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc, src]);

  const effectiveSrc = !failed && resolvedSrc ? resolvedSrc : fallbackSrc;

  if (isLoading && !effectiveSrc) {
    return <div className={`bg-[#EBF1FC] animate-pulse ${className}`} aria-hidden="true" />;
  }

  if (!effectiveSrc) {
    return null;
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={(e) => {
        setFailed(true);
        onError?.(e);
      }}
      {...rest}
    />
  );
}
