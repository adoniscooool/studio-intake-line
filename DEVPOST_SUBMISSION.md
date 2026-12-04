# Studio Intake Line

**Tagline**  
A voice receptionist that turns a production inquiry into a caller-approved shoot brief.

## Project description

### Inspiration

Small studios lose details when a call comes in during a shoot. A producer can usually act on six pieces of information: shoot type, date window, location, budget, deliverables, and a way to reach the client. We built a voice receptionist around that brief.

### What it does

Studio Intake Line explains that it is an AI receptionist and asks permission to proceed. It collects the six details, reads the brief back, and lets the caller interrupt or correct it. After affirmative confirmation, the team can review the lead in a local web inbox or a Chrome side panel. The studio sets eligible shoot types and budget bands, can export CSV or Markdown, and can delete individual leads. A caller can ask for a human callback and reach the studio desk to arrange it.

### How we built it

Twilio Programmable Voice handles the inbound call. Conversation Relay streams speech-derived events to a Node WebSocket service and speaks the service's replies. A deterministic state machine manages consent, corrections, and confirmation. Only validated, caller-approved lead fields reach the local inbox. The app stores neither call audio nor raw transcripts.

### What we learned

A caller saying “yes” is meaningful only in context. An interruption during the readback invalidates that confirmation opportunity. The app reads the complete brief again before accepting a yes. We built twelve reproducible calls so judges can exercise those behaviors and measure local turn-processing latency without a phone bill.

**Built with**  
Twilio Programmable Voice, Twilio Conversation Relay, Node.js, WebSockets, JavaScript, CSS, Chrome Manifest V3.

**Try it locally**  
Run `npm ci`, `npm test`, and `npm run simulate`. Install and run the inbox using the repository README.

**Submission links**  
Add the public source repository URL and the public demo video URL in Devpost when those artifacts are published. Use the live Twilio flow in the demo once a number and desk are configured.

## Demo script · 2:55

| Time | Screen and spoken track |
| --- | --- |
| 0:00–0:20 | Show the empty inbox and dial the configured Twilio number. “A producer needs a usable brief when the studio is on set. Let's place a real call.” |
| 0:20–1:05 | Play the AI disclosure and say yes. Use short answers for each field: “Music video,” “May 12, 2027,” “Al Quoz,” “Three thousand dollars,” “One performance edit,” and a synthetic email. Trim pauses between replies. |
| 1:05–1:38 | Interrupt the first readback. “Actually, the budget is six thousand.” Leave the new readback audible, then say yes. Show the saved acknowledgement. |
| 1:38–2:10 | Refresh the inbox. Point out the corrected budget, deliverables, and qualification. Open the same data in the Chrome side panel, then show the CSV export and rules editor. |
| 2:10–2:32 | Dial again and say “human callback.” Show the desk handoff and the inbox count staying the same. |
| 2:32–2:55 | Run `npm run simulate` and show the twelve results. “The simulator checks structured accuracy and measures application-side turn time. Your studio keeps the confirmed brief on its own machine.” |

[Official Devpost rules](https://twilio.devpost.com/rules) list January 25, 2027 at 5 p.m. Pacific as the deadline. That is January 26 at 5 a.m. in Dubai.
