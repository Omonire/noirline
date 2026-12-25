import { useCallback, useEffect, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import Hero from './components/Hero.jsx';
import DemoDesk from './components/DemoDesk.jsx';
import LiveWire from './components/LiveWire.jsx';
import CaseFiles from './components/CaseFiles.jsx';
import CallBook from './components/CallBook.jsx';
import HowItWorks from './components/HowItWorks.jsx';
import Footer from './components/Footer.jsx';

const EMPTY = {
  ok: false,
  cases: [],
  calls: [],
  callers: [],
  stats: { totalCalls: 0, solvedCalls: 0, callers: 0, liveCalls: 0 },
};

export default function App() {
  const [data, setData] = useState(EMPTY);
  const [status, setStatus] = useState('loading'); // loading | ready | offline
  const statusRef = useRef(status);
  statusRef.current = status;

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard', { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const json = await res.json();
      setData((prev) => ({ ...prev, ...json }));
      setStatus('ready');
    } catch {
      if (statusRef.current !== 'ready') setStatus('offline');
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 2500);
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  return (
    <div className="site" id="top">
      <div className="grain" aria-hidden="true" />
      <Header data={data} />
      {status === 'ready' && data.warning && (
        <div className="banner" role="status">
          <span className="banner-dot" aria-hidden="true" />
          {data.warning}
        </div>
      )}
      <main>
        <Hero data={data} />
        <DemoDesk />
        <LiveWire data={data} />
        <CaseFiles data={data} />
        <CallBook data={data} />
        <HowItWorks data={data} />
      </main>
      <Footer />
      {status === 'offline' && <div className="toast">The line to the server dropped. Retrying…</div>}
    </div>
  );
}
