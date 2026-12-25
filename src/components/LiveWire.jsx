import { useEffect, useRef } from 'react';
import { formatTime } from '../lib.js';

export default function LiveWire({ data }) {
  const calls = data?.calls || [];
  const active = calls.find((call) => call.live) || calls[0] || null;
  const others = calls.filter((call) => !active || call.id !== active.id).slice(0, 6);
  const scroller = useRef(null);
  const turnCount = active?.turns?.length || 0;

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [turnCount, active?.id]);

  return (
    <section className="section" id="wire">
      <div className="wrap">
        <div className="section-head">
          <div>
            <p className="overline">01 — The live wire</p>
            <h2>Your call shows up here while you are still talking.</h2>
          </div>
          <p className="section-note">
            Every line is saved to Neon as it is spoken. This board refreshes every few seconds.
          </p>
        </div>

        <div className="wire-grid">
          <article className={`wire-screen ${active?.live ? 'is-live' : ''}`} aria-live="polite">
            <header className="wire-head">
              <div>
                <span className="mono-label">
                  {active?.live ? 'On the line now' : active ? 'Last call' : 'The line is quiet'}
                </span>
                <h3>{active ? active.caseTitle || 'Night line' : 'Waiting for a call'}</h3>
              </div>
              {active && (
                <div className="wire-meta">
                  <span>
                    {active.callerName || 'Unknown caller'} · {active.caller}
                  </span>
                  <span>{formatTime(active.startedAt)}</span>
                </div>
              )}
            </header>

            <div className="wire-turns" ref={scroller}>
              {active && active.turns?.length > 0 ? (
                active.turns.map((turn, index) => (
                  <div key={`${active.id}-${index}`} className={`turn turn-${turn.role}`}>
                    <span className="turn-who">{turn.role === 'assistant' ? 'Marlowe' : 'Caller'}</span>
                    <p className="turn-text">{turn.text}</p>
                  </div>
                ))
              ) : (
                <div className="wire-empty">
                  <span className="wire-empty-mark" aria-hidden="true">
                    ☎
                  </span>
                  <p>Dial the night line and this window fills in live — every word, both sides of the call.</p>
                </div>
              )}
              {active?.live && (
                <div className="turn turn-live">
                  <span className="turn-who">Line</span>
                  <p className="turn-text">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </p>
                </div>
              )}
            </div>
          </article>

          <aside className="call-log">
            <header className="log-head">
              <span className="mono-label">Call log</span>
              <span className="log-total">{data?.stats?.totalCalls ?? 0} on record</span>
            </header>
            {others.length > 0 ? (
              <ul className="log-list">
                {others.map((call) => (
                  <li key={call.id} className="log-item">
                    <div className="log-main">
                      <span className="log-caller">{call.callerName || 'Anonymous caller'}</span>
                      <span className="log-phone">{call.caller}</span>
                    </div>
                    <span className="log-case">{call.caseTitle}</span>
                    <span
                      className={`chip ${call.live ? 'chip-live' : call.solved ? 'chip-solved' : 'chip-closed'}`}
                    >
                      {call.live ? 'live' : call.solved ? 'solved' : call.status === 'failed' ? 'dropped' : 'closed'}
                    </span>
                    <span className="log-time">{formatTime(call.startedAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="log-empty">No other calls yet. The night is young.</p>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
