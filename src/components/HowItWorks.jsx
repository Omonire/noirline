const STEPS = [
  {
    title: 'A call comes in',
    text: 'Twilio answers your number and fetches TwiML from /api/voice. The greeting already uses this caller\'s name from Neon.',
  },
  {
    title: 'Twilio does the voice',
    text: 'Conversation Relay listens through Deepgram, speaks through ElevenLabs, lets the caller interrupt, and sends each finished sentence to us as text over a WebSocket.',
  },
  {
    title: 'Marlowe thinks, with tools',
    text: 'Express streams the reply from OpenAI over /api/ws. Three tools let him check an accusation, save a name, and keep a note in Neon.',
  },
  {
    title: 'The case board updates',
    text: 'Every turn is saved as it is spoken, so this page and Marlowe\'s memory both show the call live — even after a reconnect.',
  },
];

const STACK = [
  'Twilio Conversation Relay',
  'OpenAI',
  'Neon Postgres',
  'Express + ws',
  'React + Vite',
  'Vercel Functions',
];

export default function HowItWorks({ data }) {
  const checks = [
    {
      ok: Boolean(data?.database),
      label: 'Neon database',
      hint: 'Set DATABASE_URL, then run npm run db:setup.',
    },
    {
      ok: Boolean(data?.llm),
      label: 'AI brain',
      hint: 'Set OPENAI_API_KEY. Any OpenAI-compatible provider also works.',
    },
    {
      ok: Boolean(data?.twilioAuth),
      label: 'Twilio signature check',
      hint: 'Set TWILIO_AUTH_TOKEN so only Twilio can call the line.',
    },
    {
      ok: Boolean(data?.phoneNumber),
      label: 'Twilio number on the page',
      hint: 'Set DEMO_PHONE_NUMBER to the number callers dial.',
    },
  ];
  const missing = checks.filter((check) => !check.ok);

  return (
    <section className="section section-alt" id="how">
      <div className="wrap">
        <div className="section-head">
          <div>
            <p className="overline">04 — How the line works</p>
            <h2>One deploy. One server. A phone call on the other end.</h2>
          </div>
          <p className="section-note">
            The React app and the Express backend ship together on Vercel, with no second service to host or wire up.
          </p>
        </div>

        <ol className="steps">
          {STEPS.map((step, index) => (
            <li key={step.title} className="step">
              <span className="step-no" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>

        <ul className="stack" aria-label="Stack">
          {STACK.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>

        {missing.length > 0 && (
          <aside className="setup-card" aria-label="Setup checklist">
            <header>
              <span className="mono-label">Setup checklist</span>
              <span className="setup-count">
                {checks.length - missing.length} of {checks.length} ready
              </span>
            </header>
            <ul className="setup-list">
              {checks.map((check) => (
                <li key={check.label} className={check.ok ? 'is-ok' : 'is-missing'}>
                  <span className="setup-mark" aria-hidden="true">
                    {check.ok ? '✓' : '○'}
                  </span>
                  <div>
                    <strong>{check.label}</strong>
                    <p>{check.ok ? 'Ready.' : check.hint}</p>
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </section>
  );
}
