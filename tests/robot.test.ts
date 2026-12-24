import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Sqlite from 'node:sqlite';
import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from 'node:crypto';
// @ts-expect-error: o robô é JavaScript puro, para colar direto na Cloudflare.
import * as worker from '../worker/robo.js';
import { CONFIG } from '@/config';
import { getDb, RoutigDB, setDbForTests } from '@/data/db';
import { robotHandles, upcomingAlerts, updatePush, type PushText } from '@/data/pushRepo';
import { completeStop, createQuick, loadRouteDay } from '@/data/routeRepo';
import { addDays, todayKey } from '@/domain/dates';
import { DEFAULT_NOTIF_CONFIG } from '@/domain/notifications';
import { parseQuick } from '@/domain/quickParse';
import { captureGoogleReturn, getToken, googleNeedsLogin, startGoogleLogin, takeGoogleReturn } from '@/services/google';

/* ---------- Banco D1 de mentira, sobre o SQLite de verdade ---------- */

function fakeD1() {
  const { DatabaseSync } = (process as unknown as { getBuiltinModule: (n: string) => typeof Sqlite }).getBuiltinModule('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const prepare = (sql: string) => {
    let args: Array<string | number> = [];
    // O SQLite do Node numera ?1, ?2 pelo nome.
    const named = () => Object.fromEntries(args.map((a, i) => [`?${i + 1}`, a]));
    const st = {
      bind: (...a: Array<string | number>) => {
        args = a;
        return st;
      },
      all: async () => ({ results: args.length ? db.prepare(sql).all(named()) : db.prepare(sql).all() }),
      first: async () => (args.length ? db.prepare(sql).get(named()) : db.prepare(sql).get()) ?? null,
      run: async () => (args.length ? db.prepare(sql).run(named()) : db.prepare(sql).run()),
    };
    return st;
  };
  return { prepare, batch: async (l: Array<{ run: () => Promise<unknown> }>) => { for (const s of l) await s.run(); }, count: (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n };
}

/* ---------- Um aparelho de mentira, que abre o aviso como o navegador abre (RFC 8291) ---------- */

function fakeDevice(name = 'a') {
  const ecdh = createECDH('prime256v1');
  const pub = ecdh.generateKeys();
  const auth = Buffer.alloc(16, name);
  const hkdf = (salt: Buffer, ikm: Buffer, info: Buffer, len: number) => createHmac('sha256', createHmac('sha256', salt).update(ikm).digest()).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, len);
  return {
    sub: { endpoint: `https://web.push.apple.com/${name}`, keys: { p256dh: pub.toString('base64url'), auth: auth.toString('base64url') } },
    open(body: Buffer): string {
      const salt = body.subarray(0, 16);
      const idlen = body[20]!;
      const server = body.subarray(21, 21 + idlen);
      const ikm = hkdf(auth, ecdh.computeSecret(server), Buffer.concat([Buffer.from('WebPush: info\0'), pub, server]), 32);
      const d = createDecipheriv('aes-128-gcm', hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12));
      const data = body.subarray(21 + idlen);
      d.setAuthTag(data.subarray(-16));
      const plain = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
      expect(plain.at(-1)).toBe(2);
      return plain.subarray(0, -1).toString();
    },
  };
}

const APP = 'https://lucasyung2012-dev.github.io';
const ID = 'x.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata openid';
let env: { DB: ReturnType<typeof fakeD1>; GOOGLE_CLIENT_ID: string; GOOGLE_CLIENT_SECRET: string };
let pushStatus = 201;
let google: (q: URLSearchParams) => [number, unknown];
const pushed: Array<{ url: string; auth: string; body: Buffer }> = [];
const googleCalls: URLSearchParams[] = [];

const call = async (path: string, body?: unknown, origin = APP) => {
  const r: Response = await worker.default.fetch(new Request(`https://robo.test${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { Origin: origin }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env);
  return { status: r.status, json: (await r.json()) as Record<string, unknown>, headers: r.headers };
};

beforeEach(() => {
  env = { DB: fakeD1(), GOOGLE_CLIENT_ID: ID, GOOGLE_CLIENT_SECRET: 'segredo' };
  pushStatus = 201;
  pushed.length = 0;
  googleCalls.length = 0;
  google = () => [200, { access_token: 'ACC', expires_in: 3599, refresh_token: 'REN', scope: SCOPE }];
  localStorage.clear();
  sessionStorage.clear();
  CONFIG.robotUrl = 'https://robo.test';
  CONFIG.googleClientId = 'cliente.apps.googleusercontent.com';
  vi.stubGlobal('fetch', async (url: string, init: { headers: Record<string, string>; body: unknown }) => {
    if (url.startsWith('https://robo.test')) return worker.default.fetch(new Request(url, { ...(init as RequestInit), headers: { ...init?.headers, Origin: APP } }), env);
    if (url.startsWith('https://oauth2.googleapis.com/')) {
      googleCalls.push(new URLSearchParams(String(init.body)));
      const [status, json] = google(googleCalls.at(-1)!);
      return new Response(JSON.stringify(json), { status });
    }
    pushed.push({ url, auth: init.headers.Authorization!, body: Buffer.from(init.body as Uint8Array) });
    return new Response(null, { status: pushStatus });
  });
});
afterEach(() => {
  CONFIG.robotUrl = '';
  CONFIG.googleClientId = '';
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

describe('robô: avisos', () => {
  const A = 'codigo-aaaa';
  const B = 'codigo-bbbb';

  it('manda só na hora, uma vez, criptografado para o aparelho e assinado', async () => {
    const dev = fakeDevice();
    const now = Date.now();
    expect((await call('/avisos', { aparelho: dev.sub, avisos: [[now + 60_000, A], [now + 600_000, B]] })).status).toBe(200);
    expect(await worker.rodada(env, now)).toBe(0);
    expect(await worker.rodada(env, now + 61_000)).toBe(1);
    expect(await worker.rodada(env, now + 62_000)).toBe(0);
    expect(pushed).toHaveLength(1);
    expect(pushed[0]!.url).toBe(dev.sub.endpoint);
    expect(JSON.parse(dev.open(pushed[0]!.body))).toEqual({ id: A });

    // A assinatura vale com a chave pública que o app usa para se inscrever.
    const { json } = await call('/');
    const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(pushed[0]!.auth)!;
    expect(k).toBe(json.chaveDosAvisos);
    const raw = Buffer.from(k!, 'base64url');
    const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
    const [h, p, s] = jwt!.split('.');
    expect(verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s!, 'base64url'))).toBe(true);
    expect(JSON.parse(Buffer.from(p!, 'base64url').toString()).aud).toBe('https://web.push.apple.com');
  });

  it('lista nova troca a antiga; cada aparelho tem a sua; apagar tira tudo', async () => {
    const [one, two] = [fakeDevice('a'), fakeDevice('b')];
    const at = Date.now() + 60_000;
    await call('/avisos', { aparelho: one.sub, avisos: [[at, A]] });
    await call('/avisos', { aparelho: two.sub, avisos: [[at, A]] });
    await call('/avisos', { aparelho: one.sub, avisos: [] });
    expect(env.DB.count('avisos')).toBe(1);
    await call('/avisos/apagar', { endereco: two.sub.endpoint });
    expect([env.DB.count('avisos'), env.DB.count('aparelhos')]).toEqual([0, 1]);
  });

  it('serviço fora do ar tenta de novo; aparelho que saiu é esquecido; aviso velho não chega', async () => {
    const dev = fakeDevice();
    const at = Date.now() + 60_000;
    await call('/avisos', { aparelho: dev.sub, avisos: [[at, A], [at + 3_600_000, B]] });
    pushStatus = 503;
    expect(await worker.rodada(env, at)).toBe(0);
    pushStatus = 201;
    expect(await worker.rodada(env, at + 60_000)).toBe(1);
    expect(await worker.rodada(env, at + 3_600_000 + 31 * 60_000)).toBe(0);
    expect(env.DB.count('avisos')).toBe(0);
    await call('/avisos', { aparelho: dev.sub, avisos: [[at, A]] });
    pushStatus = 410;
    await worker.rodada(env, at);
    expect(env.DB.count('aparelhos')).toBe(0);
  });

  it('recusa outro site, endereço que não é de avisos e lista estranha', async () => {
    const dev = fakeDevice();
    expect((await call('/avisos', { aparelho: dev.sub, avisos: [] }, 'https://outro.site')).status).toBe(403);
    for (const endpoint of ['https://exemplo.com/x', 'http://web.push.apple.com/x', 'https://push.apple.com.mau.site/x']) expect((await call('/avisos', { aparelho: { ...dev.sub, endpoint }, avisos: [] })).status).toBe(400);
    expect((await call('/avisos', { aparelho: dev.sub, avisos: [[1, 'Dentista às 15h']] })).status).toBe(400);
    expect((await call('/nada', {})).status).toBe(404);
    await call('/');
    expect(env.DB.count('aparelhos')).toBe(0);
  });

  it('abrir o endereço mostra se está ligado, sem segredo', async () => {
    const r = await call('/');
    expect(r.json).toMatchObject({ robo: 'routig', banco: true, google: true });
    expect(JSON.stringify(r.json)).not.toContain('segredo');
  });
});

describe('Google pelo robô: entra uma vez e o acesso se renova', () => {
  async function login(email = '') {
    const url = await new Promise<string>((ok) => startGoogleLogin(ID, email, ok));
    const q = new URL(url).searchParams;
    history.replaceState(null, '', `/?code=COD&state=${q.get('state')}`);
    captureGoogleReturn();
    return q;
  }

  it('login com código: o endereço fica limpo, e o acesso vencido é renovado sem janela', async () => {
    const q = await login();
    expect(Object.fromEntries(q)).toMatchObject({ response_type: 'code', access_type: 'offline', code_challenge_method: 'S256' });
    expect(location.href).not.toContain('COD');
    expect(location.hash).toBe('#/settings/account');
    expect(takeGoogleReturn()).toEqual({ error: '' });
    // Este endereço de teste não é o do app: o robô só aceita voltar para os endereços dele.
    vi.stubGlobal('location', { origin: APP, pathname: '/ROUTIG/', hash: '' });
    // Dois pedidos ao mesmo tempo: o código só pode ser usado uma vez.
    expect(await Promise.all([getToken(ID, true), getToken(ID, false)])).toEqual(['ACC', 'ACC']);
    expect(googleCalls).toHaveLength(1);
    expect(Object.fromEntries(googleCalls[0]!)).toMatchObject({ grant_type: 'authorization_code', code: 'COD', client_secret: 'segredo', redirect_uri: `${APP}/ROUTIG/` });

    // Uma hora depois.
    localStorage.setItem('routig.google.token', JSON.stringify({ value: 'ACC', until: Date.now() - 1, clientId: ID }));
    google = () => [200, { access_token: 'NOVO', expires_in: 3599, scope: SCOPE }];
    expect(googleNeedsLogin(ID)).toBe(false);
    expect(await getToken(ID, false)).toBe('NOVO');
    expect(googleCalls[1]!.get('refresh_token')).toBe('REN');
  });

  it('chave errada no robô: diz o motivo e o código já usado não prende o próximo login', async () => {
    await login();
    vi.stubGlobal('location', { origin: APP, pathname: '/ROUTIG/', hash: '' });
    google = () => [401, { error: 'invalid_client' }];
    await expect(getToken(ID, true)).rejects.toThrow('robot-key');
    expect(googleNeedsLogin(ID)).toBe(true);
  });

  it('sem internet não perde o login; acesso desfeito na conta pede para entrar de novo', async () => {
    localStorage.setItem('routig.google.renew', JSON.stringify({ value: 'REN', clientId: ID }));
    google = () => [500, {}];
    await expect(getToken(ID, false)).rejects.toThrow('robot-key');
    expect(googleNeedsLogin(ID)).toBe(false);
    google = () => [400, { error: 'invalid_grant' }];
    await expect(getToken(ID, false)).rejects.toThrow('google-expired');
    expect(googleNeedsLogin(ID)).toBe(true);
  });
});

describe('app: agenda os próximos dias no robô', () => {
  const T = todayKey();
  const NOON = new Date(`${T}T08:00:00`);
  const cfg = { ...DEFAULT_NOTIF_CONFIG, system: true };
  const test: PushText = { title: 'ROUTIG', body: 'teste', tag: 'test', path: '/' };
  beforeEach(() => setDbForTests(new RoutigDB(`test-robot-${Math.random().toString(36).slice(2)}`)));

  it('compromisso daqui a 5 dias entra; de noite (silêncio) não; lembrete da rota some ao concluir', async () => {
    const add = (s: string) => createQuick({ ...parseQuick(s, T)!, date: addDays(T, 5), endDate: addDays(T, 5) });
    await add('dentista amanhã 15h');
    await add('filme amanhã 23h');
    await createQuick(parseQuick('tocar violão 7 vezes por semana', T)!);
    const list = async () => (await upcomingAlerts(cfg, 1, NOON)).map((a) => `${a.category} ${a.at.slice(0, 16)}`);
    expect((await list()).filter((x) => x.startsWith('events'))).toEqual([`events ${addDays(T, 5)}T14:30`, `events ${addDays(T, 5)}T15:00`]);
    expect((await list()).filter((x) => x.startsWith('route') && x.endsWith('19:00'))).toEqual([0, 1, 2].map((d) => `route ${addDays(T, d)}T19:00`));
    await completeStop((await loadRouteDay(T, T, 1)).stops.find((s) => s.source === 'goal')!, T);
    expect(await list()).not.toContain(`route ${T}T19:00`);
  });

  it('o robô recebe só hora e código; o texto fica no aparelho; sem mudança não manda de novo', async () => {
    const dev = fakeDevice();
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager: { getSubscription: async () => ({ endpoint: dev.sub.endpoint, toJSON: () => dev.sub }) } }) } });
    const real = globalThis.fetch;
    const spy = vi.fn(real);
    vi.stubGlobal('fetch', spy);
    await createQuick({ ...parseQuick('dentista amanhã 15h', T)!, date: addDays(T, 1), endDate: addDays(T, 1) });
    expect(await getDb().events.count()).toBe(1);
    const alerts = (await upcomingAlerts(cfg, 1)).filter((a) => a.category === 'events');
    const text = () => ({ title: 'Hora do Dentista', body: 'sorria' });
    await updatePush(alerts, text, test);
    await updatePush(alerts, text, test);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(String(spy.mock.calls[0]![1]!.body)).not.toMatch(/dentista|event/i);
    expect(env.DB.count('avisos')).toBe(2);
    expect(robotHandles(alerts[0]!.key)).toBe(true);
    // O código que chega no aviso abre a frase guardada aqui.
    await worker.rodada(env, new Date(alerts[0]!.at).getTime());
    const { id } = JSON.parse(dev.open(pushed[0]!.body)) as { id: string };
    const saved = await new Promise((ok) => {
      const r = indexedDB.open('routig-push', 1);
      r.onsuccess = () => (r.result.transaction('texts').objectStore('texts').get(id).onsuccess = (e) => ok((e.target as IDBRequest).result));
    });
    expect(saved).toMatchObject({ title: 'Hora do Dentista', path: '/calendar' });
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });
});

describe('robô: ditado', () => {
  const ai = (text: string) => ({ run: vi.fn(async (_m: string, _i: Record<string, unknown>) => ({ text })) });
  const on = (AI: unknown) => Object.assign(env, { AI });

  it('só aparece ligado quando a IA foi ligada', async () => {
    expect((await call('/')).json.ditado).toBe(false);
    expect((await call('/ditado', { audio: 'AAAA' })).status).toBe(503);
    on(ai(''));
    expect((await call('/')).json.ditado).toBe(true);
  });
  it('manda o áudio e devolve o texto, em português', async () => {
    const a = ai(' Toquei violão ');
    on(a);
    const { json } = await call('/ditado', { audio: 'AAAA', lingua: 'pt', palavras: 'Kumon, Violão' });
    expect(json).toEqual({ texto: 'Toquei violão' });
    expect(a.run.mock.calls[0]![1]).toMatchObject({ audio: 'AAAA', language: 'pt', initial_prompt: 'Kumon, Violão.' });
  });
  it('recusa outro site, lixo e mais de 100 por dia', async () => {
    on(ai('x'));
    expect((await call('/ditado', { audio: 'AAAA' }, 'https://outro.site')).status).toBe(403);
    expect((await call('/ditado', { audio: '<html>' })).status).toBe(400);
    for (let i = 0; i < 100; i++) await call('/ditado', { audio: 'AAAA' });
    expect((await call('/ditado', { audio: 'AAAA' })).status).toBe(429);
  });
});

describe('robô: lições', () => {
  const answer = (content: unknown, status = 200) => vi.fn(async (_u: string, _o: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), { status }));
  it('só com a chave: monta a lição, corrige, respeita o limite e nunca mostra a chave', async () => {
    const pedido = { materia: 'Biologia', assunto: 'Célula', contado: 'x', lingua: 'pt' };
    expect((await call('/')).json.aula).toBe(false);
    expect((await call('/aula', pedido)).status).toBe(503);
    Object.assign(env, { GROQ_API_KEY: 'segredo' });
    expect((await call('/')).json.aula).toBe(true);
    const f = answer({ explicacao: ['oi'] });
    vi.stubGlobal('fetch', f);
    expect((await call('/aula', pedido)).json).toEqual({ licao: { explicacao: ['oi'] } });
    expect((f.mock.calls[0]![1].headers as Record<string, string>).Authorization).toBe('Bearer segredo');
    expect((await call('/aula', { ...pedido, assunto: '' })).status).toBe(400);
    expect((await call('/aula', pedido, 'https://outro.site')).status).toBe(403);
    vi.stubGlobal('fetch', answer({ nota: 'inventada', comentario: 'boa' }));
    expect((await call('/corrigir', { pergunta: 'O que é?', resposta: 'isso' })).json).toEqual({ nota: 'quase', comentario: 'boa' });
    vi.stubGlobal('fetch', answer({ passos: ['Escolher o tema', 3] }));
    expect((await call('/passos', { objetivo: 'fazer um jogo', ate: '2030-01-10' })).json).toEqual({ passos: ['Escolher o tema', '3'] });
    vi.stubGlobal('fetch', answer({}, 401));
    const ruim = await call('/aula', pedido);
    expect([ruim.status, JSON.stringify(ruim.json).includes('segredo')]).toEqual([503, false]);
    vi.stubGlobal('fetch', answer({ explicacao: [] }));
    for (let i = 0; i < 80; i++) await call('/aula', pedido);
    expect((await call('/aula', pedido)).status).toBe(429);
  });
});
