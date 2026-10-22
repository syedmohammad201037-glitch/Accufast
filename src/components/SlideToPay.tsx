import React, { useRef, useState, useEffect } from 'react';
import { motion, useMotionValue, useTransform } from 'motion/react';
import { ArrowRight, Check, CreditCard, Banknote, Scale, Sparkles } from 'lucide-react';
import { cn } from '../lib/utils';

interface SlideToPayProps {
  onConfirm: () => void;
  disabled?: boolean;
  isProcessing?: boolean;
  totalText: string;
  method?: 'cash' | 'bank' | 'credit' | 'partial';
  label?: string;
  className?: string;
}

export default function SlideToPay({
  onConfirm,
  disabled = false,
  isProcessing = false,
  totalText,
  method = 'cash',
  label,
  className
}: SlideToPayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(300);
  const [isSuccess, setIsSuccess] = useState(false);
  const x = useMotionValue(0);

  const buttonWidth = 46;
  const maxDrag = Math.max(0, containerWidth - buttonWidth - 6);

  useEffect(() => {
    if (!containerRef.current) return;
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth);
      }
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Reset slider position when processing finishes or disabled changes
  useEffect(() => {
    if (!isProcessing) {
      x.set(0);
      setIsSuccess(false);
    }
  }, [isProcessing, x]);

  // Transform background opacity based on drag progress
  const progress = useTransform(x, [0, maxDrag || 1], [0, 1]);

  const handleDragEnd = (_: any, info: any) => {
    if (disabled || isProcessing) {
      x.set(0);
      return;
    }

    const currentX = x.get();
    if (currentX >= maxDrag * 0.8 || info.offset.x >= maxDrag * 0.8) {
      // Completed slide
      x.set(maxDrag);
      setIsSuccess(true);
      if (navigator.vibrate) {
        try { navigator.vibrate(50); } catch { /* ignore */ }
      }
      onConfirm();
    } else {
      // Snap back
      x.set(0);
    }
  };

  const getMethodStyle = () => {
    switch (method) {
      case 'bank':
        return {
          bg: 'bg-blue-600',
          track: 'bg-blue-950/20 border-blue-500/30',
          activeBg: 'bg-blue-600/30',
          icon: <CreditCard className="w-4 h-4 text-white" />,
          defaultText: 'Slide to Pay via Bank'
        };
      case 'credit':
        return {
          bg: 'bg-amber-600',
          track: 'bg-amber-950/20 border-amber-500/30',
          activeBg: 'bg-amber-600/30',
          icon: <Scale className="w-4 h-4 text-white" />,
          defaultText: 'Slide to Record Credit'
        };
      case 'partial':
        return {
          bg: 'bg-purple-600',
          track: 'bg-purple-950/20 border-purple-500/30',
          activeBg: 'bg-purple-600/30',
          icon: <Sparkles className="w-4 h-4 text-white" />,
          defaultText: 'Slide to Finalize Partial'
        };
      case 'cash':
      default:
        return {
          bg: 'bg-emerald-600',
          track: 'bg-emerald-950/20 border-emerald-500/30',
          activeBg: 'bg-emerald-600/30',
          icon: <Banknote className="w-4 h-4 text-white" />,
          defaultText: 'Slide to Finalize Cash'
        };
    }
  };

  const currentStyle = getMethodStyle();

  return (
    <div className={cn("relative w-full select-none", className)}>
      <div
        ref={containerRef}
        className={cn(
          "relative h-[48px] rounded-2xl border p-1 flex items-center overflow-hidden transition-all shadow-xs",
          currentStyle.track,
          disabled && "opacity-40 cursor-not-allowed",
          isProcessing && "pointer-events-none opacity-80"
        )}
      >
        {/* Dynamic sliding fill color */}
        <motion.div
          className={cn("absolute inset-y-0 left-0 rounded-xl transition-colors", currentStyle.bg)}
          style={{
            width: useTransform(progress, p => `${Math.min(100, Math.max(0, p * 100))}%`),
            opacity: 0.25
          }}
        />

        {/* Instruction Label & Price */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-12 z-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
            {isProcessing ? (
              <span className="inline-flex items-center gap-1.5 animate-pulse text-brand-primary">
                Processing Transaction...
              </span>
            ) : isSuccess ? (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <Check className="w-4 h-4" /> Confirmed!
              </span>
            ) : (
              <>
                <span className="opacity-90">{label || currentStyle.defaultText}</span>
                <span className="font-mono font-bold text-brand-primary">({totalText})</span>
              </>
            )}
          </span>
        </div>

        {/* Draggable Slider Handle */}
        <motion.div
          drag={disabled || isProcessing || isSuccess ? false : "x"}
          dragConstraints={{ left: 0, right: maxDrag }}
          dragElastic={0.08}
          dragMomentum={false}
          onDragEnd={handleDragEnd}
          style={{ x }}
          whileHover={{ scale: disabled ? 1 : 1.03 }}
          whileTap={{ scale: disabled ? 1 : 0.98 }}
          className={cn(
            "relative z-10 w-[42px] h-[40px] rounded-xl flex items-center justify-center shadow-md cursor-grab active:cursor-grabbing text-white transition-shadow",
            currentStyle.bg,
            disabled && "cursor-not-allowed shadow-none"
          )}
        >
          {isProcessing ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : isSuccess ? (
            <Check className="w-4 h-4 stroke-[3]" />
          ) : (
            <div className="flex items-center justify-center">
              {currentStyle.icon}
            </div>
          )}
        </motion.div>

        {/* Quick 1-tap fallback click area at the right edge */}
        {!disabled && !isProcessing && (
          <button
            type="button"
            onClick={onConfirm}
            title="Or click to instantly finalize"
            className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-text-muted hover:text-text-main hover:bg-bg-card/70 rounded-lg transition-all cursor-pointer z-10"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
