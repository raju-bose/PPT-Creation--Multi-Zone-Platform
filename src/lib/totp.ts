import { createHmac, randomBytes } from 'node:crypto';

/** Time-based one-time codes (RFC 6238), as used by Google / Microsoft Authenticator: 6 digits, 30 s. */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newSecret(): string {
  const b = randomBytes(20); let bits = '', out = '';
  for (const x of b) bits += x.toString(2).padStart(8, '0');
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
function decode(s: string): Buffer {
  let bits = '';
  for (const c of s.toUpperCase().replace(/[^A-Z2-7]/g, '')) bits += B32.indexOf(c).toString(2).padStart(5, '0');
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function at(secret: string, step: number): string {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1000000)).padStart(6, '0');
}
/** accepts the code of the current 30 s window and one window either side (clock drift) */
export function checkCode(secret: string | null | undefined, code: unknown): boolean {
  const c = String(code || '').replace(/\D/g, '');
  if (!secret || c.length !== 6) return false;
  const step = Math.floor(Date.now() / 30000);
  return [-1, 0, 1].some((d) => at(secret, step + d) === c);
}
export const otpUri = (secret: string, login: string) =>
  `otpauth://totp/${encodeURIComponent('Aditya PPT Platform:' + login)}?secret=${secret}&issuer=${encodeURIComponent('Aditya PPT Platform')}&digits=6&period=30`;
