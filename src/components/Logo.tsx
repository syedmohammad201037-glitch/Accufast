import React from 'react';
import BgImage from './BgImage';

/**
 * Accufast brand logo, drawn with a CSS background image.
 * - variant "full": icon + wordmark, "mark": icon only
 * - tone "dark" (default): black artwork for light backgrounds
 * - tone "light": white artwork for dark backgrounds (e.g. the dark sidebar / dark landing sections)
 */
interface LogoProps {
  variant?: 'full' | 'mark';
  tone?: 'dark' | 'light';
  className?: string;
  alt?: string;
}

const RATIO = { full: 524 / 82, mark: 171 / 80 };

export default function Logo({ variant = 'full', tone = 'dark', className = 'h-7', alt = 'Accufast' }: LogoProps) {
  const base = variant === 'mark' ? '/brand/mark' : '/brand/logo';
  return (
    <BgImage
      src={`${base}-${tone}.png`}
      alt={alt}
      ratio={RATIO[variant]}
      fit="contain"
      className={`inline-block shrink-0 select-none ${className}`}
    />
  );
}
