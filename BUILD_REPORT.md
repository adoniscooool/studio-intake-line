Built **Studio Intake Line v1.0.0** as an MIT-licensed source release and retail kit. It includes the Twilio Conversation Relay server, consent and human-desk handoff, a local lead inbox with CSV and Markdown export, editable qualification rules, and a Chrome MV3 side panel. The app stores only caller-confirmed structured leads, with configurable retention and one-click deletion.

- [Retail kit ZIP](dist/studio-intake-line-kit-v1.0.0.zip)
- [1280×800 cover PNG](dist/cover-1280x800.png)
- [Devpost submission copy and 2:55 demo script](DEVPOST_SUBMISSION.md)
- [Build report](BUILD_REPORT.md)

**Verified** `npm test` passed **18/18**, the simulator passed **12/12** scenarios, and the ZIP passed integrity checks and a clean extracted install and test run.

The human callback flow routes callers to a staffed desk to arrange a callback. Live Twilio calling and Chrome side-panel behavior remain unverified. The Devpost draft is ready for the public repository and demo video URLs once those are available.