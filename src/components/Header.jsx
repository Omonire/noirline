export default function Header({ data }) {
  const live = (data?.stats?.liveCalls || 0) > 0;
  const hasLine = Boolean(data?.phoneNumber);

  return (
    <header className="topbar">
      <div className="wrap topbar-inner">
        <a className="brand" href="#top" aria-label="Noirline, back to top">
          <svg className="brand-mark" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="17" cy="17" r="10.5" fill="none" stroke="currentColor" strokeWidth="3.2" />
            <line x1="25" y1="25" x2="35" y2="35" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
          </svg>
          <span className="brand-text">
            <span className="brand-name">NOIRLINE</span>
            <span className="brand-sub">Private eye on the line</span>
          </span>
        </a>

        <nav className="nav" aria-label="Sections">
          <a href="#wire">Live wire</a>
          <a href="#cases">Case files</a>
          <a href="#callers">Callers</a>
          <a href="#how">How it works</a>
        </nav>

        <div className={`line-chip ${live ? 'is-live' : hasLine ? 'is-open' : ''}`}>
          <span className="dot" aria-hidden="true" />
          {live ? 'On the line now' : hasLine ? 'Line open' : 'Setup pending'}
        </div>
      </div>
    </header>
  );
}
