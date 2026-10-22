import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import './index.css';
import { initSmoothScroll } from './lib/smooth-scroll';
import './store/usePerformanceStore'; // applies saved graphics mode before first paint
import './store/useFavoritesStore';

initSmoothScroll();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

