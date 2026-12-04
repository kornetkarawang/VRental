import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { buildIceServers, createTurnCredentials } from './turn.js';

test('createTurnCredentials returns coturn rest-api username + matching HMAC', () => {
  const secret = 'super-secret-value';
  const { username, credential, ttlSeconds } = createTurnCredentials(secret, 3600, 'budi');

  // username = <expiryUnix>:<sanitizedUser>
  assert.match(username, /^\d+:budi$/);
  const expiry = Number(username.split(':')[0]);
  assert.ok(expiry > Math.floor(Date.now() / 1000), 'expiry is in the future');
  assert.equal(ttlSeconds, 3600);

  // credential = base64(HMAC-SHA1(secret, username))
  const expected = crypto.createHmac('sha1', secret).update(username).digest('base64');
  assert.equal(credential, expected);
});

test('buildIceServers is STUN-only when TURN is not configured', () => {
  const { iceServers, turnEnabled } = buildIceServers({});
  assert.equal(turnEnabled, false);
  assert.equal(iceServers.length, 1);
  assert.ok(!('username' in iceServers[0]));
});

test('buildIceServers adds TURN urls + ephemeral creds when configured', () => {
  const env = {
    TURN_HOST: 'turn.example.com',
    TURN_SECRET: 'abc123',
    TURN_PORT: '3478',
    TURN_TLS_PORT: '5349',
    TURN_TTL: '1800',
  };
  const { iceServers, turnEnabled, ttlSeconds } = buildIceServers(env);

  assert.equal(turnEnabled, true);
  assert.equal(ttlSeconds, 1800);
  assert.equal(iceServers.length, 2);

  const turn = iceServers[1];
  assert.ok(Array.isArray(turn.urls));
  const urls = turn.urls as string[];
  assert.ok(urls.some((u) => u.startsWith('turn:turn.example.com:3478?transport=udp')));
  assert.ok(urls.some((u) => u.startsWith('turn:turn.example.com:3478?transport=tcp')));
  assert.ok(urls.some((u) => u.startsWith('turns:turn.example.com:5349')));
  assert.ok(turn.username && turn.credential);
});

test('buildIceServers omits turns: when no TLS port is set', () => {
  const { iceServers } = buildIceServers({ TURN_HOST: 'turn.example.com', TURN_SECRET: 'abc123' });
  const urls = iceServers[1].urls as string[];
  assert.ok(urls.every((u) => !u.startsWith('turns:')));
});
