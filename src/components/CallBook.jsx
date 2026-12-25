import { relativeTime } from '../lib.js';

export default function CallBook({ data }) {
  const callers = data?.callers || [];

  return (
    <section className="section" id="callers">
      <div className="wrap">
        <div className="section-head">
          <div>
            <p className="overline">03 — The book of callers</p>
            <h2>He keeps a name for everyone who calls.</h2>
          </div>
          <p className="section-note">
            Marlowe saves your name, his notes and the cases you closed in Neon. Call back and he picks the thread
            right back up.
          </p>
        </div>

        {callers.length > 0 ? (
          <div className="caller-grid">
            {callers.map((caller) => (
              <article key={caller.phone} className="caller-card">
                <div className="caller-avatar" aria-hidden="true">
                  {(caller.name || '?').trim().charAt(0).toUpperCase()}
                </div>
                <div className="caller-body">
                  <h3>{caller.name || 'Unnamed caller'}</h3>
                  <p className="caller-meta">
                    {caller.phone} · {caller.callCount} {caller.callCount === 1 ? 'call' : 'calls'} ·{' '}
                    {relativeTime(caller.lastCallAt)}
                  </p>
                  {caller.solvedTitles?.length > 0 ? (
                    <ul className="solved-chips">
                      {caller.solvedTitles.map((title) => (
                        <li key={title}>{title}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="caller-none">No case closed yet.</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-card">
            <h3>Nobody in the book yet.</h3>
            <p>Be the first name Marlowe writes down. Dial the night line and tell him what to call you.</p>
          </div>
        )}
      </div>
    </section>
  );
}
