// @ts-check
import crypto from 'node:crypto';

/**
 * Builds short-lived TURN credentials using coturn's REST API mechanism
 * (`use-auth-secret` + `static-auth-secret`).
 *
 * The username is `expiryUnixTimestamp:userId` and the credential is the
 * base64 HMAC-SHA1 of that username keyed by the shared secret, exactly as
 * coturn expects. No long-lived TURN password is ever shipped to the browser.
 *
 * @param {string} secret Shared static-auth-secret configured in coturn.
 * @param {number} [ttlSeconds] Lifetime of the credential (default 3600s).
 * @param {string} [userId] Optional identifier appended to the username.
 * @returns {{ username: string, credential: string, ttlSeconds: number }}
 */
export function createTurnCredentials(secret, ttlSeconds = 3600, userId = 'player') {
  const ttl = Math.max(60, Math.floor(ttlSeconds));
  const expiry = Math.floor(Date.now() / 1000) + ttl;
  const safeUser = String(userId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'player';
  const username = `${expiry}:${safeUser}`;
  const credential = crypto
    .createHmac('sha1', String(secret))
    .update(username)
    .digest('base64');
  return { username, credential, ttlSeconds: ttl };
}

/**
 * Assembles an RTCPeerConnection `iceServers` array from environment config.
 * STUN is always present; TURN is added only when TURN_HOST + TURN_SECRET are
 * set, so the app degrades gracefully to STUN-only when TURN isn't configured.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ iceServers: RTCIceServer[], turnEnabled: boolean, ttlSeconds: number }}
 */
export function buildIceServers(env = process.env) {
  const stunUrls = (env.STUN_URLS || 'stun:stun.l.google.com:19302')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  /** @type {RTCIceServer[]} */
  const iceServers = [{ urls: stunUrls.length ? stunUrls : ['stun:stun.l.google.com:19302'] }];

  const host = env.TURN_HOST;
  const secret = env.TURN_SECRET;
  const ttlSeconds = Number(env.TURN_TTL || 3600);
  let turnEnabled = false;

  if (host && secret) {
    const port = Number(env.TURN_PORT || 3478);
    const tlsPort = Number(env.TURN_TLS_PORT || 0);
    const { username, credential } = createTurnCredentials(secret, ttlSeconds);

    /** @type {string[]} */
    const urls = [`turn:${host}:${port}?transport=udp`, `turn:${host}:${port}?transport=tcp`];
    // Only advertise turns: (TLS) when explicitly configured, so a missing
    // certificate never breaks ICE gathering.
    if (tlsPort) urls.push(`turns:${host}:${tlsPort}`);

    iceServers.push({ urls, username, credential });
    turnEnabled = true;
  }

  return { iceServers, turnEnabled, ttlSeconds };
}
