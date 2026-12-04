import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { WebSocketServer } from 'ws';
import { disclosure, consentPrompt, Intake } from './intake.js';
import { bands, shootTypes } from './schema.js';
import { leadId } from './store.js';
import { verifyTwilio, xml } from './twilio.js';
import { randomUUID } from 'node:crypto';

const assets = Object.fromEntries([
  ['/', 'text/html', 'index.html'], ['/style.css', 'text/css', 'style.css'],
  ['/app.js', 'text/javascript', 'app.js']
].map(([path, type, file]) => [path, [type, readFileSync(new URL('../dashboard/' + file, import.meta.url))]]));

function respond(res, status, type, body = '', extra = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(body);
}

function json(res, body, status = 200) {
  respond(res, status, 'application/json', JSON.stringify(body));
}

async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 16_384) {
      req.resume();
      throw Object.assign(new Error('Body too large'), { status: 413 });
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createInbox(store) {
  return createServer(async (req, res) => {
    try {
      const authority = '127.0.0.1:' + req.socket.localPort;
      const path = req.url.split('?')[0];
      const asset = Object.hasOwn(assets, path) && assets[path];
      const panelNavigation = path === '/' && req.method === 'GET' && req.headers['sec-fetch-dest'] === 'iframe';
      if (req.headers.host !== authority ||
          (req.headers.origin && req.headers.origin !== 'http://' + authority) ||
          (!panelNavigation && ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']))) {
        return json(res, { error: 'Local access only' }, 403);
      }
      if (req.method === 'GET' && asset) {
        return respond(res, 200, asset[0], asset[1], {
          'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' chrome-extension:"
        });
      }
      if (req.method === 'GET' && path === '/api/leads') return json(res, { leads: store.list(), retentionDays: store.retentionDays });
      if (req.method === 'DELETE' && path.startsWith('/api/leads/') && leadId.test(path.slice(11))) {
        if (req.headers.origin !== 'http://' + authority) return json(res, { error: 'Same-origin request required' }, 403);
        store.delete(path.slice(11));
        return respond(res, 204, 'text/plain');
      }
      if (req.method === 'GET' && path === '/api/rules') return json(res, { rules: store.rules(), bands: bands.slice(0, -1), shootTypes });
      if (req.method === 'PUT' && path === '/api/rules') {
        if (req.headers.origin !== 'http://' + authority || req.headers['content-type'] !== 'application/json') {
          return json(res, { error: 'Same-origin JSON required' }, 403);
        }
        let rules;
        try { rules = JSON.parse(await body(req)); }
        catch (error) { return json(res, { error: 'Invalid rule payload' }, error.status ?? 400); }
        if (!store.setRules(rules)) return json(res, { error: 'Select at least one shoot type and a budget floor.' }, 400);
        return json(res, store.rules());
      }
      return json(res, { error: 'Not found' }, 404);
    } catch (error) {
      return json(res, { error: 'Inbox operation failed' }, error.status ?? 500);
    }
  });
}

function twiml(res, content) {
  respond(res, 200, 'text/xml; charset=utf-8', '<?xml version="1.0" encoding="UTF-8"?><Response>' + content + '</Response>');
}

export function createVoice({ store, origin, token, humanNumber, idleMs = 45_000 }) {
  const httpsOrigin = new URL(origin).origin;
  const wsOrigin = httpsOrigin.replace(/^https:/, 'wss:');
  const signedHttps = new URL(httpsOrigin);
  signedHttps.port = '';
  const signedWs = signedHttps.origin.replace(/^https:/, 'wss:');
  if (!httpsOrigin.startsWith('https://') || !token || !/^\+[1-9]\d{7,14}$/.test(humanNumber)) {
    throw new Error('Live voice requires a public HTTPS origin, Auth Token and E.164 human desk number');
  }
  const pending = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'POST' || !['/voice', '/voice/finished', '/voice/desk'].includes(req.url)) {
        return respond(res, 404, 'text/plain', 'Not found');
      }
      if (!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) {
        return respond(res, 415, 'text/plain');
      }
      const form = new URLSearchParams(await body(req));
      if (![httpsOrigin, signedHttps.origin].some(base =>
        verifyTwilio(token, base + req.url, req.headers['x-twilio-signature'], form))) {
        return respond(res, 403, 'text/plain', 'Invalid signature');
      }
      if (req.url === '/voice') {
        const callSid = form.get('CallSid');
        if (!/^CA[a-f0-9]{32}$/i.test(callSid)) return respond(res, 400, 'text/plain');
        const nonce = randomUUID();
        const timer = setTimeout(() => pending.delete(nonce), 120_000).unref();
        pending.set(nonce, { callSid, timer });
        return twiml(res, '<Say>' + xml(disclosure) + '</Say>' +
          '<Connect action="' + xml(httpsOrigin + '/voice/finished') + '" method="POST">' +
          '<ConversationRelay url="' + xml(wsOrigin + '/relay/' + nonce) + '" welcomeGreeting="' +
          xml(consentPrompt) + '" welcomeGreetingInterruptible="none" reportInputDuringAgentSpeech="any" interruptible="speech" partialPrompts="true"/>' +
          '</Connect>');
      }
      if (req.url === '/voice/desk') {
        if (form.get('DialCallStatus') === 'completed') return twiml(res, '<Hangup/>');
        return twiml(res, '<Say>The studio desk is unavailable. You can reach the desk at ' +
          xml(humanNumber.slice(1).split('').join(' ')) + ' to arrange a callback.</Say><Hangup/>');
      }
      let reason;
      try { reason = JSON.parse(form.get('HandoffData'))?.reason; } catch {}
      if (reason === 'saved') return twiml(res, '<Say>Your shoot inquiry has been saved. Thank you.</Say><Hangup/>');
      return twiml(res, '<Say>I’ll connect you to the studio desk to arrange a human callback.</Say>' +
        '<Dial timeout="15" action="' + xml(httpsOrigin + '/voice/desk') + '">' + humanNumber + '</Dial>');
    } catch (error) {
      return respond(res, error.status ?? 500, 'text/plain', 'Voice request failed');
    }
  });

  server.on('upgrade', (req, socket, head) => {
    const match = req.url?.match(/^\/relay\/([a-f0-9-]{36})\/?$/);
    const ticket = match && pending.get(match[1]);
    const alternate = req.url?.endsWith('/') ? req.url.slice(0, -1) : req.url + '/';
    const authentic = ticket && [wsOrigin, signedWs, httpsOrigin, signedHttps.origin].some(base =>
      [req.url, alternate].some(path => verifyTwilio(token, base + path, req.headers['x-twilio-signature'])));
    if (!authentic) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    pending.delete(match[1]);
    clearTimeout(ticket.timer);
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, ticket.callSid));
  });

  wss.on('connection', (ws, callSid) => {
    let intake;
    let timer;
    let ended = false;
    const send = message => ws.send(JSON.stringify(message));
    function end(reason) {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      intake = undefined;
      send({ type: 'end', handoffData: JSON.stringify({ reason }) });
      timer = setTimeout(() => ws.terminate(), 5000).unref();
    }
    function resetTimer() {
      clearTimeout(timer);
      timer = setTimeout(() => end('human'), idleMs).unref();
    }

    resetTimer();
    ws.on('error', () => ws.terminate());
    ws.on('close', () => clearTimeout(timer));
    ws.on('message', (raw, binary) => {
      if (ended) return;
      if (binary) return ws.close(1003);
      try {
        const event = JSON.parse(raw.toString());
        if (!intake) {
          if (event.type !== 'setup' || event.callSid !== callSid) return ws.close(1008);
          intake = new Intake({ save: lead => store.save(lead), rules: store.rules() });
          return resetTimer();
        }
        if (event.type === 'error') return end('human');
        if (event.type === 'prompt' && event.last === true) resetTimer();
        const reply = intake.handle(event);
        if (reply?.end) return end(reply.end);
        if (reply?.say) send({ type: 'text', token: reply.say, last: true, interruptible: reply.interruptible ?? true });
      } catch {
        end('human');
      }
    });
  });

  server.on('close', () => {
    for (const ticket of pending.values()) clearTimeout(ticket.timer);
    pending.clear();
    wss.close();
  });
  return server;
}
