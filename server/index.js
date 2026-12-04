import { resolve } from 'node:path';
import { createInbox, createVoice } from './http.js';
import { createStore } from './store.js';

const env = process.env;
const store = createStore(resolve(env.DATA_DIR ?? 'data'), Number(env.RETENTION_DAYS ?? 30));
store.list();
setInterval(() => {
  try { store.list(); }
  catch { console.error('Lead retention sweep failed'); }
}, 60_000).unref();

const inbox = createInbox(store);
const voice = env.PUBLIC_ORIGIN && createVoice({
  store, origin: env.PUBLIC_ORIGIN, token: env.TWILIO_AUTH_TOKEN, humanNumber: env.HUMAN_DESK_NUMBER
});
inbox.listen(Number(env.INBOX_PORT ?? 4317), '127.0.0.1', () => {
  console.log('Studio inbox at http://127.0.0.1:' + inbox.address().port);
});
if (voice) voice.listen(Number(env.VOICE_PORT ?? 4318), '127.0.0.1', () => {
  console.log('Voice webhook listener at http://127.0.0.1:' + voice.address().port + '/voice');
});
