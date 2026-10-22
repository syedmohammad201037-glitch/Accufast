import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Camera,
  ScanBarcode,
  Search,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Zap,
  Volume2,
  VolumeX,
  Package,
  Layers
} from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { useInventoryStore } from '../store/useInventoryStore';
import type { Product } from '../types';
import { playScanBeep } from '../lib/sound-utils';
import { formatCurrency } from '../lib/utils';
import { useAuthStore } from '../store/useAuthStore';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcode: string, product?: Product) => void;
  title?: string;
  subtitle?: string;
  allowContinuous?: boolean;
}

export default function BarcodeScannerModal({
  isOpen,
  onClose,
  onScan,
  title = 'Barcode & QR Scanner',
  subtitle = 'Scan with device camera or enter code manually',
  allowContinuous = true
}: BarcodeScannerModalProps) {
  const { products } = useInventoryStore();
  const { tenant } = useAuthStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);

  const [hasCamera, setHasCamera] = useState<boolean | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [continuousMode, setContinuousMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastScanned, setLastScanned] = useState<{
    barcode: string;
    product?: Product;
    timestamp: number;
  } | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);

  // Initialize and clean up camera reader
  useEffect(() => {
    if (!isOpen) {
      cleanupScanner();
      setLastScanned(null);
      return;
    }

    startScanner();

    return () => {
      cleanupScanner();
    };
  }, [isOpen]);

  const cleanupScanner = () => {
    try {
      if (readerRef.current) {
        // ZXing controls
        readerRef.current = null;
      }
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((t) => t.stop());
        videoRef.current.srcObject = null;
      }
      setTrack(null);
    } catch (e) {
      console.error('Error stopping scanner:', e);
    }
  };

  const startScanner = async () => {
    setCameraError(null);
    setHasCamera(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera streaming not supported on this browser or device.');
      }

      const reader = new BrowserMultiFormatReader();
      readerRef.current = reader;

      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();

        const videoTrack = stream.getVideoTracks()[0];
        setTrack(videoTrack || null);
        setHasCamera(true);

        // Decode from video stream continuously
        reader.decodeFromVideoElement(videoRef.current, (result, error) => {
          if (result) {
            const text = result.getText().trim();
            if (text) {
              handleDetectedCode(text);
            }
          }
        });
      }
    } catch (err: any) {
      console.warn('Barcode camera access warning:', err);
      setHasCamera(false);
      setCameraError(err.message || 'Unable to access camera. You can still enter barcodes manually.');
    }
  };

  const toggleTorch = async () => {
    if (!track) return;
    try {
      const capabilities = (track.getCapabilities && track.getCapabilities()) as any;
      if (capabilities && capabilities.torch) {
        const nextState = !torchOn;
        await track.applyConstraints({
          advanced: [{ torch: nextState }]
        } as any);
        setTorchOn(nextState);
      }
    } catch (e) {
      console.error('Torch toggle failed:', e);
    }
  };

  const handleDetectedCode = (code: string) => {
    const cleanCode = code.trim();
    if (!cleanCode) return;

    // Prevent immediate duplicate firing within 1.5 seconds
    if (lastScanned && lastScanned.barcode === cleanCode && Date.now() - lastScanned.timestamp < 1500) {
      return;
    }

    // Match in inventory
    const matched = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === cleanCode.toLowerCase()) ||
        (p.sku && p.sku.toLowerCase() === cleanCode.toLowerCase()) ||
        p.id === cleanCode
    );

    if (soundEnabled) {
      playScanBeep(true);
    }

    setLastScanned({
      barcode: cleanCode,
      product: matched,
      timestamp: Date.now()
    });

    onScan(cleanCode, matched);

    if (!continuousMode && !allowContinuous) {
      onClose();
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDetectedCode(manualCode.trim());
    setManualCode('');
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-xl bg-bg-card rounded-3xl border border-border-subtle shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between bg-bg-alt/40">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center">
                <ScanBarcode className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-lg font-medium tracking-tight text-text-main">
                  {title}
                </h3>
                <p className="text-xs text-text-muted font-normal">{subtitle}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scanner Viewport Box */}
          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="relative w-full aspect-video sm:aspect-[4/3] rounded-2xl bg-black overflow-hidden flex items-center justify-center border border-border-subtle">
              {hasCamera !== false ? (
                <>
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    muted
                    autoPlay
                    playsInline
                  />

                  {/* Aiming Reticle / Laser Viewfinder Box */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="relative w-64 h-40 sm:w-72 sm:h-48 border-2 border-brand-primary/80 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                      {/* Laser red scan line animation */}
                      <motion.div
                        className="w-full h-0.5 bg-rose-500 shadow-[0_0_10px_#f43f5e]"
                        animate={{ y: [0, 150, 0] }}
                        transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
                      />
                      {/* Corner marks */}
                      <div className="absolute -top-1 -left-1 w-4 h-4 border-t-4 border-l-4 border-white rounded-tl" />
                      <div className="absolute -top-1 -right-1 w-4 h-4 border-t-4 border-r-4 border-white rounded-tr" />
                      <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-4 border-l-4 border-white rounded-bl" />
                      <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-4 border-r-4 border-white rounded-br" />
                    </div>
                  </div>

                  {/* Top controls over video */}
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSoundEnabled(!soundEnabled)}
                      className="p-2 rounded-xl bg-black/50 text-white backdrop-blur-md hover:bg-black/70 transition-colors"
                      title={soundEnabled ? 'Mute beep' : 'Enable beep'}
                    >
                      {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-rose-400" />}
                    </button>
                    {track && (
                      <button
                        type="button"
                        onClick={toggleTorch}
                        className={`p-2 rounded-xl backdrop-blur-md transition-colors ${
                          torchOn ? 'bg-amber-400 text-black' : 'bg-black/50 text-white hover:bg-black/70'
                        }`}
                        title="Toggle Flashlight"
                      >
                        <Zap className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={startScanner}
                      className="p-2 rounded-xl bg-black/50 text-white backdrop-blur-md hover:bg-black/70 transition-colors"
                      title="Reload Camera"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-6 text-center space-y-3 max-w-sm">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
                    <Camera className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Camera Unavailable</h4>
                    <p className="text-xs text-neutral-400 mt-1">
                      {cameraError || 'Please allow camera permission or use manual barcode input below.'}
                    </p>
                  </div>
                  <button
                    onClick={startScanner}
                    className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 transition-colors inline-flex items-center gap-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                  </button>
                </div>
              )}
            </div>

            {/* Last Scanned Result Alert Box */}
            {lastScanned && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-3 shadow-sm"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md">
                        {lastScanned.barcode}
                      </span>
                      {lastScanned.product && (
                        <span className="text-[11px] font-bold text-emerald-700">
                          {formatCurrency(lastScanned.product.price || 0, tenant?.currency || 'PKR')}
                        </span>
                      )}
                    </div>
                    {lastScanned.product ? (
                      <p className="text-sm font-medium text-text-main truncate mt-1">
                        {lastScanned.product.name}
                      </p>
                    ) : (
                      <p className="text-xs text-text-muted mt-1">
                        Scanned code ready (Not in catalog, but registered).
                      </p>
                    )}
                    {lastScanned.product && (
                      <div className="flex items-center gap-3 text-[11px] text-text-muted mt-1 font-medium">
                        <span>SKU: {lastScanned.product.sku || 'N/A'}</span>
                        <span>•</span>
                        <span>Stock: {lastScanned.product.stockLevel ?? 0}</span>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* Manual / Hardware Gun Barcode Input */}
            <form onSubmit={handleManualSubmit} className="space-y-2">
              <label className="text-xs font-bold text-text-main uppercase tracking-wider block">
                Manual / Handheld Gun Input
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Type barcode or scan with USB gun..."
                    className="w-full pl-10 pr-4 py-2.5 bg-bg-alt/70 border border-border-subtle rounded-xl text-xs font-mono text-text-main focus:border-brand-primary focus:bg-bg-card transition-colors"
                    autoFocus
                  />
                </div>
                <button
                  type="submit"
                  disabled={!manualCode.trim()}
                  className="px-5 py-2.5 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shadow-sm shrink-0"
                >
                  Lookup
                </button>
              </div>
            </form>

            {/* Continuous Mode Toggle */}
            {allowContinuous && (
              <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs text-text-muted">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand-primary" />
                  <span className="font-medium text-text-main">Continuous Batch Scan Mode</span>
                </div>
                <button
                  type="button"
                  onClick={() => setContinuousMode(!continuousMode)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                    continuousMode
                      ? 'bg-brand-primary text-white'
                      : 'bg-bg-alt text-text-muted hover:bg-bg-card border border-border-subtle'
                  }`}
                >
                  {continuousMode ? 'Active (Keeps Scanning)' : 'Single Shot'}
                </button>
              </div>
            )}
          </div>

          {/* Footer Close */}
          <div className="px-6 py-3.5 bg-bg-alt/40 border-t border-border-subtle flex items-center justify-between">
            <span className="text-[11px] text-text-muted">
              Point camera at 1D Barcode (EAN, UPC, Code-128) or QR Code
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-bg-card hover:bg-bg-alt border border-border-subtle text-text-main rounded-xl text-xs font-bold transition-colors"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
