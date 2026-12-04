// Password hashing (PBKDF2 via WebCrypto, works in Node 22 and browsers) and session tokens.
const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));

export async function hashPassword(password, iterations = 120000) {
  const salt = new Uint8Array(16); globalThis.crypto.getRandomValues(salt);
  const key = await globalThis.crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await globalThis.crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return `pbkdf2$${iterations}$${hex(salt)}$${hex(bits)}`;
}
export async function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('pbkdf2$')) return false;
  const [, it, saltHex, hashHex] = stored.split('$');
  const key = await globalThis.crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await globalThis.crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: Number(it) }, key, 256);
  const a = hex(bits); let diff = a.length ^ hashHex.length;
  for (let i = 0; i < a.length && i < hashHex.length; i++) diff |= a.charCodeAt(i) ^ hashHex.charCodeAt(i);
  return diff === 0;
}
export async function sha256(s) { return hex(await globalThis.crypto.subtle.digest('SHA-256', enc.encode(s))); }
export function newToken() { const b = new Uint8Array(32); globalThis.crypto.getRandomValues(b); return hex(b); }
export function passwordProblem(p) {
  if (!p || p.length < 8) return 'Use at least 8 characters';
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'Use letters and at least one number';
  return null;
}
