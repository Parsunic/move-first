import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { book, seed } from './helpers';

const APP = 'http://localhost:4174', ID = '00000000-0000-0000-0000-00000000000a';
interface Row { id: string; data: { line: string }; saved_at: string }
/** Stands in for the account server: one user, the code 123456, and rows that survive between devices. */
async function server(ctx: BrowserContext, rows: Row[], up = { on: true }) {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const jwt = ['{"alg":"HS256"}', JSON.stringify({ sub: ID, exp: 4102444800, aud: 'authenticated' }), 'x'].map((x) => Buffer.from(x).toString('base64url')).join('.');
  const user = { id: ID, email: 'me@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
  await ctx.route('https://accounts.test/**', async (r) => {
    const q = r.request(), u = new URL(q.url());
    if (!up.on) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (u.pathname.endsWith('/otp')) return r.fulfill({ headers, json: {} });
    if (u.pathname.endsWith('/verify')) return q.postDataJSON().token === '123456' ? r.fulfill({ headers, json: { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user } }) : r.fulfill({ status: 403, headers, json: { msg: 'Token has expired or is invalid' } });
    if (u.pathname.endsWith('/logout')) return r.fulfill({ status: 204, headers });
    if (u.pathname.endsWith('/attempts') && q.method() === 'GET') { expect(q.headers().authorization).toBe(`Bearer ${jwt}`); const o = Number(u.searchParams.get('offset') ?? 0); return r.fulfill({ headers, json: rows.slice(o, o + 500) }); }
    if (u.pathname.endsWith('/attempts')) { for (const x of q.postDataJSON()) if (!rows.some((y) => y.id === x.id)) rows.push({ ...x, saved_at: new Date().toISOString() }); return r.fulfill({ status: 201, headers }); }
    return r.fulfill({ status: 404, headers });
  });
}
const settings = async (page: Page) => { await page.goto(APP + '/#/settings'); await page.getByRole('heading', { name: 'Account' }).waitFor(); };
const signIn = async (page: Page) => {
  await settings(page); await page.getByLabel('Email').fill('me@example.com'); await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('Code from the email').fill('000000'); await page.getByRole('button', { name: 'Sign in' }).click(); await expect(page.getByRole('alert')).toContainText('didn’t work');
  await page.getByLabel('Code from the email').fill('123456'); await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Your progress is saved to your account.')).toBeVisible();
};

test.use({ baseURL: APP });
test('progress moves between two devices, in both directions, and nothing is sent before signing in', async ({ browser }) => {
  test.slow();
  const rows: Row[] = [], a = await browser.newContext({ baseURL: APP }), b = await browser.newContext({ baseURL: APP }), up = { on: true };
  await server(a, rows); await server(b, rows, up);
  const one = await a.newPage(), two = await b.newPage(), [l1, l2] = book.lines;
  await seed(one, [l1]); await seed(two, [l2]); expect(rows).toHaveLength(0);
  await signIn(one); const first = rows.length; expect(first).toBeGreaterThan(0);
  await signIn(two); expect(new Set(rows.map((r) => r.data.line))).toEqual(new Set([l1.id, l2.id]));
  expect(JSON.stringify(rows)).not.toContain(ID); // the owner is never sent, the server fills it in
  await two.goto(APP + '/#/progress'); const learned = await two.locator('.stat span').first().innerText();
  await one.reload(); await one.locator('.page').first().waitFor(); await one.goto(APP + '/#/progress');
  await expect(one.locator('.stat span').first()).toHaveText(learned);
  // Reading everything again adds nothing twice.
  const count = () => two.evaluate(() => new Promise<number>((ok) => { const r = indexedDB.open('move-first'); r.onsuccess = () => { const c = r.result.transaction('attempts').objectStore('attempts').count(); c.onsuccess = () => { r.result.close(); ok(c.result); }; }; }));
  const n = await count(), sent = rows.length; expect(n).toBe(sent); await two.reload(); await settings(two); await expect(two.getByText('Your progress is saved to your account.')).toBeVisible(); expect(await count()).toBe(n); expect(rows).toHaveLength(sent);
  // Without a connection it says so, and keeps everything.
  up.on = false; await two.reload(); await settings(two); await expect(two.getByText('Can’t reach your account')).toBeVisible({ timeout: 20_000 }); expect(await count()).toBe(n);
  up.on = true; await two.getByRole('button', { name: 'Sign out' }).click(); await expect(two.getByLabel('Email')).toBeVisible(); expect(await count()).toBe(n);
  await a.close(); await b.close();
});
test('without the settings there is no account section', async ({ page }) => { await page.goto('http://localhost:4173/#/settings'); await page.getByText('Vibration').waitFor(); await expect(page.getByRole('heading', { name: 'Account' })).toHaveCount(0); });
