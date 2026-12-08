// Usage: node tests/service-chat.browser.cjs <built-dist> [playwright-core-module]
// No production requests are forwarded: HTTP and WebSocket are intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.argv[3] || 'playwright-core');
const dist = path.resolve(process.argv[2] || 'dist');
const resultsDir = path.join(path.dirname(dist), 'chat-test-results');
fs.mkdirSync(resultsDir, { recursive: true });
const client = { id: 1, uuid: '11111111-1111-4111-8111-111111111111', fullName: 'Cliente Teste', avatar: 'client.png' };
const provider = { id: 2, uuid: '22222222-2222-4222-8222-222222222222', fullName: 'Prestador Teste', avatar: 'provider.png' };
const roomUuid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const serviceUuid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const otherRoom = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const image = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#4C3779"/></svg>';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  let target = path.resolve(dist, `.${pathname}`);
  if (!target.startsWith(dist + path.sep) && target !== dist) { res.writeHead(403); res.end(); return; }
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) target = path.join(dist, 'index.html');
  res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream' });
  fs.createReadStream(target).pipe(res);
});
const report = [];
let browser, origin;

async function fixture(options = {}) {
  const actor = options.role === 'provider' ? provider : client;
  const state = { status: options.status === undefined ? 'pending' : options.status,
    subscriptionId: ['basic', 'premium', 'project'].includes(options.accountType) ? 'fixture-existing' : null, cancelAttempts: 0,
    requests: [], sends: [], joins: [], sockets: new Set(), creationCount: 0, createdKeys: [], errors: [], history: [] };
  state.history = [{ id: 1, content: 'Histórico preservado', filename: options.attachment ? 'old.pdf' : null,
    sender: { uuid: actor.id === 1 ? provider.uuid : client.uuid, full_name: actor.id === 1 ? provider.fullName : client.fullName },
    room_id: 10, rooms: { uuid: roomUuid } }];
  const context = await browser.newContext({ viewport: options.mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, serviceWorkers: 'block' });
  await context.addInitScript(({ actor, mode }) => {
    localStorage.setItem('authToken', 'local-test-token');
    localStorage.setItem('userUuid', actor.uuid);
    localStorage.setItem('isClient', mode);
    localStorage.setItem('planoAtual', 'Gratuito');
  }, { actor, mode: options.providerView || actor.id === 2 ? '0' : '1' });
  const getRoom = () => ({ id: 10, uuid: roomUuid, user: options.reverse ? [provider, client] : [client, provider],
    service: state.status === null ? null : { uuid: serviceUuid, status: state.status, userId: provider.id, clientId: client.id, ratingQuality: 0 },
    messages: options.arrayMessages ? state.history : state.history[state.history.length - 1], createdAt: '2026-01-01T12:00:00Z' });
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) { await route.continue(); return; }
    if (url.hostname !== 'api-protocol.nobisapp.com.br') { await route.abort(); return; }
    state.requests.push({ path: url.pathname, method: request.method(), key: request.headers()['idempotency-key'], body: request.postData() });
    const json = (value, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) });
    if (url.pathname.startsWith('/uploads/')) return route.fulfill({ contentType: 'image/svg+xml', body: image });
    if (url.pathname === '/messages' && request.method() === 'POST') return json('fixture-file.txt');
    if (url.pathname === `/services/room/${roomUuid}/status`) return json(options.notFound ? {} : getRoom(), options.notFound ? 404 : 200);
    if (url.pathname === '/services/rooms/all') return json([getRoom()]);
    if (url.pathname === `/services/${serviceUuid}/status`) {
      if (actor.id !== provider.id) return json({}, 403);
      if (options.noCredits) return json({}, 406);
      state.status = request.postDataJSON().status;
      return json({ uuid: serviceUuid, status: state.status, user: client.uuid });
    }
    if (url.pathname === `/services/${provider.uuid}`) {
      state.creationCount++;
      state.createdKeys.push(request.headers()['idempotency-key']);
      if (options.creationDelay) await new Promise((resolve) => setTimeout(resolve, options.creationDelay));
      if (options.creationFailures && state.creationCount <= options.creationFailures) return json({}, 503);
      if (options.invalidCreation && state.creationCount === 1) return json({});
      return json({ uuid: serviceUuid, room: roomUuid, status: 'pending' });
    }
    if (url.pathname.startsWith('/users/profile/')) return json([{ ...provider, clientRatings: [], payments: [{ type: 'Pix' }], budget: '0', distance: '1', projects: [], portifolios: [], about: 'Prestador de teste', role: 'Serviços', birthdate: '1990-01-01', birthContry: 'Brasil' }]);
    if (url.pathname === '/services') return json([{ uuid: serviceUuid, status: state.status, room: { uuid: roomUuid }, client: { ...client, clientRatings: [] } }]);
    if (url.pathname === '/users') return json({ user: { ...actor, role: 'Fixture', isClient: actor.id === 1, projects: [], payments: [],
      subscriptionId: state.subscriptionId, subscriptionType: state.subscriptionId ? options.accountType : null },
      tokens: options.apiVersion === 'new' ? null : 3, ...(options.apiVersion === 'new' ? { servicesUnlimited: true } : {}) }, options.accountError ? 503 : 200);
    if (url.pathname === '/payments' && request.method() === 'GET') return json({ status: 'active', card: { last_four_digits: '0000', brand: 'Fixture' } }, options.detailsError ? 503 : 200);
    if (url.pathname === '/payments/0' && request.method() === 'DELETE') {
      state.cancelAttempts++;
      if (options.cancelFailures && state.cancelAttempts <= options.cancelFailures) return json({}, 503);
      if (!options.delayedWebhook) state.subscriptionId = null;
      return json({ status: 'canceled' });
    }
    if (url.pathname === '/payments/0' && request.method() === 'PUT') return route.fulfill({ status: options.cardFailure ? 503 : 200, contentType: 'text/plain', body: 'ok' });
    if (url.pathname.startsWith('/payments')) return json({}, 503);
    return json([]);
  });
  await context.routeWebSocket('**/*', (wire) => {
    state.sockets.add(wire);
    wire.onClose(() => state.sockets.delete(wire));
    wire.onMessage((raw) => {
      const text = String(raw);
      if (text.startsWith('40')) { wire.send('40{"sid":"local-fixture"}'); return; }
      const packet = /^42(\d*)(\[.*\])$/.exec(text);
      if (!packet) return;
      const [event, payload] = JSON.parse(packet[2]);
      const ack = (value) => { if (packet[1]) wire.send(`43${packet[1]}${JSON.stringify([value])}`); };
      if (event === 'user:chat') { state.joins.push(payload); ack(state.history); return; }
      if (event !== 'message') return;
      state.sends.push(payload);
      if (options.sendFailure || !['pending', 'active'].includes(state.status)) {
        wire.send(`42${JSON.stringify(['chat:error', { event: 'message', code: options.sendFailure ? 'INTERNAL_ERROR' : 'ROOM_READ_ONLY' }])}`);
        ack({ ok: false, error: { code: 'INTERNAL_ERROR' } });
        return;
      }
      if (options.unconfirmed) return;
      const saved = { id: state.history.length + 1, content: payload.message, filename: payload.filename,
        sender: { id: actor.id, uuid: actor.uuid, full_name: actor.fullName, avatar: actor.avatar }, room_id: 10, rooms: { uuid: roomUuid } };
      state.history.push(saved);
      wire.send(`42${JSON.stringify(['message', saved])}`);
      if (!options.legacy) ack({ ok: true, message: saved });
    });
    wire.send('0{"sid":"local-fixture","upgrades":[],"pingInterval":1000000,"pingTimeout":1000000,"maxPayload":1000000}');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror', (error) => state.errors.push(error.message));
  await page.clock.install();
  return { context, page, state, async open(url = `/chat/${roomUuid}`) { await page.goto(`${origin}${url}`); },
    async send(text) {
      const input = page.getByRole('textbox', { name: 'Mensagem', exact: true });
      await input.waitFor();
      await page.waitForFunction(() => { const input = document.querySelector('input[aria-label="Mensagem"]'); return input && !input.disabled; });
      await input.fill(text);
      await page.getByRole('button', { name: options.mobile ? 'Enviar mensagem' : 'Enviar', exact: true }).click();
    },
    async screenshot(name) { await page.screenshot({ path: path.join(resultsDir, `${name}.png`), fullPage: true }); },
  };
}

async function scenario(name, options, run) {
  const env = await fixture(options);
  try {
    await run(env);
    assert.deepEqual(env.state.errors, [], 'No uncaught page errors');
    report.push({ name, ok: true });
    console.log(`PASS ${name}`);
  } catch (error) {
    await env.screenshot(`failure-${report.length}`).catch(() => {});
    report.push({ name, ok: false, error: error.message });
    console.log(`FAIL ${name}: ${error.message}`);
  } finally { await env.context.close(); }
}

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--disable-background-networking', '--disable-component-update', '--disable-domain-reliability'] });

  for (const role of ['client', 'provider']) {
    await scenario(`${role}-pending-send-and-deduplication`, { role }, async (env) => {
      await env.open();
      await env.page.getByText('Aguardando aceitação', { exact: true }).waitFor();
      await env.send('Olá antes da aceitação');
      await env.page.waitForFunction(() => document.querySelector('input[aria-label="Mensagem"]')?.value === '');
      assert.equal(await env.page.getByText('Olá antes da aceitação', { exact: true }).count(), 1);
      assert.equal(env.state.status, 'pending');
      assert.equal(env.state.requests.filter((request) => request.method === 'PUT').length, 0);
      assert.equal(await env.page.locator('input[type=file]').count(), 0);
    });
    await scenario(`${role}-pending-list-object-and-peer-order`, { role, reverse: role === 'client' }, async (env) => {
      await env.open('/chats');
      await env.page.getByRole('heading', { name: role === 'client' ? 'Prestador Teste' : 'Cliente Teste', exact: true }).waitFor();
      await env.page.getByText('Histórico preservado', { exact: true }).waitFor();
      assert.ok(await env.page.getByText('Aguardando aceitação', { exact: true }).count());
    });
  }
  await scenario('provider-talk-action-does-not-accept', { role: 'provider' }, async (env) => {
    await env.open('/inicio');
    await env.page.locator('.solicitacoes').first().click();
    await env.page.getByRole('button', { name: 'Conversar com o cliente', exact: true }).click();
    await env.page.waitForURL(`**/chat/${roomUuid}`);
    assert.equal(env.state.requests.filter((request) => request.method === 'PUT').length, 0);
  });
  for (const status of ['active', 'cancelled']) {
    await scenario(`provider-changes-pending-to-${status}`, { role: 'provider' }, async (env) => {
      await env.open();
      await env.page.getByRole('button', { name: status === 'active' ? 'Aceitar serviço' : 'Recusar serviço', exact: true }).click();
      await env.page.getByText(status === 'active' ? 'Finalizar serviço' : 'Solicitação recusada ou cancelada', { exact: true }).waitFor();
      assert.equal(env.state.status, status);
      assert.equal(await env.page.getByText('Histórico preservado', { exact: true }).count(), 1);
    });
    await scenario(`credits-406-${status}`, { role: 'provider', noCredits: true }, async (env) => {
      await env.open();
      await env.page.getByRole('button', { name: status === 'active' ? 'Aceitar serviço' : 'Recusar serviço', exact: true }).click();
      await env.page.getByText('Não foi possível alterar esta solicitação. Atualize a página e tente novamente.', { exact: true }).waitFor();
      assert.equal(env.state.status, 'pending');
    });
  }
  await scenario('client-cannot-use-provider-controls', { providerView: true }, async (env) => {
    await env.open();
    await env.page.getByText('Aguardando aceitação', { exact: true }).waitFor();
    assert.equal(await env.page.getByRole('button', { name: 'Aceitar serviço', exact: true }).count(), 0);
    assert.equal(await env.page.getByRole('button', { name: 'Recusar serviço', exact: true }).count(), 0);
  });
  for (const status of ['cancelled', 'completed', null, 'unknown']) {
    await scenario(`read-only-${status}`, { status }, async (env) => {
      await env.open();
      await env.page.getByText('Histórico preservado', { exact: true }).waitFor();
      assert.equal(await env.page.getByRole('textbox', { name: 'Mensagem', exact: true }).count(), 0);
      assert.equal(await env.page.locator('input[type=file]').count(), 0);
    });
  }
  await scenario('failed-send-retains-draft', { sendFailure: true }, async (env) => {
    await env.open();
    await env.send('Texto que deve continuar');
    await env.page.getByText('A mensagem não foi enviada. Seu texto foi mantido. Atualize o status da conversa.', { exact: true }).waitFor();
    assert.equal(await env.page.getByRole('textbox', { name: 'Mensagem', exact: true }).inputValue(), 'Texto que deve continuar');
  });
  await scenario('unconfirmed-send-retains-draft-and-never-retries', { unconfirmed: true }, async (env) => {
    await env.open();
    await env.send('Sem confirmação');
    await env.page.clock.fastForward(10_100);
    await env.page.getByText('Não foi possível confirmar o envio. Seu texto foi mantido; confira o histórico antes de tentar novamente.', { exact: true }).waitFor();
    assert.equal(await env.page.getByRole('textbox', { name: 'Mensagem', exact: true }).inputValue(), 'Sem confirmação');
    assert.equal(env.state.sends.length, 1);
  });
  await scenario('legacy-broadcast-fallback', { legacy: true }, async (env) => {
    await env.open();
    await env.send('Servidor sem callback');
    await env.page.getByText('Servidor sem callback', { exact: true }).waitFor();
    await env.page.clock.fastForward(10_100);
    await env.page.waitForFunction(() => document.querySelector('input[aria-label="Mensagem"]')?.value === '');
  });
  await scenario('polling-refreshes-status-and-stops-after-navigation', {}, async (env) => {
    await env.open();
    await env.page.getByRole('textbox', { name: 'Mensagem', exact: true }).waitFor();
    env.state.status = 'completed';
    await env.page.clock.fastForward(30_100);
    await env.page.getByText('Serviço concluído', { exact: true }).waitFor();
    await env.page.locator('.footer a[href="/chats"]').click();
    await env.page.getByRole('heading', { name: 'Serviços concluídos', exact: true }).waitFor();
    const count = env.state.requests.filter((request) => request.path.includes('/services/room/')).length;
    await env.page.clock.fastForward(60_100);
    assert.equal(env.state.requests.filter((request) => request.path.includes('/services/room/')).length, count);
  });
  await scenario('404-room-is-not-joined', { notFound: true }, async (env) => {
    await env.open();
    await env.page.getByText('Conversa ou serviço não encontrado.', { exact: true }).waitFor();
    assert.equal(await env.page.getByRole('textbox', { name: 'Mensagem', exact: true }).count(), 0);
    assert.equal(env.state.joins.length, 0);
  });
  await scenario('pending-attachments-do-not-expose-download-links', { attachment: true }, async (env) => {
    await env.open();
    await env.page.getByText('Os anexos ficam disponíveis após a aceitação do serviço.', { exact: true }).waitFor();
    assert.equal(await env.page.locator('a[href*="old.pdf"]').count(), 0);
    assert.equal(env.state.requests.some((request) => request.path.endsWith('old.pdf')), false);
  });
  await scenario('active-attachment-flow-remains-available', { status: 'active', attachment: true }, async (env) => {
    await env.open();
    await env.page.getByRole('button', { name: /Selecionar Arquivo/ }).waitFor();
    assert.equal(await env.page.locator('a[href*="old.pdf"]').count(), 1);
  });
  await scenario('active-upload-keeps-the-existing-endpoint', { status: 'active' }, async (env) => {
    await env.open();
    const uploaded = env.page.waitForResponse((response) => response.url().endsWith('/messages') && response.request().method() === 'POST');
    await env.page.locator('input[type=file]').setInputFiles({ name: 'fixture.txt', mimeType: 'text/plain', buffer: Buffer.from('local fixture') });
    await uploaded;
    await env.send('Arquivo do serviço');
    await env.page.locator('a[href*="fixture-file.txt"]').waitFor();
    assert.equal(env.state.sends[0].filename, 'fixture-file.txt');
  });
  await scenario('content-longer-than-schema-limit-is-not-sent', {}, async (env) => {
    await env.open();
    await env.send('x'.repeat(256));
    await env.page.getByText('Use no máximo 255 caracteres.', { exact: true }).waitFor();
    assert.equal(env.state.sends.length, 0);
  });
  await scenario('draft-remains-copyable-when-the-service-ends', {}, async (env) => {
    await env.open();
    await env.page.getByRole('textbox', { name: 'Mensagem', exact: true }).fill('Rascunho preservado');
    env.state.status = 'completed';
    await env.page.clock.fastForward(30_100);
    await env.page.getByText('Texto não enviado: Rascunho preservado', { exact: true }).waitFor();
  });
  await scenario('array-message-previews-remain-compatible', { arrayMessages: true }, async (env) => {
    await env.open('/chats');
    await env.page.getByText('Histórico preservado', { exact: true }).waitFor();
  });
  await scenario('legacy-room-list-does-not-require-a-service', { status: null }, async (env) => {
    await env.open('/chats');
    await env.page.getByText('Histórico de outras conversas', { exact: true }).waitFor();
    await env.page.getByText('Histórico preservado', { exact: true }).waitFor();
  });
  await scenario('completed-service-rating-navigation', { status: 'completed' }, async (env) => {
    await env.open('/chats');
    await env.page.getByRole('button', { name: 'Avaliar Serviço', exact: true }).click();
    await env.page.waitForURL(`**/avaliar-servico/${serviceUuid}`);
  });
  await scenario('active-service-finalization-navigation', { role: 'provider', status: 'active' }, async (env) => {
    await env.open();
    await env.page.getByText('Finalizar serviço', { exact: true }).click();
    await env.page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await env.page.waitForURL(`**/servico-finalizado/${serviceUuid}`);
  });
  await scenario('request-retry-reuses-key-and-new-intention-gets-another', { creationFailures: 1, creationDelay: 100 }, async (env) => {
    await env.open(`/prestador/${provider.uuid}`);
    await env.page.getByRole('button', { name: 'SOLICITAR SERVIÇO', exact: true }).click();
    await env.page.getByRole('button', { name: 'Entendi', exact: true }).evaluate((button) => { button.click(); button.click(); });
    await env.page.getByRole('button', { name: 'Tentar novamente', exact: true }).waitFor();
    assert.equal(env.state.creationCount, 1);
    await env.page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
    await env.page.waitForURL(`**/chat/${roomUuid}`);
    assert.equal(env.state.createdKeys[0], env.state.createdKeys[1]);
    await env.open(`/prestador/${provider.uuid}`);
    await env.page.getByRole('button', { name: 'SOLICITAR SERVIÇO', exact: true }).click();
    await env.page.getByRole('button', { name: 'Entendi', exact: true }).click();
    await env.page.waitForURL(`**/chat/${roomUuid}`);
    assert.notEqual(env.state.createdKeys[1], env.state.createdKeys[2]);
  });
  await scenario('invalid-creation-response-does-not-redirect', { invalidCreation: true }, async (env) => {
    await env.open(`/prestador/${provider.uuid}`);
    await env.page.getByRole('button', { name: 'SOLICITAR SERVIÇO', exact: true }).click();
    await env.page.getByRole('button', { name: 'Entendi', exact: true }).click();
    await env.page.getByRole('button', { name: 'Tentar novamente', exact: true }).waitFor();
    assert.equal(env.page.url().endsWith(`/prestador/${provider.uuid}`), true);
  });
  for (const role of ['client', 'provider']) {
    await scenario(`mobile-${role}-layout-and-send`, { role, mobile: true }, async (env) => {
      await env.open();
      await env.send('Mensagem pelo celular');
      await env.page.getByText('Mensagem pelo celular', { exact: true }).waitFor();
      assert.equal(await env.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'No horizontal overflow');
      await env.screenshot(`mobile-${role}`);
    });
  }
  const noSales = async (env) => {
    assert.equal(await env.page.getByRole('link', { name: /Comprar pacotes|Comprar créditos|Contratar plano/ }).count(), 0);
    assert.equal(await env.page.getByRole('button', { name: /Atualizar Plano|Contratar|Comprar|Upgrade/ }).count(), 0);
    assert.equal(env.state.requests.some((r) => r.path === '/payments' && r.method === 'POST'), false);
    assert.equal(env.state.requests.some((r) => r.path === '/payments/plan'), false);
    assert.equal(await env.page.getByText(/Créditos de solicitações de serviço/).count(), 0);
  };
  for (const apiVersion of ['old', 'new']) {
    for (const accountType of ['free', 'basic', 'premium', 'cancelled']) {
      await scenario(`policy-settings-${apiVersion}-${accountType}`, { role: 'provider', apiVersion, accountType }, async (env) => {
        await env.open('/configuracoes');
        await env.page.locator('.destaquePrestador h2').waitFor();
        assert.equal(await env.page.getByText('Serviços ilimitados', { exact: true }).count(), apiVersion === 'new' ? 1 : 0);
        const subscribed = ['basic', 'premium'].includes(accountType);
        assert.equal(await env.page.getByRole('link', { name: /Gerenciar minha assinatura$/ }).count(), subscribed ? 1 : 0);
        assert.equal(await env.page.getByRole('button', { name: 'Cancelar assinatura existente', exact: true }).count(), subscribed ? 1 : 0);
        await noSales(env);
      });
    }
    await scenario(`policy-direct-purchase-${apiVersion}`, { role: 'provider', apiVersion }, async (env) => {
      await env.open('/compra-creditos');
      await env.page.getByRole('button', { name: 'Voltar às configurações', exact: true }).waitFor();
      if (apiVersion === 'new') await env.page.getByText('Serviços ilimitados', { exact: true }).waitFor();
      assert.equal(await env.page.locator('form').count(), 0);
      assert.equal(await env.page.locator('input').count(), 0);
      await noSales(env);
    });
    for (const accountType of ['free', 'cancelled']) {
      await scenario(`policy-direct-management-${apiVersion}-${accountType}`, { role: 'provider', apiVersion, accountType }, async (env) => {
        await env.open('/gerenciar-assinatura');
        await env.page.getByText('Nenhuma assinatura existente vinculada à sua conta.', { exact: true }).waitFor();
        assert.equal(await env.page.getByRole('button', { name: 'Mudar cartão de cobrança', exact: true }).count(), 0);
        assert.equal(env.state.requests.some((r) => r.path.startsWith('/payments')), false);
        await noSales(env);
      });
    }
    for (const accountType of ['basic', 'premium']) {
      await scenario(`policy-cancel-${apiVersion}-${accountType}`, { role: 'provider', apiVersion, accountType }, async (env) => {
        await env.open('/gerenciar-assinatura');
        await env.page.getByText('Cartão com final 0000', { exact: true }).waitFor();
        await env.page.getByRole('button', { name: 'Cancelar assinatura existente', exact: true }).click();
        await env.page.getByText('Cancelamento solicitado', { exact: true }).waitFor();
        assert.equal(env.state.requests.filter((r) => r.method === 'DELETE' && r.path === '/payments/0').length, 1);
        await noSales(env);
      });
    }
    await scenario(`policy-update-existing-card-${apiVersion}`, { role: 'provider', apiVersion, accountType: 'basic' }, async (env) => {
      await env.open('/gerenciar-assinatura');
      await env.page.getByRole('button', { name: 'Mudar cartão de cobrança', exact: true }).click();
      for (const [label, value] of [
        ['Nome impresso no cartão', 'Fixture'], ['Número do cartão', '0000000000000000'],
        ['Mês de validade', '01'], ['Ano de validade', '2030'], ['CVV', '000'],
        ['Endereço', 'Fixture'], ['CEP', '00000000'], ['Cidade', 'Fixture'], ['Estado', 'XX'], ['País', 'XX'],
      ]) await env.page.getByLabel(label, { exact: true }).fill(value);
      await env.page.getByRole('button', { name: 'Salvar mudanças', exact: true }).click();
      await env.page.getByText('Cartão de cobrança atualizado.', { exact: true }).waitFor();
      const update = env.state.requests.find((r) => r.path === '/payments/0' && r.method === 'PUT');
      assert.equal(JSON.parse(update.body).card.holderName, 'Fixture');
      assert.equal(JSON.parse(update.body).card.number, '0000000000000000');
      await noSales(env);
    });
  }
  await scenario('policy-account-error-does-not-enable-financial-actions', { role: 'provider', apiVersion: 'new', accountType: 'premium', accountError: true }, async (env) => {
    await env.open('/gerenciar-assinatura');
    await env.page.getByText('Não foi possível consultar sua conta. Atualize a página ou entre novamente.', { exact: true }).waitFor();
    assert.equal(env.state.requests.some((r) => r.path.startsWith('/payments')), false);
    await noSales(env);
  });
  await scenario('policy-cancellation-can-be-retried-after-failure', { role: 'provider', apiVersion: 'new', accountType: 'premium', cancelFailures: 1 }, async (env) => {
    await env.open('/gerenciar-assinatura');
    const cancel = env.page.getByRole('button', { name: 'Cancelar assinatura existente', exact: true });
    await cancel.click();
    await env.page.getByText('Não foi possível cancelar a assinatura. Tente novamente.', { exact: true }).waitFor();
    assert.equal(env.state.cancelAttempts, 1);
    await cancel.click();
    await env.page.getByText('Cancelamento solicitado', { exact: true }).waitFor();
    assert.equal(env.state.cancelAttempts, 2);
    await noSales(env);
  });
  await scenario('policy-pending-webhook-does-not-repeat-cancellation', { role: 'provider', apiVersion: 'new', accountType: 'basic', delayedWebhook: true }, async (env) => {
    await env.open('/gerenciar-assinatura');
    const cancel = env.page.getByRole('button', { name: 'Cancelar assinatura existente', exact: true });
    await cancel.click();
    await env.page.getByText('Cancelamento solicitado', { exact: true }).waitFor();
    await env.page.getByText('Cartão com final 0000', { exact: true }).waitFor();
    assert.equal(await cancel.isDisabled(), true);
    assert.equal(env.state.cancelAttempts, 1);
    await noSales(env);
  });
  await scenario('policy-settings-cancellation-remains-available', { role: 'provider', apiVersion: 'old', accountType: 'premium' }, async (env) => {
    await env.open('/configuracoes');
    await env.page.getByRole('button', { name: 'Cancelar assinatura existente', exact: true }).click();
    await env.page.getByText('Cancelamento solicitado com sucesso.', { exact: true }).waitFor();
    assert.equal(env.state.cancelAttempts, 1);
    await noSales(env);
  });
  await scenario('policy-mobile-settings', { role: 'provider', apiVersion: 'new', accountType: 'basic', mobile: true }, async (env) => {
    await env.open('/configuracoes');
    await env.page.getByText('Serviços ilimitados', { exact: true }).waitFor();
    assert.equal(await env.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
    await env.screenshot('policy-mobile-settings');
    await noSales(env);
  });

  await scenario('desktop-provider-layout', { role: 'provider' }, async (env) => {
    await env.open();
    await env.page.getByRole('button', { name: 'Aceitar serviço', exact: true }).waitFor();
    assert.equal(await env.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
    await env.screenshot('desktop-provider');
  });
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => {
  fs.writeFileSync(path.join(resultsDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ passed: report.filter((item) => item.ok).length, failed: report.filter((item) => !item.ok).length }));
  if (report.some((item) => !item.ok)) process.exitCode = 1;
  await browser?.close();
  server.close();
});
