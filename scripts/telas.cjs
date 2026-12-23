/* Abre o app já construído no tamanho de celular, adiciona uma tarefa pelo "+" e passa por todos os módulos.
   Precisa de `npx vite build` antes e do Playwright da máquina. Fotos: `npm run telas -- pasta`. */
const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');

const URL = 'http://localhost:4180/ROUTIG/';
const PAGES = ['', 'calendar', 'journal', 'modules', 'academy', 'languages', 'tasks', 'projects', 'music', 'sports', 'focus', 'habits', 'goals', 'finance', 'notes', 'library', 'insights', 'my-park', 'inbox', 'profile', 'settings'];
const out = process.argv[2];

(async () => {
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4180', '--strictPort'], { stdio: 'ignore' });
  const bad = [];
  let where = 'abertura';
  let browser;
  try {
    for (let i = 0; i < 50 && !(await fetch(URL).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 200));
    browser = await chromium.launch();
    const page = await browser.newPage({ ...devices['iPhone 13'], locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block' });
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => bad.push(`${where}: ${e.message}`));
    await page.goto(URL);
    await page.getByRole('button', { name: 'Pular' }).click();
    where = 'adicionar pelo "+"';
    await page.getByRole('button', { name: 'Adicionar', exact: true }).last().click();
    await page.getByRole('dialog').getByRole('textbox').first().fill('comprar pão hoje');
    await page.getByRole('dialog').getByRole('button', { name: 'Colocar na rota' }).click();
    await page.waitForTimeout(800);
    await page.evaluate(() => (location.hash = '#/tasks'));
    await page.getByText('Comprar pão').first().waitFor();
    if (out) mkdirSync(out, { recursive: true });
    for (const p of PAGES) {
      where = `/${p}`;
      await page.evaluate((x) => (location.hash = `#/${x}`), p);
      await page.waitForTimeout(700);
      const r = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1, text: document.querySelector('main')?.innerText.trim().length ?? 0 }));
      if (r.wide) bad.push(`${where}: passa da largura da tela`);
      if (r.text < 10) bad.push(`${where}: tela vazia`);
      if (out) await page.screenshot({ path: `${out}/${p || 'hoje'}.png` });
    }
  } catch (e) {
    bad.push(`${where}: ${String(e.message ?? e).split('\n')[0]}`);
  } finally {
    await browser?.close();
    server.kill();
  }
  console.log(bad.length ? `FALHOU\n${bad.join('\n')}` : `Tudo certo: "+" e ${PAGES.length} telas`);
  process.exit(bad.length ? 1 : 0);
})();
