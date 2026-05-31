/**
 * src/lib/crypto-tokens.ts
 *
 * Application-layer encryption for OAuth tokens stored in `social_accounts`.
 * With RLS now denying anon/authenticated access, the service role is the only
 * path to these rows — but encrypting tokens at rest adds defense in depth: a
 * leaked DB dump, a backup, or an accidental service-role exposure does not
 * directly yield usable Instagram / LinkedIn / TikTok tokens.
 *
 * Format:  enc:v1:<ivHex>:<authTagHex>:<cipherHex>   (AES-256-GCM)
 *
 * Migration-safe: decryptToken() returns any value that is NOT in the enc:v1
 * format unchanged, so pre-existing plaintext tokens keep working until the next
 * time they are written (at which point they are transparently encrypted).
 *
 * Node runtime only (uses node:crypto). Never import from middleware / edge code.
 */

import crypto from 'node:crypto'

const PREFIX = 'enc:v1:'

function getKey(): Buffer | null {
  const secret = process.env.TOKEN_ENCRYPTION_KEY
  if (!secret) return null
  // Derive a stable 32-byte key from whatever secret string is provided, so the
  // operator can use any sufficiently-random value (not just a 64-char hex key).
  return crypto.scryptSync(secret, 'agency-portal/social-token', 32)
}

/** Encrypts a token for storage. Returns plaintext (with a loud warning) if no key is set. */
export function encryptToken(plain: string): string {
  if (!plain) return plain
  const key = getKey()
  if (!key) {
    console.warn('[crypto-tokens] TOKEN_ENCRYPTION_KEY not set — storing token UNENCRYPTED')
    return plain
  }
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`
}

/** Decrypts a stored token. Passes legacy plaintext through unchanged. */
export function decryptToken(stored: string | null | undefined): string {
  if (!stored) return ''
  if (!stored.startsWith(PREFIX)) return stored // legacy plaintext — pass through
  const key = getKey()
  if (!key) {
    console.error('[crypto-tokens] encrypted token found but TOKEN_ENCRYPTION_KEY is not set')
    return ''
  }
  try {
    const [ivHex, tagHex, dataHex] = stored.slice(PREFIX.length).split(':')
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'))
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
    const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()])
    return dec.toString('utf8')
  } catch (err) {
    console.error('[crypto-tokens] failed to decrypt token:', (err as Error).message)
    return ''
  }
}

/** Masks a (decrypted) token for display, e.g. "IGQW…X4f2". */
export function maskToken(token: string): string {
  if (!token) return ''
  if (token.length < 8) return '••••'
  return `${token.slice(0, 4)}…${token.slice(-4)}`
}
