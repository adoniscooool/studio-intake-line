import { createHmac, timingSafeEqual } from 'node:crypto';

export function signTwilio(token, url, form = new URLSearchParams()) {
  const suffix = [...new Set(form.keys())].sort().map(key =>
    [...new Set(form.getAll(key))].sort().map(value => key + value).join('')
  ).join('');
  return createHmac('sha1', token).update(url + suffix).digest('base64');
}

export function verifyTwilio(token, url, signature, form) {
  if (!token || typeof signature !== 'string') return false;
  const expected = Buffer.from(signTwilio(token, url, form));
  const received = Buffer.from(signature);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function xml(value) {
  return String(value).replace(/[<>&"']/g, char => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;'
  })[char]);
}
