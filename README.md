# Noirline

**Call a detective. Close the case. He will remember your name.**

Noirline is a voice-first NPC for the **Twilio Voice AI Hackathon — Track 2: The Voice-First NPC**.
Dial a phone number and **Marlowe Vance**, a 1940s private eye, picks up. He walks you through a
case file, trades clues, lets you accuse a suspect, and reacts to what you say. Hang up, call back
tomorrow — he remembers your name, the notes he kept and the cases you closed.

The React front end and the Express backend ship as **one Vercel deployment**. There is no second
service to host.

---

## How it works

```
 Caller dials your Twilio number
        │
        ▼
 Twilio Programmable Voice ──► POST https://your-app/api/voice        (Express, same Vercel project)
        │                         returns TwiML with <Connect><ConversationRelay url="wss://…/api/ws">
        ▼
 Twilio Conversation Relay  ──► Deepgram (speech to text) + ElevenLabs (text to speech)
        │                        handles interruptions, turn taking, backchannels and reconnects
        │  WebSocket /api/ws:  setup → prompt → interrupt → …
        ▼
 Express + ws (api/index.js)
        │  streams text tokens back to Twilio as they arrive
        ├──► LLM chat completions (Groq or OpenAI) + tools: accuse_suspect, remember_name, take_note
        ├──► Neon Postgres: cases, callers, calls (transcripts, solved cases, memory)
        ▼
 React dashboard (same deployment) ── polls /api/dashboard every 2.5 s:
   live transcript · call log · case files · the book of callers
```

**One deploy:** `vercel.json` builds the React app into `dist/` (served by Vercel's CDN) and rewrites
`/api/*` to `api/index.js`, a single Node.js function that runs the Express app and accepts the
Conversation Relay WebSocket upgrades on `/api/ws`. Vercel's WebSocket support runs on Fluid compute,
which is on by default for projects created after April 23, 2025. If your project is older, enable
**Fluid compute** under Settings → Functions and redeploy.

Calls can last longer than one function instance. The TwiML sets `applicationReconnect="true"`, and
the relay keeps its state in Neon, so Twilio can reconnect mid-call and Marlowe carries on.

---

## The three cases

| # | Case | Year & place | Culprit (never shown on the dashboard) |
|---|------|--------------|----------------------------------------|
| 1 | The Vanishing at the Vogue | 1947, The Vogue Ballroom, Chicago | hidden in `server/cases.js` |
| 2 | The Ghost of Pier Nine | 1949, Pier Nine, the East Docks | — |
| 3 | The Countess Cries Wolf | 1951, The Meridian Hotel | — |

Cases open in order for each caller. Solve one and the next file lands on Marlowe's desk — even in
the same call. He never reveals the culprit until the caller accuses the right suspect and the
`accuse_suspect` tool confirms it.

---

## Quick start (local)

```bash
npm install
cp .env.example .env        # fill in the values below
npm run db:setup            # creates public.noirline_* tables in Neon and seeds the cases
npm run dev                 # React on http://localhost:5173, Express on :3001 (Vite proxies /api)
```

`npm run dev` starts the front end and the backend together. Without a database or API key the
dashboard still renders from the built-in case deck, and the detective answers with a placeholder
line so you can see the plumbing work.

With `npm run build && npm start`, Express serves the built React app on `:3001` — the same shape as
production. `vercel dev` also works and runs the project the way Vercel does.

### Free AI key (Groq)

A Groq API key is free and needs no card. Create one at
[console.groq.com/keys](https://console.groq.com/keys), then set only `OPENAI_API_KEY` in `.env`
(the key starts with `gsk_`). The app detects a Groq key and uses Groq's endpoint
(`https://api.groq.com/openai/v1`) and the `openai/gpt-oss-120b` model by itself. Set
`OPENAI_MODEL=openai/gpt-oss-20b` for a faster model, or any other Groq model. An OpenAI key
(`sk-...`) still works with no extra settings, and other OpenAI-compatible providers work through
`OPENAI_BASE_URL`.

### Environment variables

| Variable | Needed | What it is |
|----------|--------|------------|
| `DATABASE_URL` | yes | Neon pooled connection string. |
| `OPENAI_API_KEY` | yes | Key for the LLM. Groq (`gsk_...`) or OpenAI (`sk-...`). Any OpenAI-compatible API works. |
| `OPENAI_MODEL` | no | Defaults to `openai/gpt-oss-120b` for a Groq key, `gpt-4o-mini` for OpenAI. |
| `OPENAI_BASE_URL` | no | Set to use another OpenAI-compatible provider. Not needed for Groq or OpenAI keys. |
| `TWILIO_ACCOUNT_SID` | yes | Your Twilio Account SID. |\n| `TWILIO_API_KEY` | no* | Standard API Key SID for Twilio REST API authentication. |\n| `TWILIO_API_SECRET` | no* | Secret for the Standard API Key. Keep encrypted. |
| `TWILIO_AUTH_TOKEN` | yes | Account Auth Token; still required to validate `X-Twilio-Signature` on webhooks and WebSocket upgrades. API Key credentials do not replace it. |
| `DEMO_PHONE_NUMBER` | yes | The Twilio number callers dial (E.164, e.g. `+15551234567`). Shown on the dashboard. |
| `PUBLIC_BASE_URL` | recommended | `https://your-project.vercel.app`. Builds the `wss://` URL and signs the webhook check. |
| `TWILIO_TTS_PROVIDER` | no | Defaults to `ElevenLabs`. |
| `TWILIO_VOICE` | no | Defaults to `UgBBYS2sOqTuMpoF3BR0-v4` (ElevenLabs v4). |
| `TWILIO_LANGUAGE` | no | Defaults to `en-US`. |
| `SKIP_TWILIO_VALIDATION` | no | Local testing only. Never set this in production. |

Add the Account SID and Auth Token for signature validation. Add `TWILIO_API_KEY` and `TWILIO_API_SECRET` to enable the authenticated Twilio REST API client; the API key pair is optional until a REST operation is used. Keep secrets encrypted in Vercel. Add every required variable to Production and Preview, then redeploy.

The server exposes `getTwilioClient()` from `server/twilio.js` for REST API operations. The health endpoint reports whether all API-key credentials are configured as `twilioApiKey`.

---

## Twilio setup (once)

1. In the Twilio Console, go to **Communications → Voice → Settings → Privacy & Security**, accept
   the **Predictive and Generative AI/ML features addendum**, and save. Conversation Relay needs it.
2. Buy or pick a voice-capable phone number.
3. On the number's configuration, set **A call comes in** to **Webhook**,
   `https://<your-vercel-domain>/api/voice`, method **POST**.
4. Call the number.

No TwiML app or TwiML bin is needed — `/api/voice` returns the TwiML itself, with the caller's
greeting already personalised from Neon. Signature checks are on by default for both the webhook and
the WebSocket upgrade (Twilio signs the exact `wss://…/api/ws` URL from the TwiML; the app builds it
in one place, `server/config.js`, so both sides always match).

### Voice and turn-taking settings

Set in the TwiML generated by `server/twilio.js`:

- `turnDetection="true"` + `speechTimeout="2000"` — semantics-aware turn taking instead of a timer.
- `interruptible="any"`, `interruptSensitivity="medium"` — callers can talk over Marlowe.
- `ignoreBackchannel="true"` — "yeah", "uh-huh" do not cut him off.
- `echoPromptFiltering="true"` — his own voice from the caller's speaker does not interrupt him.
- `applicationReconnect="true"` — keep the call alive across a function recycle.
- `hints` — suspect and case names, so Deepgram spells them right.
- A silence timer in `server/relay.js` asks "You still with me, pal?" after 16 quiet seconds, then
  ends the call politely.

---

## Deploy to Vercel (one deployment)

1. Push this repo to a public GitHub repository. The MIT `LICENSE` sits at the top level, as the
   hackathon requires.
2. In Vercel: **Add New → Project → Import** the repository. Settings are read from `vercel.json`
   (Framework preset: Vite, build `npm run build`, output `dist`).
3. Add the environment variables above.
4. Deploy. Vercel serves the React app and runs `api/index.js` at `/api/*`, including
   `/api/voice`, `/api/ws` and `/api/dashboard`.
5. After the first deploy, set `PUBLIC_BASE_URL` to the final production URL (or your custom
   domain) and redeploy. Then point the Twilio number at `https://<domain>/api/voice`.

The front end calls only relative URLs (`/api/dashboard`), so the same code works locally behind the
Vite proxy and in production with no CORS setup.

---

## API routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/voice` | POST | Twilio voice webhook → TwiML with `<ConversationRelay>`. |
| `/api/ws` | WebSocket | Conversation Relay messages. Validated with `X-Twilio-Signature`. |
| `/api/connect-action` | POST | Twilio calls this when the relay session ends; closes the call row. |
| `/api/dashboard` | GET | Everything the React app shows: cases, calls, transcripts, callers, stats. |
| `/api/health` | GET | `{ ok, database, llm, twilioAuth }`. |

Phone numbers are masked in the dashboard (`••• 4567`). Transcripts are shown because the live
transcript is the point of the demo; keep that in mind for a real public line.

## Database (Neon, `public` schema)

Created by `npm run db:setup` from `db/schema.sql`:

- `noirline_cases` — the seeded case deck (suspects and clues as `jsonb`).
- `noirline_callers` — one row per phone number: name, `solved_case_ids`, notes, call count.
- `noirline_calls` — one row per call: `call_sid`, caller, case, status, solved, `turns` (`jsonb`).

`npm run db:setup` is safe to run again: it creates tables if missing and re-seeds the cases.

---

## Project layout

```
api/index.js          Vercel function entry: exports the Express + ws HTTP server
server/
  server.js           creates the HTTP server, attaches WebSocketServer, validates upgrades
  app.js              Express routes: /api/voice, /api/connect-action, /api/dashboard, /api/health
  relay.js            Conversation Relay WebSocket handler: setup, prompt, interrupt, silence
  agent.js            Marlowe's system prompt, tools (accuse/remember/note), streaming loop
  db.js               Neon queries
  twilio.js           TwiML builder and signature validation
  cases.js            the three case files
  game.js             case selection, greetings, public (spoiler-free) case view
  config.js           env config, public origin and wss:// URL
  local.js            local server entry (npm run dev / npm start)
db/schema.sql         table definitions
db/setup.js           creates tables and seeds cases
src/                  React dashboard (Vite): hero, live wire, case files, call book, how it works
vercel.json           one-deployment routing: /api/* → api/index.js, everything else → index.html
```

---

## Demo video and submission checklist

- [ ] Public repo on GitHub with `LICENSE` visible at the top of the repo page.
- [ ] Working voice agent on Twilio Conversation Relay (this repo).
- [ ] Written description: what Marlowe does, who it is for, how it uses Twilio, OpenAI and Neon.
- [ ] Demo video under 3 minutes, public on YouTube. **Show a live call in the first 10–15 seconds.**
      Suggested flow: dial in → Marlowe greets by name → ask about the suspects → ask about the
      evidence → accuse Dotty Crane → verdict → the next file lands mid-call → show the dashboard
      filling in live and the caller memory on the second call.
- [ ] Phone number in the Devpost submission so judges can dial in.
- [ ] Optional architecture write-up (the diagram at the top of this README is a start).

## Troubleshooting

- **403 on `/api/voice`** — `PUBLIC_BASE_URL` does not match the URL Twilio calls, or
  `TWILIO_AUTH_TOKEN` is wrong. Twilio signs the exact URL on the number's webhook setting.
- **WebSocket closes immediately (64102 / 64105)** — the function could not accept the upgrade.
  Confirm Fluid compute is enabled, `PUBLIC_BASE_URL` uses the real domain, and
  `/api/ws` is not blocked by a rewrite that sends it to `index.html`.
- **Dashboard says the tables are not ready** — run `npm run db:setup` with the production
  `DATABASE_URL`, then refresh.
- **Marlowe answers with the placeholder line** — `OPENAI_API_KEY` is missing or invalid.
- **First call is slow** — a cold start. Warm instances are fast; the second turn is always quicker.

## License

MIT — see [LICENSE](./LICENSE).
