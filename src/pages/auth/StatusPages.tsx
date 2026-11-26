import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Home, RefreshCw } from 'lucide-react';
import Logo from '../../components/Logo';

/* Illustration pages (404 / 500 / maintenance / coming soon).
   Artwork is cropped from the DreamsPOS design and lives in /public/illustrations. */

function StatusLayout({ image, title, text, children, embedded }: { image: string; title: string; text: string; children?: React.ReactNode; embedded?: boolean }) {
  return (
    <div className={`${embedded ? 'min-h-[70vh]' : 'min-h-screen'} bg-[#F7F7F7] flex flex-col items-center justify-center px-6 py-10 text-center font-sans`}>
      <img src={image} alt="" className="w-full max-w-[560px] max-h-[52vh] object-contain select-none" draggable={false} />
      <h1 className="text-[22px] font-bold text-text-main mt-4">{title}</h1>
      <p className="text-[14px] text-text-muted mt-1.5 max-w-sm">{text}</p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">{children}</div>
    </div>
  );
}

const orangeBtn = 'inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-bright text-white text-[14px] font-semibold transition-colors cursor-pointer';

export function NotFound({ embedded }: { embedded?: boolean }) {
  const nav = useNavigate();
  return (
    <StatusLayout embedded={embedded} image="/illustrations/error-404.jpg" title="Oops, something went wrong" text="Error 404. This page was not found.">
      <button onClick={() => nav('/app')} className={orangeBtn}><Home className="w-4 h-4" />Back to Dashboard</button>
    </StatusLayout>
  );
}

export function ServerError() {
  const nav = useNavigate();
  return (
    <StatusLayout image="/illustrations/error-500.jpg" title="Oops, something went wrong" text="Server error 500. Please try again later.">
      <button onClick={() => window.location.reload()} className={orangeBtn}><RefreshCw className="w-4 h-4" />Try again</button>
      <button onClick={() => nav('/app')} className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-brand-navy text-white text-[14px] font-semibold cursor-pointer"><Home className="w-4 h-4" />Dashboard</button>
    </StatusLayout>
  );
}

export function Maintenance() {
  const nav = useNavigate();
  return (
    <StatusLayout image="/illustrations/maintenance.jpg" title="We are under maintenance" text="We will be back soon.">
      <button onClick={() => nav('/app')} className={orangeBtn}><Home className="w-4 h-4" />Back to Dashboard</button>
    </StatusLayout>
  );
}

/** ?until=2026-12-31 sets the launch date; defaults to 30 days from now. */
export function ComingSoon() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [target] = useState(() => {
    const u = Date.parse(params.get('until') || '');
    return Number.isFinite(u) ? u : Date.now() + 30 * 86400_000;
  });
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const diff = Math.max(0, target - now);
  const parts: [string, number][] = [
    ['Days', Math.floor(diff / 86400_000)],
    ['Hrs', Math.floor(diff / 3600_000) % 24],
    ['Min', Math.floor(diff / 60_000) % 60],
    ['Sec', Math.floor(diff / 1000) % 60],
  ];
  return (
    <div className="min-h-screen grid place-items-center px-4 py-10 bg-cover bg-center font-sans" style={{ backgroundImage: "url('/illustrations/coming-soon-bg.jpg')" }}>
      <div className="w-full max-w-[640px] rounded-lg bg-white/90 backdrop-blur-sm p-8 sm:p-10 text-center shadow-lg">
        <div className="flex justify-center mb-5"><Logo className="h-9" /></div>
        <p className="text-[18px] font-semibold text-text-main">Our website is</p>
        <h1 className="text-[40px] sm:text-[52px] font-extrabold leading-tight">
          <span className="text-brand-primary">COMING</span> <span className="text-brand-navy">SOON</span>
        </h1>
        <p className="text-[14px] text-text-muted mt-1">Please check back later.</p>
        <div className="mt-6 flex items-start justify-center gap-3 sm:gap-4" role="timer" aria-label="Time until launch">
          {parts.map(([label, v], i) => (
            <React.Fragment key={label}>
              <div className="text-center">
                <div className="w-14 sm:w-16 h-14 sm:h-16 rounded-lg bg-white border border-border-subtle grid place-items-center text-[22px] font-bold text-text-main tabular-nums shadow-xs">{String(v).padStart(2, '0')}</div>
                <div className="text-[12px] text-text-muted mt-1">{label}</div>
              </div>
              {i < 3 && <span className="text-text-muted mt-4 sm:mt-5">:</span>}
            </React.Fragment>
          ))}
        </div>
        <button onClick={() => nav('/')} className={`${orangeBtn} mt-8`}><Home className="w-4 h-4" />Back to Home</button>
      </div>
    </div>
  );
}
