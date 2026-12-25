export default function CaseFiles({ data }) {
  const cases = data?.cases || [];

  return (
    <section className="section section-alt" id="cases">
      <div className="wrap">
        <div className="section-head">
          <div>
            <p className="overline">02 — The case files</p>
            <h2>Three locked rooms. One man on the phone who knows the truth.</h2>
          </div>
          <p className="section-note">
            Cases open in order. Solve one and the next file lands on Marlowe&apos;s desk — even in the same call.
            The clues below are here to help you test him; he will not read them out.
          </p>
        </div>

        <div className="case-grid">
          {cases.map((caseFile, index) => (
            <article key={caseFile.id} className="case-card">
              <header className="case-head">
                <span className="mono-label">File {String(index + 1).padStart(2, '0')}</span>
                <span className={`stamp ${caseFile.solved > 0 ? 'stamp-closed' : ''}`}>
                  {caseFile.solved > 0 ? `Closed ×${caseFile.solved}` : 'Open'}
                </span>
              </header>

              <h3>{caseFile.title}</h3>
              <p className="case-meta">
                {caseFile.year} · {caseFile.location}
              </p>

              <p className="case-client">
                <span>Client</span>
                {caseFile.client}
              </p>
              <p className="case-mission">{caseFile.mission}</p>
              <p className="case-stolen">{caseFile.stolen}</p>

              <ul className="suspect-list">
                {caseFile.suspects.map((suspect) => (
                  <li key={suspect.id}>
                    <strong>{suspect.name}</strong>
                    <span>{suspect.role}</span>
                  </li>
                ))}
              </ul>

              <details className="case-notes">
                <summary>Peek at the case notes ({caseFile.clues?.length || 0} clues)</summary>
                <ol>
                  {caseFile.clues.map((clue, clueIndex) => (
                    <li key={clueIndex}>{clue}</li>
                  ))}
                </ol>
              </details>

              <footer className="case-foot">
                <span>{caseFile.played} {caseFile.played === 1 ? 'call' : 'calls'}</span>
                <span>{caseFile.solved} solved</span>
              </footer>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
