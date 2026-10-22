import React, { useEffect, useRef } from 'react';
import { motion, useScroll, useTransform, useSpring, useMotionValue } from 'motion/react';

interface ParallaxAbstractBgProps {
  variant?: 'hero' | 'section' | 'subtle' | 'cta';
  className?: string;
  showArt?: boolean;
}

export default function ParallaxAbstractBg({
  variant = 'hero',
  className = '',
  showArt = true,
}: ParallaxAbstractBgProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Mouse parallax
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { damping: 28, stiffness: 70, mass: 0.7 };
  const smoothMouseX = useSpring(mouseX, springConfig);
  const smoothMouseY = useSpring(mouseY, springConfig);

  const glowX = useTransform(smoothMouseX, [-1, 1], [-40, 40]);
  const glowY = useTransform(smoothMouseY, [-1, 1], [-30, 30]);

  const floatX = useTransform(smoothMouseX, [-1, 1], [30, -30]);
  const floatY = useTransform(smoothMouseY, [-1, 1], [25, -25]);

  // Scroll parallax
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });

  const scrollY1 = useTransform(scrollYProgress, [0, 1], [-30, 50]);
  const scrollY2 = useTransform(scrollYProgress, [0, 1], [40, -60]);
  const scrollRotate = useTransform(scrollYProgress, [0, 1], [0, 25]);
  const scrollCounterRotate = useTransform(scrollYProgress, [0, 1], [0, -35]);
  const beamY = useTransform(scrollYProgress, [0, 1], ['-20%', '120%']);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const { innerWidth, innerHeight } = window;
      const x = (e.clientX / innerWidth) * 2 - 1;
      const y = (e.clientY / innerHeight) * 2 - 1;
      mouseX.set(x);
      mouseY.set(y);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [mouseX, mouseY]);

  const gridPatternId = `cyber-grid-${variant}`;
  const radialMaskId = `radial-mask-${variant}`;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full overflow-hidden select-none transition-colors duration-200 ${className}`}
    >
      {/* 1. Soft Ambient Space Gradient Foundation (Only if not CTA variant) */}
      {variant !== 'cta' && (
        <div className="absolute inset-0 bg-gradient-to-b from-[#FAFAFA] via-[#F4F4F4] to-[#E5E5E5]/60 -z-20 transition-colors duration-200" />
      )}

      {/* 2. Dynamic Luminous Aurora Nebulas (Mouse + Scroll responsive) */}
      <motion.div
        style={{ x: glowX, y: glowY }}
        className="absolute inset-0 -z-10 w-full h-full overflow-hidden"
      >
        {variant === 'hero' && (
          <>
            {/* Central Soft Sapphire Core Flare */}
            <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[700px] sm:w-[1000px] h-[450px] sm:h-[600px] rounded-full bg-gradient-to-b from-blue-500/10 via-indigo-500/8 to-transparent blur-[120px] pointer-events-none" />
            
            {/* Soft cyan highlight beam */}
            <div className="absolute top-20 left-[15%] w-[380px] h-[380px] rounded-full bg-cyan-500/8 blur-[100px] pointer-events-none" />
            
            {/* Soft Royal Accent */}
            <div className="absolute top-32 right-[12%] w-[420px] h-[420px] rounded-full bg-blue-500/8 blur-[110px] pointer-events-none" />

            {/* Bottom Horizon Glow */}
            <div className="absolute -bottom-40 left-1/2 -translate-x-1/2 w-[900px] h-[300px] rounded-full bg-indigo-500/8 blur-[130px] pointer-events-none" />
          </>
        )}

        {variant === 'section' && (
          <>
            <div className="absolute top-1/4 -left-20 w-[500px] h-[500px] rounded-full bg-blue-500/8 blur-[120px] pointer-events-none" />
            <div className="absolute bottom-1/4 -right-20 w-[550px] h-[550px] rounded-full bg-indigo-500/8 blur-[130px] pointer-events-none" />
          </>
        )}

        {variant === 'subtle' && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[500px] rounded-full bg-blue-500/6 blur-[120px] pointer-events-none" />
        )}

        {variant === 'cta' && (
          <>
            <div className="absolute -top-20 -left-20 w-80 h-80 rounded-full bg-blue-500/25 blur-3xl" />
            <div className="absolute -bottom-20 -right-20 w-96 h-96 rounded-full bg-indigo-500/25 blur-3xl" />
          </>
        )}
      </motion.div>

      {/* 3. Cybernetic Precision Dot-and-Crosshair Grid (100% full width, seamlessly masked) */}
      <div className="absolute inset-0 w-full h-full -z-10 opacity-40 [mask-image:radial-gradient(ellipse_85%_70%_at_50%_45%,black_20%,transparent_80%)]">
        <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id={gridPatternId} width="48" height="48" patternUnits="userSpaceOnUse">
              {/* Subtle grid lines */}
              <path d="M 48 0 L 0 0 0 48" fill="none" stroke="rgba(128, 128, 128, 0.10)" strokeWidth="0.75" />
              {/* Micro intersection dot */}
              <circle cx="0" cy="0" r="1" fill="rgba(96, 165, 250, 0.3)" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${gridPatternId})`} />
        </svg>
      </div>

      {/* 4. Interactive Geometric Constellation Rings & Celestial Circles */}
      {showArt && variant === 'hero' && (
        <motion.div
          style={{ x: floatX, y: scrollY1 }}
          className="absolute inset-0 -z-10 overflow-hidden"
        >
          {/* Top Left Rotating Orbital Ring */}
          <motion.div
            style={{ rotate: scrollRotate }}
            className="absolute top-20 left-[2%] sm:left-[6%] w-72 h-72 sm:w-96 sm:h-96 opacity-20 pointer-events-none hidden md:block"
          >
            <svg viewBox="0 0 400 400" className="w-full h-full" fill="none">
              <circle cx="200" cy="200" r="180" stroke="#3b82f6" strokeWidth="1" strokeDasharray="4 8" />
              <circle cx="200" cy="200" r="140" stroke="#60a5fa" strokeWidth="0.75" strokeOpacity="0.6" />
              <circle cx="200" cy="200" r="95" stroke="#93c5fd" strokeWidth="1.5" strokeDasharray="30 180" strokeLinecap="round" />
              <circle cx="340" cy="200" r="4" fill="#60a5fa" />
              <circle cx="200" cy="60" r="3" fill="#3b82f6" />
            </svg>
          </motion.div>

          {/* Top Right Counter-Rotating Astrolabe Ring */}
          <motion.div
            style={{ rotate: scrollCounterRotate }}
            className="absolute top-36 right-[2%] sm:right-[5%] w-80 h-80 sm:w-[440px] sm:h-[440px] opacity-20 pointer-events-none hidden md:block"
          >
            <svg viewBox="0 0 400 400" className="w-full h-full" fill="none">
              <circle cx="200" cy="200" r="190" stroke="#6366f1" strokeWidth="0.75" strokeDasharray="2 6" />
              <circle cx="200" cy="200" r="150" stroke="#3b82f6" strokeWidth="1" />
              <path d="M 200 50 A 150 150 0 0 1 350 200" stroke="#60a5fa" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="200" cy="50" r="5" fill="#93c5fd" />
              <circle cx="350" cy="200" r="3.5" fill="#818cf8" />
            </svg>
          </motion.div>
        </motion.div>
      )}

      {/* 5. Laser Light Sweep Beam */}
      <motion.div
        style={{ top: beamY }}
        className="absolute left-0 right-0 h-px bg-gradient-to-r from-transparent via-blue-500/40 to-transparent -z-10"
      />

      {/* 6. Subtle Star Dust Particles (Crisp, static & fast CSS shimmer) */}
      <div className="absolute inset-0 w-full h-full -z-10 opacity-35 [mask-image:radial-gradient(ellipse_75%_75%_at_50%_50%,black_30%,transparent_90%)]">
        <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          <circle cx="15%" cy="18%" r="1" fill="#60a5fa" />
          <circle cx="28%" cy="12%" r="1.5" fill="#ffffff" opacity="0.8" />
          <circle cx="42%" cy="24%" r="1" fill="#93c5fd" />
          <circle cx="68%" cy="16%" r="1.5" fill="#ffffff" opacity="0.7" />
          <circle cx="82%" cy="22%" r="1" fill="#60a5fa" />
          <circle cx="88%" cy="38%" r="1.2" fill="#818cf8" />
          <circle cx="12%" cy="65%" r="1.2" fill="#93c5fd" />
          <circle cx="22%" cy="78%" r="1.5" fill="#ffffff" opacity="0.6" />
          <circle cx="75%" cy="70%" r="1" fill="#60a5fa" />
          <circle cx="85%" cy="82%" r="1.5" fill="#93c5fd" />
          <circle cx="50%" cy="88%" r="1.2" fill="#ffffff" opacity="0.7" />
        </svg>
      </div>

      {/* 7. Subtle Vignette Edge Guard - Dark mode only */}
      <div className="absolute inset-0 -z-5 pointer-events-none hidden bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(18,20,31,0.5)_80%,rgba(18,20,31,0.9)_100%)]" />
    </div>
  );
}
