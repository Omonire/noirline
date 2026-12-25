import { useState } from 'react';

export default function Hero({ data }) {
  const [copied, setCopied] = useState(false);
  const phone = data?.phoneNumber;
  const cases = data?.cases || [];
  const stats = data?.stats || {};
  const openCase = cases.find((caseFile) => caseFile.solved === 0) || cases[0] || null;

  const copyNumber = async () => {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard not available; the number is on screen to copy by hand
    }
  };

  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <p className="overline">Track 2 · The Voice-First NPC · Twilio Voice AI Hackathon</p>
          <h1>
            Call a detective. <em>Close the case.</em> He will remember your name.
          </h1>
          <p className="lede">
            Noirline is a 1940s private eye who answers the phone, walks you through a case file, and knows when you
            are bluffing. Hang up and call back — Marlowe Vance picks up right where you left off.
          </p>
          <div className="hero-actions">
            {phone ? (
              <a className="btn btn-primary" href={`tel:${phone}`}>
                <span className="btn-dot" aria-hidden="true" />
                Call {phone}
              </a>
            ) : (
              <span className="btn btn-primary is-disabled" aria-disabled="true">
                Number pending
              </span>
            )}
            <a className="btn btn-ghost" href="#cases">
              Read the case files
            </a>
          </div>
          {!phone && (
            <p className="hero-note">
              Set <code>DEMO_PHONE_NUMBER</code> to your Twilio number and it shows up here.
            </p>
          )}
          <ul className="hero-tags" aria-label="Built with">
            <li>Twilio Conversation Relay</li>
            <li>ElevenLabs voice</li>
            <li>OpenAI tools</li>
            <li>Neon memory</li>
          </ul>
        </div>

        <aside className="line-card" aria-label="The night line">
          <div className="line-card-top">
            <span className="mono-label">The night line</span>
            <span className={`live-pill ${stats.liveCalls > 0 ? 'is-live' : ''}`}>
              <span className="dot" aria-hidden="true" />
              {stats.liveCalls > 0 ? `${stats.liveCalls} live` : 'standing by'}
            </span>
          </div>

          <div className="phone-row">
            <span className="phone-number">{phone || '+1 ··· ··· ····'}</span>
            {phone && (
              <button type="button" className="copy-btn" onClick={copyNumber}>
                {copied ? 'Copied' : 'Copy'}
              </button>
            )}
          </div>
          <p className="line-card-hint">Dial it from any phone. Marlowe answers on the first ring.</p>

          <dl className="line-facts">
            <div>
              <dt>Detective</dt>
              <dd>Marlowe Vance</dd>
            </div>
            <div>
              <dt>On the desk</dt>
              <dd>{openCase ? openCase.title : '—'}</dd>
            </div>
            <div>
              <dt>Cases closed</dt>
              <dd>{stats.solvedCalls ?? 0}</dd>
            </div>
            <div>
              <dt>Callers on file</dt>
              <dd>{stats.callers ?? 0}</dd>
            </div>
          </dl>

          <p className="line-card-tip">
            First time? Start with the Vogue Ballroom. Ask him about the violet cologne.
          </p>
        </aside>
      </div>
    </section>
  );
}
