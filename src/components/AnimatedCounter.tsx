import { useEffect, useState } from 'react';
import { animate } from 'motion/react';
import { formatCurrency } from '../lib/utils';

interface AnimatedCounterProps {
  value: number;
  currency?: string;
  className?: string;
}

export default function AnimatedCounter({ value, currency = 'USD', className = '' }: AnimatedCounterProps) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const controls = animate(0, value, {
      duration: 0.8,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplayValue(latest),
    });
    return () => controls.stop();
  }, [value]);

  const formatted = formatCurrency(displayValue, currency);
  const fullTitle = formatCurrency(value, currency);

  return (
    <span
      className={`font-mono font-bold tabular-nums inline-block max-w-full truncate align-bottom ${className}`}
      title={fullTitle}
    >
      {formatted}
    </span>
  );
}

