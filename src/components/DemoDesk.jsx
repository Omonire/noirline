import { useState } from 'react';

const STARTER = "I'm ready. Tell me about the case.";

export default function DemoDesk() {
  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [caseInfo, setCaseInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async (text) => {
    const clean = String(text || '').trim();
    if (!clean || busy) return;
    setBusy(true); setError(''); setDraft('');
    setMessages((current) => [...current, { role: 'user', text: clean }]);
    try {
      const response = await fetch('/api/demo-chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ message: clean, session }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'The line is unavailable.');
      setSession({ turns: data.turns, caller: data.caller, caseId: data.caseId, caseFresh: data.caseFresh, caseNonce: data.caseNonce });
      setMessages(data.turns.filter((turn) => ['user', 'assistant'].includes(turn.role)));
      setCaseInfo(data.case);
    } catch (err) {
      setError(err.message || 'Could not reach Marlowe. Try again.');
    } finally { setBusy(false); }
  };

  const reset = () => { setSession(null); setMessages([]); setCaseInfo(null); setDraft(''); setError(''); };

  return (
    <section className="section demo-section" id="demo">
      <div className="wrap">
        <div className="section-head">
          <div><p className="overline">00 — The test room</p><h2>Meet the detective before you call.</h2></div>
          <p className="section-note">A text-only test desk powered by the same Marlowe agent and case files. No phone number or call minutes required.</p>
        </div>
        <div className="demo-grid">
          <aside className="demo-case">
            <span className="mono-label">Current case file</span><div className="demo-stamp">CONFIDENTIAL</div>
            <h3>{caseInfo?.title || 'The Vanishing at the Vogue'}</h3>
            <p className="demo-location">{caseInfo ? `${caseInfo.year} · ${caseInfo.location}` : '1947 · The Vogue Ballroom, Chicago'}</p>
            <div className="demo-rule" /><span className="mono-label">Your assignment</span>
            <p>{caseInfo?.mission || 'A sapphire necklace vanished during the midnight waltz. Find out who took it.'}</p>
            <div className="demo-footnote">Marlowe Vance · Private inquiry office</div>
          </aside>
          <div className="demo-chat">
            <header className="demo-chat-head"><div className="demo-avatar">MV</div><div><strong>Marlowe Vance</strong><span>Private eye · Chicago, 1947</span></div><span className="demo-status"><i />{busy ? 'Thinking' : 'On the line'}</span></header>
            <div className="demo-messages" aria-live="polite" aria-label="Conversation with Marlowe">
              {messages.length === 0 ? (
                <div className="demo-empty"><span className="mono-label">The night line is open</span><p>Send a message to get started. Marlowe will brief you on the first case.</p><button className="btn btn-primary" type="button" disabled={busy} onClick={() => send(STARTER)}>Open the case file</button></div>
              ) : messages.map((item, index) => (
                <article className={`demo-message demo-${item.role}`} key={`${index}-${item.role}`}><span>{item.role === 'assistant' ? 'MARLOWE' : 'YOU'}</span><p>{item.text}</p></article>
              ))}
              {busy && <div className="demo-thinking"><i /><i /><i /> Marlowe is thinking…</div>}
            </div>
            <form className="demo-compose" onSubmit={(event) => { event.preventDefault(); send(draft); }}>
              <input aria-label="Message Marlowe" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask about the suspects, clues, or timeline…" maxLength={1000} disabled={busy} />
              <button className="btn btn-primary" type="submit" disabled={busy || !draft.trim()}>Send</button>
            </form>
            {error && <p className="demo-error" role="alert">{error}</p>}
            <div className="demo-chat-foot"><span>Text test · No phone charges</span><button type="button" onClick={reset}>Start over</button></div>
          </div>
        </div>
      </div>
    </section>
  );
}
