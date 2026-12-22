/**
 * Conta Google no navegador (V2, decisões D10 e D11). O app usa só a pasta oculta do próprio app
 * no Drive do usuário (escopo `drive.appdata`): não enxerga nenhum outro arquivo do Drive.
 * O acesso do Google dura ~1 hora. Com o robô (worker/robo.js), o aparelho guarda também uma
 * renovação e pega um acesso novo sozinho; sem o robô, a pessoa toca em Reconectar.
 * O ID do cliente OAuth é criado pelo dono no Google Cloud (docs/GOOGLE-CLOUD.md).
 */

import { askRobot, robotRenews, RobotError } from './robot';

const GIS_SRC = 'https://accounts.google.com/gsi/client';
export const SCOPES = 'https://www.googleapis.com/auth/drive.appdata openid email profile';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  scope?: string;
}
interface TokenClient {
  requestAccessToken: (o?: { prompt?: string }) => void;
}
interface GoogleNs {
  accounts: { oauth2: { initTokenClient: (c: { client_id: string; scope: string; login_hint?: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => TokenClient } };
}

let loading: Promise<GoogleNs> | null = null;
function loadGis(): Promise<GoogleNs> {
  const w = window as unknown as { google?: GoogleNs };
  if (w.google?.accounts?.oauth2) return Promise.resolve(w.google);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => (w.google ? resolve(w.google) : reject(new Error('gis')));
    s.onerror = () => {
      loading = null;
      reject(new Error('gis'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/* ---------- Acesso (token de ~1 hora) ---------- */

const TOKEN_KEY = 'routig.google.token';
const PENDING = 'routig.google.pending';
const RETURNED = 'routig.google.returned';
/** Renovação que dura (só com o robô) e o código da volta do login, ainda não trocado. */
const RENEW_KEY = 'routig.google.renew';
const CODE_KEY = 'routig.google.code';

interface StoredToken {
  value: string;
  /** Até quando vale (epoch ms). */
  until: number;
  clientId: string;
  /** Conta dona do token, depois de conferida. */
  email?: string;
}

function readJson<T>(store: Storage, key: string): T | null {
  try {
    return JSON.parse(store.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

/** Fica guardado neste aparelho: fechar e abrir o app dentro da hora não pede login de novo. */
function saveToken(t: StoredToken): void {
  try {
    localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
  } catch {
    /* sem armazenamento: o próximo acesso pede login */
  }
}

function validToken(clientId: string): StoredToken | null {
  const t = readJson<StoredToken>(localStorage, TOKEN_KEY);
  return t && t.clientId === clientId && Date.now() < t.until - 60_000 ? t : null;
}

interface Renewal {
  value: string;
  clientId: string;
}
interface LoginCode {
  code: string;
  verifier: string;
  clientId: string;
}
interface RobotAccess {
  access: string;
  dura: number;
  renovar: string;
  escopo: string;
}

let renewing: Promise<string> | null = null;

/** Pega um acesso novo pelo robô, sem janela. Pedidos ao mesmo tempo usam a mesma ida. */
function renew(clientId: string): Promise<string> {
  renewing ??= (async () => {
    const login = readJson<LoginCode>(localStorage, CODE_KEY);
    const saved = readJson<Renewal>(localStorage, RENEW_KEY);
    try {
      let r: RobotAccess;
      if (login?.clientId === clientId) {
        r = await askRobot<RobotAccess>('/google/entrar', { codigo: login.code, prova: login.verifier, volta: googleRedirectUri() });
        localStorage.removeItem(CODE_KEY);
        if (!r.escopo.includes('drive.appdata')) throw new Error('google-scope');
      } else r = await askRobot<RobotAccess>('/google/renovar', { renovar: saved?.value ?? '' });
      if (r.renovar) localStorage.setItem(RENEW_KEY, JSON.stringify({ value: r.renovar, clientId } satisfies Renewal));
      saveToken({ value: r.access, until: Date.now() + r.dura * 1000, clientId });
      return r.access;
    } catch (e) {
      // Só esquece a renovação quando o Google diz que ela não vale mais; sem internet, tenta depois.
      if (!(e instanceof RobotError)) throw e;
      // O código da volta só vale uma vez: recusado, o próximo toque começa um login novo.
      if (login) localStorage.removeItem(CODE_KEY);
      // O Google não aceitou a chave que está no robô: não adianta a pessoa tentar de novo.
      if (e.code === 'google' || e.code === 'sem-google') throw new Error('robot-key');
      if (e.code !== 'entrar-de-novo') throw e;
      localStorage.removeItem(login ? CODE_KEY : RENEW_KEY);
      throw new Error('google-expired');
    }
  })().finally(() => (renewing = null));
  return renewing;
}

/** Precisa entrar de novo? (Sem janela: só olha o que está guardado.) */
export function googleNeedsLogin(clientId: string): boolean {
  return !validToken(clientId) && !canRenew(clientId);
}

const canRenew = (clientId: string) => robotRenews() && (readJson<Renewal>(localStorage, RENEW_KEY)?.clientId === clientId || readJson<LoginCode>(localStorage, CODE_KEY)?.clientId === clientId);

/** Esquece o acesso deste aparelho. Não revoga na conta: isso desligaria também os outros aparelhos. */
export function forgetGoogleToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PENDING);
    localStorage.removeItem(RENEW_KEY);
    localStorage.removeItem(CODE_KEY);
  } catch {
    /* sem armazenamento */
  }
}

/**
 * Token para falar com o Drive. Sem `interactive`, nunca abre janela: se venceu, avisa com
 * "google-expired" e a tela oferece reconectar. Com `interactive` (a partir de um toque), abre a
 * janela do Google; só pede a permissão completa na primeira vez.
 */
export async function getToken(clientId: string, interactive: boolean, email = ''): Promise<string> {
  const saved = validToken(clientId);
  if (saved) return saved.value;
  if (canRenew(clientId)) return renew(clientId);
  // Com o robô, o login é sempre pela página do Google: a janela daria um acesso de só 1 hora.
  if (!interactive || robotRenews()) throw new Error('google-expired');
  const g = await loadGis();
  return new Promise((resolve, reject) => {
    const client = g.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES,
      ...(email ? { login_hint: email } : {}),
      callback: (r) => {
        if (!r.access_token) return reject(new Error(r.error === 'access_denied' ? 'google-denied' : (r.error ?? 'token')));
        if (r.scope !== undefined && !r.scope.includes('drive.appdata')) return reject(new Error('google-scope'));
        saveToken({ value: r.access_token, until: Date.now() + Number(r.expires_in ?? 3600) * 1000, clientId });
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e.type)),
    });
    client.requestAccessToken({ prompt: email ? '' : 'consent' });
  });
}

/** Confere de quem é o acesso: entrar com outra conta não pode misturar os dados. */
export async function googleAccount(clientId: string, access: string): Promise<{ email: string; name: string }> {
  const saved = validToken(clientId);
  if (saved?.email && saved.value === access) return { email: saved.email, name: '' };
  const me = await whoAmI(access);
  if (saved && saved.value === access) saveToken({ ...saved, email: me.email });
  return me;
}

/* ---------- Login saindo do app e voltando (o que funciona no iPhone e no iPad) ---------- */

interface Pending {
  state: string;
  clientId: string;
  /** Tela em que a pessoa estava, para voltar a ela. */
  back: string;
  /** Prova do login pelo robô (PKCE). */
  verifier?: string;
  /** Primeiro login (termina na tela de sincronização) ou só renovar o acesso. */
  connect: boolean;
}

/** Endereço de volta (cadastrar em "URIs de redirecionamento autorizados" no Google Cloud). */
export function googleRedirectUri(): string {
  return `${location.origin}${location.pathname}`;
}

/** Endereço do login do Google. Exportado para os testes. */
export function googleLoginUrl(clientId: string, state: string, email = '', challenge = ''): string {
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: googleRedirectUri(), response_type: challenge ? 'code' : 'token', scope: SCOPES, state, include_granted_scopes: 'true' });
  if (challenge) {
    // "offline" + "consent": o Google só entrega a renovação quando a tela de permissão aparece.
    q.set('access_type', 'offline');
    q.set('prompt', email ? 'consent' : 'select_account consent');
    q.set('code_challenge', challenge);
    q.set('code_challenge_method', 'S256');
    if (email) q.set('login_hint', email);
  } else if (email) q.set('login_hint', email);
  else q.set('prompt', 'select_account');
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

const randomHex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

export function startGoogleLogin(clientId: string, email = '', go: (url: string) => void = (u) => location.assign(u)): void {
  const state = randomHex(16);
  const p: Pending = { state, clientId, back: email ? location.hash : '#/settings/account', connect: !email };
  if (robotRenews()) {
    const verifier = randomHex(32);
    localStorage.setItem(PENDING, JSON.stringify({ ...p, verifier } satisfies Pending));
    void crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then((h) => {
      const challenge = btoa(String.fromCharCode(...new Uint8Array(h))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      go(googleLoginUrl(clientId, state, email, challenge));
    });
    return;
  }
  localStorage.setItem(PENDING, JSON.stringify(p));
  go(googleLoginUrl(clientId, state, email));
}

/**
 * Chamado ao abrir o app, antes do roteador: se a página voltou do Google com o acesso no endereço,
 * guarda, limpa o endereço e volta para a tela em que a pessoa estava. Com o robô, a volta traz um
 * código (?code=…), trocado pelo acesso no primeiro uso.
 */
export function captureGoogleReturn(): void {
  try {
    const back = new URLSearchParams(location.search);
    const pending = readJson<Pending>(localStorage, PENDING);
    if (pending?.verifier && back.get('state') === pending.state) {
      const code = back.get('code');
      history.replaceState(null, '', `${location.pathname}${pending.back}`);
      localStorage.removeItem(PENDING);
      if (code) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.setItem(CODE_KEY, JSON.stringify({ code, verifier: pending.verifier, clientId: pending.clientId } satisfies LoginCode));
      }
      if (pending.connect || !code) sessionStorage.setItem(RETURNED, JSON.stringify({ error: code ? '' : 'google-denied' }));
      return;
    }
    const q = new URLSearchParams(location.hash.replace(/^#/, ''));
    const access = q.get('access_token');
    const error = q.get('error');
    if (!access && !error) return;
    const p = readJson<Pending>(localStorage, PENDING);
    const mine = !!p && q.get('state') === p.state;
    // O acesso nunca fica no endereço, nem quando a volta não é deste app.
    history.replaceState(null, '', `${location.pathname}${location.search}${mine ? p.back : '#/'}`);
    if (!mine) return;
    localStorage.removeItem(PENDING);
    const scoped = (q.get('scope') ?? '').includes('drive.appdata');
    if (access && scoped) saveToken({ value: access, until: Date.now() + Number(q.get('expires_in') ?? 3600) * 1000, clientId: p.clientId });
    const problem = access ? (scoped ? '' : 'google-scope') : 'google-denied';
    if (p.connect || problem) sessionStorage.setItem(RETURNED, JSON.stringify({ error: problem }));
  } catch {
    /* sem armazenamento: o login só não termina sozinho */
  }
}

/** Resultado da volta do login (lido uma vez). `error` vazio = deu certo. */
export function takeGoogleReturn(): { error: string } | null {
  const v = readJson<{ error: string }>(sessionStorage, RETURNED);
  if (v) sessionStorage.removeItem(RETURNED);
  return v;
}

/** 401: o acesso venceu ou foi desfeito na conta. Esquece o token e pede para reconectar. */
function check(r: Response, what: string): void {
  if (r.ok) return;
  if (r.status === 401) {
    localStorage.removeItem(TOKEN_KEY);
    throw new Error('google-expired');
  }
  throw new Error(`${what} ${r.status}`);
}

export async function whoAmI(access: string): Promise<{ email: string; name: string }> {
  const r = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${access}` } });
  check(r, 'userinfo');
  const j = (await r.json()) as { email?: string; name?: string };
  return { email: j.email ?? '', name: j.name ?? '' };
}

/* ---------- Drive: pasta oculta do app ---------- */

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
}

export async function listAppFiles(access: string): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let page = '';
  do {
    const q = new URLSearchParams({ spaces: 'appDataFolder', fields: 'nextPageToken, files(id, name, modifiedTime)', pageSize: '100' });
    if (page) q.set('pageToken', page);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files?${q}`, { headers: { Authorization: `Bearer ${access}` } });
    check(r, 'list');
    const j = (await r.json()) as { files: DriveFile[]; nextPageToken?: string };
    out.push(...j.files);
    page = j.nextPageToken ?? '';
  } while (page);
  return out;
}

export async function readAppFile(access: string, id: string): Promise<string> {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Authorization: `Bearer ${access}` } });
  check(r, 'read');
  return r.text();
}

/** Apaga um arquivo da pasta oculta do app. */
export async function deleteAppFile(access: string, id: string): Promise<void> {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${access}` } });
  if (r.status !== 404) check(r, 'delete');
}

/** Cria ou atualiza um arquivo de texto na pasta oculta do app. */
export async function writeAppFile(access: string, name: string, text: string, existingId?: string): Promise<string> {
  const meta = existingId ? {} : { name, parents: ['appDataFolder'] };
  const boundary = `routig${Math.random().toString(36).slice(2)}`;
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`;
  const url = existingId ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart` : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
  const r = await fetch(url, { method: existingId ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${access}`, 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
  check(r, 'write');
  return ((await r.json()) as { id: string }).id;
}
