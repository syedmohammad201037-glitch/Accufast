import React, { useEffect, useRef, useState } from 'react';

interface BgImageProps {
  src?: string;
  alt?: string;
  className?: string;
  /** background-size: 'cover' | 'contain' | '100% 100%' ... */
  fit?: string;
  /** background-position */
  position?: string;
  /** width / height of the artwork - needed when the box only has a height or a width (e.g. logos) */
  ratio?: number;
  onLoad?: () => void;
  style?: React.CSSProperties;
  key?: React.Key;
}

/**
 * Image drawn through CSS (`background-image: url(src)`) instead of an <img> tag.
 * Keeps layout stable (the box always exists), never shows the broken-image icon,
 * and lets the surrounding background colour act as the fallback when the file is missing.
 */
export default function BgImage({ src, alt = '', className = '', fit = 'cover', position = 'center', ratio, onLoad, style }: BgImageProps) {
  const [failed, setFailed] = useState(false);
  const onLoadRef = useRef(onLoad);
  onLoadRef.current = onLoad;

  useEffect(() => {
    if (!src) return;
    setFailed(false);
    const probe = new Image();
    probe.onload = () => onLoadRef.current?.();
    probe.onerror = () => setFailed(true);
    probe.src = src;
    return () => { probe.onload = null; probe.onerror = null; };
  }, [src]);

  return (
    <div
      role="img"
      aria-label={alt}
      className={`bg-no-repeat ${className}`}
      style={{
        backgroundImage: src && !failed ? `url("${src}")` : undefined,
        backgroundSize: fit,
        backgroundPosition: position,
        aspectRatio: ratio,
        ...style,
      }}
    />
  );
}
