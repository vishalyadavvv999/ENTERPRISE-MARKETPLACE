import React, { useEffect, useState } from 'react';
import { useResolvedMediaUrl } from '../../services/mediaResolver';

interface ResolvedImgProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallback?: React.ReactNode;
}

export const ResolvedImg: React.FC<ResolvedImgProps> = ({
  src,
  alt = '',
  className = '',
  fallback = null,
  onError,
  ...rest
}) => {
  const { resolvedUrl, loading } = useResolvedMediaUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUrl, src]);

  if (loading && !resolvedUrl) {
    return (
      <div
        className={`animate-pulse bg-slate-200/80 ${className}`}
        aria-label={alt || 'Loading media'}
      />
    );
  }

  if (!resolvedUrl || failed) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      className={className}
      onError={(e) => {
        setFailed(true);
        onError?.(e);
      }}
      {...rest}
    />
  );
};
