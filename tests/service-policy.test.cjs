const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const uuid = '22222222-2222-4222-8222-222222222222';

function harness(body, status = 200) {
  const calls = [], timers = new Set();
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(path.join(root, 'src/services/servicePolicy.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
  }).outputText;
  vm.runInNewContext(source, {
    exports, AbortController,
    require(name) { assert.equal(name, '../components/assets/schemas/baseUrl'); return { default: 'https://fixture.invalid' }; },
    setTimeout(fn) { timers.add(fn); return fn; }, clearTimeout(fn) { timers.delete(fn); },
    async fetch(url, options) {
      calls.push({ url, options });
      return { ok: status >= 200 && status < 300, status, json: async () => body };
    },
  });
  return { api: exports, calls, timers };
}

for (const subscriptionType of [null, 'basic', 'premium', 'project']) {
  test(`old and new responses work without inventing unlimited access for ${subscriptionType}`, async () => {
    for (const current of [false, true]) {
      const data = { user: { uuid, subscriptionType }, tokens: current ? null : 3,
        ...(current ? { servicesUnlimited: true } : {}) };
      const env = harness(data);
      const result = await env.api.loadServicePolicy('fixture-token');
      assert.equal(env.api.hasUnlimitedServices(result), current);
      assert.equal(result.tokens, current ? null : 3);
      assert.equal(env.calls[0].options.cache, 'no-store');
      assert.equal(env.timers.size, 0);
    }
  });
}

test('subscription presence depends only on a real API subscription ID', () => {
  const { api } = harness({});
  for (const subscriptionType of [null, 'basic', 'premium', 'project']) {
    for (const subscriptionId of [null, undefined, '', ' ']) {
      assert.equal(api.hasExistingSubscription({ user: { uuid, subscriptionType, subscriptionId } }), false);
    }
    assert.equal(api.hasExistingSubscription({ user: { uuid, subscriptionType, subscriptionId: 'fixture-existing' } }), true);
  }
  assert.equal(api.hasExistingSubscription(null), false);
  for (const servicesUnlimited of [null, false, undefined, 'true', 1]) {
    assert.equal(api.hasUnlimitedServices({ user: { uuid }, tokens: null, servicesUnlimited }), false);
  }
});

test('missing authentication never performs an account or financial request', async () => {
  const env = harness({});
  for (const call of [() => env.api.loadServicePolicy(null), () => env.api.loadExistingSubscription(null),
    () => env.api.cancelExistingSubscription(null), () => env.api.updateSubscriptionCard(null, {})]) {
    await assert.rejects(call, /sessão expirou/);
  }
  assert.equal(env.calls.length, 0);
});

test('HTTP errors cannot be reported as successful cancellation or card updates', async () => {
  for (const status of [400, 401, 403, 503]) {
    const env = harness({ private: 'fixture' }, status);
    await assert.rejects(env.api.cancelExistingSubscription('fixture-token'));
    await assert.rejects(env.api.updateSubscriptionCard('fixture-token', {}));
    assert.equal(env.timers.size, 0);
  }
});

test('invalid account responses fail without granting subscription management', async () => {
  for (const data of [null, [], {}, { user: null }, { user: {} }]) {
    await assert.rejects(harness(data).api.loadServicePolicy('fixture-token'));
  }
});

test('existing subscription queries expose only status and masked card metadata', async () => {
  const env = harness({ status: 'active', card: { last_four_digits: '0000', brand: 'Fixture', number: 'private', cvv: 'private' } });
  const result = await env.api.loadExistingSubscription('fixture-token');
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { status: 'active', lastFourDigits: '0000', brand: 'Fixture' });
  assert.equal(env.calls[0].url, 'https://fixture.invalid/payments');
});

test('existing financial operations preserve endpoints and accept legacy plain success responses', async () => {
  const env = harness('ok');
  const payload = { card: { holderName: 'Fixture', number: '0000000000000000', expMonth: 1, expYear: 2030, cvv: '000' },
    billing_address: { line1: 'Fixture', zipCode: '00000000', city: 'Fixture', state: 'XX', country: 'XX' } };
  await env.api.updateSubscriptionCard('fixture-token', payload);
  await env.api.cancelExistingSubscription('fixture-token');
  assert.deepEqual(env.calls.map((call) => call.options.method), ['PUT', 'DELETE']);
  assert.equal(env.calls.every((call) => call.url.endsWith('/payments/0')), true);
  assert.equal(JSON.parse(env.calls[0].options.body).card.holderName, 'Fixture');
  assert.equal(env.calls.some((call) => call.options.method === 'POST'), false);
  assert.equal(env.timers.size, 0);
});
