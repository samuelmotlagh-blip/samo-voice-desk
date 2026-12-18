# SAMO Voice Desk | Local Twilio Voice AI preflight

Fictional IT/EN front desk for the Voice AI Agent track: hours, mock availability and selection, and a simulated human handoff. Does not arrange appointments, make or transfer calls, store transcripts, or provide advice. Use synthetic text only.

## Run locally
Requires Node 22+ and the locked Node dependencies (`ws` and the official Twilio SDK) (`npm ci --ignore-scripts` if dependencies are not already installed). Once installed, the demo does not need network access, API keys, or Windows settings changes. From PowerShell in this directory:

    node --test
    node server.mjs
    Invoke-RestMethod http://127.0.0.1:8877/health
    Invoke-RestMethod -Method Post http://127.0.0.1:8877/replay -ContentType application/json -Body (Get-Content .\demo.json -Raw)

The replay entry point and real local `ws://127.0.0.1:8877/relay` each take ConversationRelay-shaped events. The WebSocket transport is loopback-only, rejects browser Origin and non-local Host, and bounds sessions/messages; tests exercise it using a real Node WebSocket client. Local transport is not a public Twilio gateway. `/voice-preview` is a TwiML preview; its reserved example.invalid hostname is intentionally not dialable. The adapter supports setup, final prompts (partial prompts are ignored), DTMF 1/2 for switching Italian and English, a language switch response, and final interruptible text. The adapter runs with one instance per local WebSocket connection, and can be mounted in a separately authorized Twilio-compatible HTTPS/WSS gateway. It drops further turns after the goodbye text; a live gateway still needs a verified hangup strategy after playback.

Optional local AI classification: set `$env:SAMO_OLLAMA_MODEL='<your already installed local model>'`. The classifier accepts only fixed intent labels, never generates spoken output; the deterministic replies, mock availability, and handoff remain in application code. If missing, slow, or invalid, it falls back safely. With no model it is a routing prototype, not a fully validated live Voice AI submission. No model was installed by this preflight. Basic text pattern screening is not a de-identification guarantee; use synthetic input only.

## Before live testing or submission
1. Owner approves a supported Twilio account and any cost/usage limits, supplies or configures a test number, and enables ConversationRelay. Do not reuse a clinical line.
2. Build an HTTPS voice webhook and WSS gateway with official Twilio signature validation, no transcript logging, payload and session bounds, and a 1:1 connection-to-adapter mapping. Select actual Italian and English STT/TTS provider/voice combinations and verify DTMF switching and graceful closing on the call.
3. Demo as a signed-out/independent caller using only the dedicated synthetic service. Verify audibility and call behavior, then prepare a publicly accessible open-source repo with owner-approved licence and a public YouTube demo under three minutes. Keep judge dialing access available through the official judging end. Public hosting, repository publication, video publication, purchases and submission require separate authorization.
4. Contest deadline: **January 25, 2027 at 17:00 PST** / **January 26 at 02:00 Padova**. Rules: https://twilio.devpost.com/rules ; TwiML: https://www.twilio.com/docs/voice/twiml/connect/conversationrelay ; WebSocket: https://www.twilio.com/docs/voice/conversationrelay/websocket-messages .


## Signed gateway handoff
See [private deployment notes](deploy/README.md) for node gateway.mjs, HTTPS/WSS signing, the reverse-proxy template, and secretless Node CI. Live deployment and phone testing are not performed.


## Private walkthrough and judge materials

Run `node walkthrough.mjs` here after installing the locked dependencies. It starts an ephemeral loopback server, checks ten synthetic IT/EN turns, prints actual application messages, and closes the server. It does not call Twilio, produce audio, or run an AI model.

- [Judge-facing draft (English/Persian)](docs/JUDGE-PACK.en-fa.md)
- [Reproducible IT/EN call test matrix](docs/CALL-TEST-MATRIX.en-fa.md)
- [Official credit path and cost gates](docs/CREDIT-PATH.en-fa.md)
