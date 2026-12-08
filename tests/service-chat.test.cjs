const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const user = '11111111-1111-4111-8111-111111111111';
const peer = '22222222-2222-4222-8222-222222222222';
const room = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const saved = { id: 1, rooms: { uuid: room }, sender: { uuid: user, full_name: 'Cliente' }, content: 'Olá', filename: null };
const plain = (value) => JSON.parse(JSON.stringify(value));

function harness(response = { room }) {
  const calls = [], timers = new Set(), storage = new Map();
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(path.join(root, 'src/chat/serviceChat.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, {
    exports,
    require(name) {
      if (name === '../components/assets/schemas/baseUrl') return 'https://local-fixture.invalid';
      throw new Error(`Unexpected dependency: ${name}`);
    },
    crypto: webcrypto, AbortController,
    sessionStorage: { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) },
    setTimeout(callback) { timers.add(callback); return callback; },
    clearTimeout(callback) { timers.delete(callback); },
    async fetch(url, options) {
      calls.push({ url, options });
      return typeof response === 'function' ? response(url, options) : { ok: true, json: async () => response };
    },
  });
  return { api: exports, calls, storage, tick: () => [...timers].forEach((callback) => callback()), timers };
}

function socket() {
  const handlers = new Map();
  return {
    connected: true, sent: [],
    on(event, fn) { if (!handlers.has(event)) handlers.set(event, new Set()); handlers.get(event).add(fn); },
    off(event, fn) { handlers.get(event)?.delete(fn); },
    emit(event, payload, ack) { this.sent.push({ event, payload, ack }); },
    server(event, value) { for (const fn of [...(handlers.get(event) || [])]) fn(value); },
    count() { return [...handlers.values()].reduce((total, items) => total + items.size, 0); },
  };
}
const payload = { message: 'Olá', filename: null, messageRoomUuid: room, userUuid: user };

test('only pending and active permit writes; attachments do not become available in pending', () => {
  const { api } = harness();
  for (const state of ['pending', 'active']) assert.equal(api.canSend(state), true);
  for (const state of ['cancelled', 'completed', null, undefined, 'unknown', 'constructor']) assert.equal(api.canSend(state), false);
  assert.equal(api.canViewAttachments('pending'), false);
  assert.equal(api.canViewAttachments(null), false);
  assert.equal(api.canViewAttachments('active'), true);
  assert.equal(typeof api.statusLabel('__proto__'), 'string');
});

test('legacy object and array histories normalize without requiring private sender fields', () => {
  const { api } = harness();
  assert.deepEqual(plain(api.normalizeMessages(saved)), [saved]);
  assert.deepEqual(plain(api.normalizeMessages([saved])), [saved]);
  assert.deepEqual(plain(api.normalizeMessages(null)), []);
  assert.equal(api.displayName({ full_name: 'Socket' }), 'Socket');
  assert.equal(api.displayName({ fullName: 'HTTP' }), 'HTTP');
  assert.equal(api.displayName(null), 'Usuário indisponível');
});

test('acknowledgment, history and broadcast merge by ID in stable order', () => {
  const { api } = harness();
  const merged = api.mergeMessages([saved, { ...saved, id: 3 }], [saved, { ...saved, id: 2 }]);
  assert.deepEqual(plain(merged).map((item) => item.id), [1, 2, 3]);
  assert.equal(api.belongsToRoom(saved, { uuid: room, id: 10 }), true);
  assert.equal(api.belongsToRoom(saved, { uuid: peer, id: 20 }), false);
});

test('the peer is identified independently of array position and outsiders are ignored', () => {
  const { api } = harness();
  for (const users of [[{ uuid: peer }, { uuid: user }], [{ uuid: user }, { uuid: peer }]]) {
    assert.equal(api.otherParticipant({ user: users }, user).uuid, peer);
  }
  assert.equal(api.otherParticipant({ user: [{ uuid: peer }] }, user), null);
});

test('intent keys survive retries and change only for another intention, account or provider', () => {
  const { api } = harness();
  const first = api.requestIntent(user, peer);
  assert.equal(api.isUuid(first), true);
  assert.equal(api.requestIntent(user, peer), first);
  assert.notEqual(api.requestIntent(user, peer, true), first);
  const second = api.requestIntent(user, peer);
  api.finishRequestIntent(user, peer);
  assert.notEqual(api.requestIntent(user, peer), second);
  assert.notEqual(api.requestIntent(peer, user), first);
});

test('service creation uses the existing endpoint and idempotency header', async () => {
  const env = harness();
  assert.equal(await env.api.requestService(peer, 'fixture-token', room), room);
  assert.equal(env.calls[0].options.headers['Idempotency-Key'], room);
  assert.equal(env.calls[0].options.cache, 'no-store');
  assert.equal(env.calls[0].url.endsWith(`/services/${peer}`), true);
  assert.equal(env.timers.size, 0);
});

test('missing or invalid room responses cannot redirect to an undefined chat', async () => {
  for (const response of [{}, { room: 'undefined' }, { room: '/unexpected/path' }]) {
    await assert.rejects(harness(response).api.requestService(peer, 'fixture-token', room), /sala válida/);
  }
});

test('HTTP 404 and 406 are handled before parsing arbitrary error bodies', async () => {
  for (const status of [404, 406]) {
    const env = harness(() => ({ ok: false, status, json: () => assert.fail('Do not parse error bodies') }));
    for (const target of ['active', 'cancelled']) {
      await assert.rejects(env.api.changeServiceStatus(room, target, 'fixture-token'), (error) => error.status === status);
    }
  }
});

test('acceptance and refusal preserve their HTTP payloads', async () => {
  for (const status of ['active', 'cancelled']) {
    const env = harness({ uuid: room, status });
    await env.api.changeServiceStatus(room, status, 'fixture-token');
    assert.equal(env.calls[0].options.method, 'PUT');
    assert.deepEqual(JSON.parse(env.calls[0].options.body), { status });
  }
});

test('missing authentication does not perform a network request', async () => {
  const env = harness();
  await assert.rejects(env.api.requestService(peer, null, room));
  assert.equal(env.calls.length, 0);
});

test('successful acknowledgments settle once and release every temporary listener', async () => {
  const env = harness();
  const io = socket();
  const pending = env.api.sendConfirmedMessage(io, payload, new AbortController().signal);
  io.server('message', saved);
  io.sent[0].ack({ ok: true, message: saved });
  assert.deepEqual(plain(await pending), saved);
  assert.equal(io.count(), 0);
  assert.equal(env.timers.size, 0);
  io.sent[0].ack({ ok: false });
});

test('ack errors, chat:error and disconnect fail without leaking listeners', async () => {
  for (const mode of ['ack', 'error', 'disconnect']) {
    const env = harness();
    const io = socket();
    const pending = env.api.sendConfirmedMessage(io, payload, new AbortController().signal);
    if (mode === 'ack') io.sent[0].ack({ ok: false });
    if (mode === 'error') io.server('chat:error', { event: 'message' });
    if (mode === 'disconnect') io.server('disconnect');
    await assert.rejects(pending);
    assert.equal(io.count(), 0);
    assert.equal(env.timers.size, 0);
  }
});

test('legacy broadcast confirmation is scoped to room, sender and content', async () => {
  const env = harness();
  const io = socket();
  const pending = env.api.sendConfirmedMessage(io, payload, new AbortController().signal);
  io.server('message', { ...saved, sender: { uuid: peer } });
  io.server('message', saved);
  env.tick();
  assert.deepEqual(plain(await pending), saved);
  assert.equal(io.count(), 0);
});

test('an unconfirmed timeout fails, and unmount abort also removes all listeners', async () => {
  for (const abort of [false, true]) {
    const env = harness();
    const io = socket();
    const controller = new AbortController();
    const pending = env.api.sendConfirmedMessage(io, payload, controller.signal);
    if (abort) controller.abort(); else env.tick();
    await assert.rejects(pending);
    assert.equal(io.count(), 0);
    assert.equal(env.timers.size, 0);
    assert.equal(io.sent.length, 1, 'Never retry a message automatically');
  }
});
