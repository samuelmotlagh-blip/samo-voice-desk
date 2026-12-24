# SAMO Voice Desk — Engineering evidence

Last checked: 2026-12-24.

**Status:** tested local synthetic prototype; no live telephony or clinical deployment verified.

- Bilingual Italian/English fictional front desk with mock availability, local replay, DTMF language switching, simulated handoff and bounded loopback WebSocket transport.
- Node.js, Twilio ConversationRelay-shaped events and TwiML preview; optional constrained local AI classifier.
- GitHub Actions [run 50400852631](https://github.com/samuelmotlagh-blip/samo-voice-desk/actions/runs/50400852631) completed successfully on 2026-12-18 at commit [89fd9c2](https://github.com/samuelmotlagh-blip/samo-voice-desk/tree/89fd9c24da6ab9a0846961f9346c026987fe3f8a). Steps included dependency installation from lockfile, local protocol/encrypted smoke tests, synthetic walkthrough, and clean-diff check.
- Skills demonstrated by the repository: JavaScript/Node.js, WebSocket protocol handling, testing, CI, bilingual interface design and voice-integration prototyping.
- License: [MIT](LICENSE). Synthetic data only. No real appointments, callers, patient information, or live judge dialing was verified.

Sources: [README](README.md), [protocol tests](desk.test.mjs), [gateway tests](gateway.test.mjs), [CI workflow](.github/workflows/test.yml).

Managed under the Samuel Motlagh GitHub account. Personal contribution and AI-assistance attribution should be confirmed before individual CV publication. This record summarizes public repository evidence only, not a claim of independent authorship or contest placement.
