import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '@/config';
import { captureGoogleReturn, forgetGoogleToken, getToken, googleNeedsLogin, startGoogleLogin, takeGoogleReturn } from '@/services/google';
import { disconnect, listDevices, loadSyncState } from '@/data/syncRepo';

// O login direto, sem o robô. O caminho com o robô está em robot.test.ts.
CONFIG.robotUrl = '';
CONFIG.googleClientId = '';

const ID = 'x.apps.googleusercontent.com';
const SCOPE = encodeURIComponent('https://www.googleapis.com/auth/drive.appdata openid');

/** Começa o login e devolve o "state" que o Google mandaria de volta. */
function begin(email = ''): URLSearchParams {
  let url = '';
  startGoogleLogin(ID, email, (u) => (url = u));
  return new URL(url).searchParams;
}
const back = (hash: string) => {
  history.replaceState(null, '', `/#${hash}`);
  captureGoogleReturn();
};

describe('Google: login saindo do app e voltando', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    history.replaceState(null, '', '/');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    history.replaceState(null, '', '/');
  });

  it('primeiro login: guarda o acesso, limpa o endereço e abre Conta e sincronização', async () => {
    const q = begin();
    expect(q.get('response_type')).toBe('token');
    expect(q.get('scope')).toContain('drive.appdata');
    back(`access_token=TOK&expires_in=3599&scope=${SCOPE}&state=${q.get('state')}`);
    expect(location.hash).toBe('#/settings/account');
    expect(takeGoogleReturn()).toEqual({ error: '' });
    expect(takeGoogleReturn()).toBeNull();
    expect(await getToken(ID, false)).toBe('TOK');
  });

  it('reconectar volta para a mesma tela e já sugere a conta', () => {
    history.replaceState(null, '', '/#/tasks');
    const q = begin('a@b.c');
    expect(q.get('login_hint')).toBe('a@b.c');
    back(`access_token=TOK&expires_in=3599&scope=${SCOPE}&state=${q.get('state')}`);
    expect(location.hash).toBe('#/tasks');
    expect(takeGoogleReturn()).toBeNull();
    expect(googleNeedsLogin(ID)).toBe(false);
  });

  it('volta com outro "state": não usa o acesso e o tira do endereço', () => {
    begin();
    back(`access_token=TOK&expires_in=3599&scope=${SCOPE}&state=outro`);
    expect(location.href).not.toContain('TOK');
    expect(googleNeedsLogin(ID)).toBe(true);
  });

  it('acesso negado ou sem a pasta do app vira um erro claro', () => {
    back(`error=access_denied&state=${begin().get('state')}`);
    expect(takeGoogleReturn()).toEqual({ error: 'google-denied' });
    back(`access_token=TOK&expires_in=3599&scope=openid&state=${begin().get('state')}`);
    expect(takeGoogleReturn()).toEqual({ error: 'google-scope' });
    expect(googleNeedsLogin(ID)).toBe(true);
  });

  it('endereço normal do app não é tocado', () => {
    back('/tasks');
    expect(location.hash).toBe('#/tasks');
  });
});

describe('Google: acesso vencido e conta trocada', () => {
  const token = (until: number) => localStorage.setItem('routig.google.token', JSON.stringify({ value: 'TOK', until, clientId: ID }));
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('vencido: não abre janela sozinho, pede para reconectar', async () => {
    token(Date.now() - 1000);
    await expect(getToken(ID, false)).rejects.toThrow('google-expired');
    expect(document.querySelector('script[src*="accounts.google.com"]')).toBeNull();
  });

  it('acesso recusado pelo Google (401) esquece o token', async () => {
    token(Date.now() + 3_600_000);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));
    await expect(listDevices({ ...loadSyncState(), provider: 'google', clientId: ID, email: 'a@b.c', key: 'k' })).rejects.toThrow('google-expired');
    expect(googleNeedsLogin(ID)).toBe(true);
  });

  it('entrar com outra conta não sincroniza com ela', async () => {
    token(Date.now() + 3_600_000);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ email: 'outra@b.c' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(listDevices({ ...loadSyncState(), provider: 'google', clientId: ID, email: 'a@b.c', key: 'k' })).rejects.toThrow('google-other');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(googleNeedsLogin(ID)).toBe(true);
  });

  it('desligar esquece só neste aparelho, sem revogar a conta (os outros continuam)', async () => {
    token(Date.now() + 3_600_000);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const s = await disconnect({ ...loadSyncState(), provider: 'google', clientId: ID, email: 'a@b.c', key: 'k' });
    expect(s.key).toBe('');
    expect(googleNeedsLogin(ID)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    forgetGoogleToken();
  });
});
