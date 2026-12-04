# Studio Intake Line

A local-first voice reception desk for independent photographers, directors, and production studios. Studio Intake Line takes an inbound enquiry, reads the brief back for confirmation, and files a structured lead in a web inbox and Chrome side panel.

## Run the local demo

Requires Node.js 22 or later. The simulator and inbox run without a Twilio account.

```sh
npm ci
npm test
npm run simulate
npm run simulate -- music-video-budget-correction --show --save-demo
npm start
```

Open <http://127.0.0.1:4317/>. Use **Refresh** to pull in newly confirmed calls. Search by shoot type, location, or contact. The export buttons download the currently displayed leads. **Delete** removes its local JSON file immediately. **Rules** sets accepted shoot types and the minimum USD budget band. Rules are captured when a call begins and stamp the resulting lead as **Qualified** or **Needs review**.

`--show` prints synthetic dialogue. `--save-demo` writes confirmed synthetic leads to the configured data directory and can be run with a single scenario ID. Both `npm start` and `npm run simulate` read `.env`. To keep demonstration data separate, set `DATA_DIR=demo-data` for both processes.

### Chrome side panel

Keep the server running on port 4317. Open `chrome://extensions` in Chrome 116 or later, enable Developer mode, choose **Load unpacked**, and select the `extension/` directory. Pin **Studio Intake Line** and click its toolbar icon. It displays the same local inbox and data. Use **Open in tab** to access the full-width layout. If you change the inbox port, update both loopback links in `extension/panel.html` and reload the extension.

## Enable live Twilio calls

1. Copy `.env.example` to `.env`. Set `TWILIO_AUTH_TOKEN` to the account's primary Auth Token and `HUMAN_DESK_NUMBER` to a staffed desk that can arrange callbacks, in E.164 format. Use a different number from the inbound Twilio number.
2. Set `PUBLIC_ORIGIN` to your public HTTPS origin. Use a TLS tunnel or reverse proxy for the **voice port** (4318 by default) with WebSocket upgrades enabled and request paths preserved. Keep the inbox port private and disable proxy request-body logging and traffic capture.
3. Complete Twilio Conversation Relay onboarding. Configure your inbound Twilio number's Voice webhook as **HTTP POST** to `https://<public-origin>/voice`. Restart the app after environment changes.
4. Place a smoke-test call. Accept the disclosure, enter a test brief, ask to change its budget, then confirm the second readback. Verify it appears in the inbox. Place a second call, say **human callback**, and verify that the desk rings and the inbox stays unchanged.

The app plays the disclosure before starting Conversation Relay. Callers can decline, withdraw, or ask for a human. Twilio dials the human desk so staff can arrange a callback. If the desk is unavailable, Twilio reads its number to the caller. The app keeps no callback queue and initiates no scheduled outbound calls.

### Caller input

- One detail per turn in English. Say a date with the year, a date range, or **flexible**. The parser supports ISO dates and English month-first dates, such as May 12, 2027.
- Give a USD amount, a named budget band, or **undecided**. For other ranges the upper endpoint sets the band. Amount bands are lower-inclusive and upper-exclusive.
- Give a phone number or email. Email can be spoken with “at” and “dot.”
- Say **change budget to six thousand**, or **change location** followed by the replacement on the next turn. The assistant reads back the revised brief before it will save.

### Data and operating boundaries

One Node process runs both loopback listeners. The voice listener serves signed Twilio routes only. The inbox serves its UI and local API without a user login, so keep it on a trusted workstation. Run one server instance per data directory.

The app processes transient Conversation Relay text in memory and writes only confirmed lead fields, timestamps, IDs, and qualification labels. It does not record audio or log or persist raw utterances. Studio rules live separately. Twilio and its configured speech providers process the live call. Review provider and tunnel settings independently. The retention window defaults to 30 days and can be changed with `RETENTION_DAYS`. Expired leads are purged on startup, on inbox reads, and once per minute while the app runs. File deletion does not recall exports or independent copies.

Simulator timings measure local state handling for completed prompts. They exclude PSTN, speech services, networking, and disk writes. No model API or key is required.

- [Twilio Conversation Relay onboarding](https://www.twilio.com/docs/voice/conversationrelay/onboarding)
- [Conversation Relay WebSocket protocol](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages)
- [Twilio webhook signatures](https://www.twilio.com/docs/usage/security)

MIT licensed. See [LICENSE](LICENSE).
