// Optional host-side runner. Requires a fresh disposable seed and a local Playwright install.
// Do not emit raw Playwright errors, traces, request data, cookies or credentials.
import { parseEnv } from 'node:util';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { strict as assert } from 'node:assert';
import { appOrigin, sandboxOrigin } from '../../lib/supabase/sandbox.mjs';
import { reviewLink } from '../../extension/job.mjs';
import { accounts, resumePdf } from './fixtures.mjs';

const roleOnCard = page => page.getByTestId('quest-role').innerText();
let step = 'check disposable sandbox';
async function run() {
  const env = parseEnv(readFileSync('.env.sandbox', 'utf8'));
  assert.equal(env.NEXT_PUBLIC_CAREEROS_SANDBOX, '1');
  assert.equal(env.APP_ORIGIN, appOrigin);
  assert.equal(env.NEXT_PUBLIC_SUPABASE_URL, sandboxOrigin);
  for (const label of ['1', 'GUEST', 'SIGNUP']) assert.match(env['SANDBOX_PASSWORD_' + label], /^[a-f0-9]{48}$/);
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  // Earlier evidence runs leave an untracked docs/evidence folder for review. Ignore only that; any other change fails.
  const dirty = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).split('\n')
    .filter(line => line && !line.startsWith('?? docs/evidence/'));
  assert.deepEqual(dirty, [], 'Commit or stash changes before the browser run (earlier evidence folders are ignored).');
  step = 'load Playwright and Chromium';
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    let refused = 0;
    await context.route('**/*', route => {
      if (new URL(route.request().url()).origin === appOrigin) return route.continue();
      refused++;
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const folder = 'docs/evidence/' + stamp + '-sandbox';
    mkdirSync(folder, { recursive: true });
    const findings = [];
    const AxeBuilder = process.env.CAREEROS_AXE === '1' ? (await import('@axe-core/playwright')).default : null;
    const audits = [];
    const capture = async label => {
      assert.equal(new URL(page.url()).origin, appOrigin);
      assert.equal(await page.locator('input[type=password]').evaluateAll(inputs => inputs.some(el => el.value)), false);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) findings.push(label + ' overflow');
      await page.screenshot({ path: folder + '/' + label + '.png', fullPage: true, animations: 'disabled' });
    };
    const go = async path => {
      step = 'open ' + path.split('?')[0];
      const response = await page.goto(appOrigin + path);
      assert(response?.ok());
      assert.equal(new URL(page.url()).pathname, path.split('?')[0]);
      if (path.startsWith('/workspace')) assert.match(response.headers()['cache-control'] ?? '', /no-store/);
    };
    const signOut = async () => {
      await go('/workspace');
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await page.waitForURL(appOrigin + '/login');
      await page.goto(appOrigin + '/workspace');
      await page.waitForURL(appOrigin + '/login');
    };
    const signIn = async (email = accounts[0], password = env.SANDBOX_PASSWORD_1) => {
      await go('/login');
      await page.getByText('Local sandbox · Fictional accounts only').waitFor();
      step = 'sign in to seeded account';
      const form = page.getByRole('form', { name: 'Sign in', exact: true });
      await form.locator('[name=email]').fill(email);
      await form.locator('[name=password]').fill(password);
      await form.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.waitForURL(appOrigin + '/workspace');
      if (email === accounts[0]) await page.locator('input[name=company][value="Lantern Vale Labs"]').first().waitFor();
    };
    await go('/quest');
    const display = page.getByRole('button',{name:'Professional mode'});
    const guide = page.getByRole('img',{name:/Cloud Warden/});
    await guide.waitFor();
    const roleName = await page.getByTestId('quest-role').innerText();
    await capture('00-expressive');
    await display.click();
    await guide.waitFor({state:'hidden'});
    assert.equal(await display.getAttribute('aria-pressed'),'true');
    assert.equal(await page.getByTestId('quest-role').innerText(),roleName);
    await capture('00-professional');
    await display.click();
    await guide.waitFor();
    await signIn();
    await go('/workspace/discover');
    await page.getByText('Local sandbox · Fictional listings').waitFor();
    await capture('01-before-save');
    await page.getByRole('article').filter({ hasText: 'CK-41' }).getByRole('button', { name: 'Add to Today' }).click();
    const link = page.getByRole('link', { name: 'Prepare saved job' });
    await link.waitFor();
    const application = new URL(await link.getAttribute('href'), appOrigin).searchParams.get('application');
    assert.match(application, /^[0-9a-f-]{36}$/);
    await page.waitForFunction(() => document.activeElement?.textContent === 'Prepare saved job');
    await capture('02-after-save');
    await go('/workspace/discover');
    const card = page.getByRole('article').filter({ hasText: 'CK-41' });
    const duplicate = card.getByRole('button', {name:'Add to Today'});
    await duplicate.focus();
    await page.keyboard.press('Enter');
    await card.getByRole('alert').filter({hasText:'Already saved.'}).waitFor();
    await page.waitForFunction(() => document.activeElement?.textContent === 'Add to Today');
    assert(await duplicate.evaluate(el => el === document.activeElement));
    await capture('02-duplicate-focus');
    const prepare = '/workspace/prepare?application=' + application;
    await go('/workspace/today');
    await page.getByText(/Copper Kite Observatory/).first().waitFor();
    await go('/workspace/resume-library?application=' + application);
    step = 'upload and verify private PDF';
    const bytes = resumePdf();
    await page.getByLabel('Friendly name').fill('Orbit review');
    await page.getByLabel('Version label').fill('Release 2');
    await page.locator('input[type=file]').setInputFiles({ name: 'orbit.pdf', mimeType: 'application/pdf', buffer: bytes });
    await page.getByRole('button', { name: 'Upload new version' }).click();
    const uploadedCard = page.getByRole('article').filter({ hasText: 'Orbit review' });
    await uploadedCard.waitFor();
    await page.reload();
    const filePath = await uploadedCard.getByRole('link', { name: 'Download original' }).getAttribute('href');
    assert.match(filePath, /^\/api\/resume-library\/[0-9a-f-]{36}\/file\?download=1$/);
    const file = await context.request.get(appOrigin + filePath, { maxRedirects: 0 });
    assert.equal(file.status(), 200);
    assert.match(file.headers()['cache-control'], /no-store/);
    assert(bytes.equals(await file.body()));
    await go(prepare);
    await capture('03-before-selection');
    await page.getByRole('link',{name:'Review qualification and relevance'}).click();
    await page.getByText('Posting age unknown',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Use passage 1', exact:true}).click();
    const skill = page.getByRole('group',{name:'Skills',exact:true});
    assert.equal(await skill.getByLabel('Exact job quote').inputValue(),'Required: SQL.');
    assert.equal(await skill.getByRole('checkbox').isChecked(),false);
    await page.getByRole('button',{name:'Evaluate review'}).click();
    await page.getByRole('heading',{name:'Overall: Unknown'}).waitFor();
    await page.getByText('Saved description · unverified · Passage 1',{exact:true}).waitFor();
    await capture('03-qualification-source');
    await go(prepare);
    await page.getByLabel('Preparation resume').selectOption({ label: 'Orbit review — Release 2 (PDF)' });
    await page.getByRole('button', { name: 'Save selection' }).click();
    await page.getByText(/Current preparation selection: Orbit review/).waitFor();
    await go(prepare);
    assert.equal(await page.getByRole('link', { name: 'Download selected original' }).getAttribute('href'), filePath);
    await page.getByText(/^My facts · 0$/).click();
    const facts = page.locator('details').filter({ hasText: 'New fact' });
    await facts.getByLabel(/Short name/).fill('city');
    await facts.getByLabel('Value', { exact: true }).fill('North Bay');
    await facts.getByRole('combobox',{name:'Source',exact:true}).selectOption('owner_confirmed');
    await facts.getByRole('button', { name: 'Save fact' }).click();
    await page.getByText('city · Form field · v1', { exact: true }).waitFor();
    await go(prepare);
    await page.getByText(/^My facts · 1$/).click();
    const story = [
      ['reason','Copper Kite Observatory drew me to the operations analyst role because the team investigates gaps in nightly telescope reports.'],
      ['story','When our night crew missed an alert, I helped restore the feed and wrote a short checklist for the next handoff.'],
      ['value','I’d love to help shift leads explain what changed during the night and make the next report easier to trust.'],
    ];
    for (const [key,value] of story) {
      const summary = page.locator('summary').filter({hasText:/^My facts ·/});
      if (!await summary.evaluate(el=>el.parentElement.open)) await summary.click();
      const editor = page.locator('form').filter({has:page.getByText('New fact',{exact:true})});
      await editor.getByLabel(/Short name/).fill(key);
      await editor.getByRole('combobox',{name:'Type',exact:true}).selectOption('statement');
      await editor.getByLabel('Value',{exact:true}).fill(value);
      await editor.getByRole('combobox',{name:'Source',exact:true}).selectOption('owner_confirmed');
      await editor.getByRole('button',{name:'Save fact'}).click();
      await page.getByText(key+' · Statement · v1',{exact:true}).waitFor();
    }
    await go(prepare);
    await page.getByText('Build a draft from My facts',{exact:true}).click();
    for (let i=0;i<story.length;i++) await page.locator('select[name=line'+i+']').selectOption(story[i][0]+':1');
    await page.getByRole('button',{name:'Build draft',exact:true}).click();
    await page.getByText(/Advisory writing score/).waitFor();
    const body=page.getByLabel('Cover letter draft');
    assert.equal(await body.inputValue(),['Dear Copper Kite Observatory team,',...story.map(pair=>pair[1])].join('\n\n'));
    assert(await page.getByRole('button',{name:'Build draft',exact:true}).isDisabled());
    await capture('03-owner-draft');
    await go(prepare);
    assert.equal(await body.inputValue(),'');
    await page.getByText(/^My facts · 4$/).waitFor();
    await page.getByText(/^Standing instructions · 0 active/).click();
    await page.getByRole('combobox',{name:'Rule',exact:true}).selectOption('hold');
    await page.getByLabel('Reason shown if blocked').fill('Check the fictional posting');
    await page.getByRole('button', { name:'Save instruction' }).click();
    await page.getByRole('alert').filter({hasText:'Paused by your instruction.'}).waitFor();
    assert.equal(await page.getByRole('button', { name:/Mark ready/ }).count(), 0);
    await go(prepare);
    await go('/workspace/operations');
    const held = page.getByRole('row').filter({hasText:'CK-41'});
    await held.getByRole('link',{name:'Policy hold'}).waitFor();
    assert.match(await held.innerText(),/Check the fictional posting/);
    await go('/workspace/today');
    await page.getByRole('link',{name:'Review instructions'}).waitFor();
    await page.getByText(/Check the fictional posting/).first().waitFor();
    await capture('03-instruction-hold');
    await go(prepare);
    await page.getByText(/^Standing instructions · 1 active/).click();
    await page.getByText('This job · Check the fictional posting · v1', {exact:true}).click();
    const correction = page.locator('form').filter({hasText:'New version'});
    await correction.getByRole('combobox',{name:'Rule',exact:true}).selectOption('disabled');
    await correction.getByRole('button',{name:'Save new version'}).click();
    await page.getByText(/^Standing instructions · 0 active/).waitFor();
    await go(prepare);
    const keys = page.getByLabel(/Required fact names/);
    await keys.fill('city, missing');
    await page.getByText('missing · Add or confirm this field in My facts.', { exact: true }).waitFor();
    await keys.fill('city');
    await page.getByText('city · Confirmed value available', { exact: true }).waitFor();
    const letter = page.getByLabel('Cover letter draft');
    const draft = 'Dear [team],\nI have 17 years of experience.';
    await letter.fill(draft);
    await page.getByRole('button', { name: 'Check claims' }).click();
    await page.getByText('Contains an unfilled placeholder.', { exact: true }).waitFor();
    await page.getByText('17 years is not in your known facts.', { exact: true }).waitFor();
    assert.equal(await letter.inputValue(), draft);
    await capture('03-letter-review');
    await letter.fill('');
    const ready = page.getByRole('button', { name: 'Mark ready to submit' });
    assert(await ready.isDisabled());
    await page.getByRole('combobox',{name:'Required questions',exact:true}).selectOption('reviewed');
    await page.getByRole('combobox',{name:'Legal attestations',exact:true}).selectOption('waiting');
    assert(await ready.isDisabled());
    await page.getByText(/always answered by the owner/).waitFor();
    await page.getByRole('combobox',{name:'Legal attestations',exact:true}).selectOption('none');
    assert(await ready.isEnabled());
    await ready.click();
    await page.getByText(/Marked ready (?:to submit|with this résumé)/).first().waitFor();
    await go(prepare);
    await page.getByText('Marked ready with this résumé.', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: /Mark ready/ }).count(), 0);
    await capture('04-prepared');
    await go('/workspace/simulation');
    const assisted=page.getByRole('region',{name:'Fictional application portal'});
    await assisted.getByRole('button',{name:'Preview filled form'}).click();
    assert.equal(await assisted.getByLabel('City from My facts').inputValue(),'North Bay');
    assert(await assisted.getByRole('button',{name:'Submit to fictional portal'}).isDisabled());
    assert.equal(await assisted.getByText(/Fictional receipt/).count(),0);
    await capture('04-assisted-stop');
    step = 'correct a required field and repeat the human checks';
    await go(prepare);
    await page.getByText(/^My facts · 4$/).click();
    await page.getByText('city · Form field · v1',{exact:true}).click();
    const cityEditor = page.locator('form').filter({has:page.locator('input[name="key"][value="city"]')});
    await cityEditor.getByLabel('Value',{exact:true}).fill('South Bay');
    await cityEditor.getByRole('combobox',{name:'Source',exact:true}).selectOption('owner_confirmed');
    await cityEditor.getByRole('button',{name:'Save correction'}).click();
    await page.getByText(/A required fact changed after your last review/).waitFor();
    await go('/workspace/operations');
    await held.getByRole('link',{name:'Review facts'}).waitFor();
    await go('/workspace/today');
    await page.getByRole('link',{name:'Review facts',exact:true}).click();
    assert.equal(await keys.inputValue(),'city');
    assert.equal(await page.getByRole('combobox',{name:'Required questions',exact:true}).inputValue(),'');
    assert.equal(await page.getByRole('combobox',{name:'Legal attestations',exact:true}).inputValue(),'');
    const repeat = page.getByRole('button',{name:'Mark ready with this résumé'});
    assert(await repeat.isDisabled());
    await capture('04-fact-correction');
    await page.getByRole('combobox',{name:'Required questions',exact:true}).selectOption('reviewed');
    await page.getByRole('combobox',{name:'Legal attestations',exact:true}).selectOption('none');
    await repeat.click();
    await page.getByText(/Marked ready (?:to submit|with this résumé)/).first().waitFor();
    await go(prepare);
    await page.getByLabel('Preparation resume').selectOption({ label: 'Systems support — Sandbox v1 (PDF)' });
    await page.getByRole('button', { name: 'Save selection' }).click();
    await page.getByText(/Current preparation selection: Systems support/).waitFor();
    await go('/workspace/operations');
    const changed = page.getByRole('row').filter({ hasText: 'CK-41' });
    await changed.getByRole('link', {name:'Review résumé'}).waitFor();
    await go('/workspace/today');
    assert.equal(await page.locator('a[href="' + prepare + '"]').filter({hasText:'Review preparation'}).count(), 0);
    await go(prepare);
    await page.getByLabel('Preparation resume').selectOption({ label: 'Orbit review — Release 2 (PDF)' });
    await page.getByRole('button', { name: 'Save selection' }).click();
    await page.getByText('Marked ready with this résumé.', { exact:true }).waitFor();
    await go('/workspace/today');
    await page.locator('a[href="' + prepare + '"]').filter({hasText:'Review preparation'}).waitFor();
    await go(prepare);
    await page.locator('input[name=appliedDate]').fill('2025-01-02');
    await page.locator('input[name=confirmed]').check();
    await page.getByRole('button', { name: /Confirm submission/ }).click();
    await page.getByText(/Submission recorded from your confirmation|already at “applied”/).waitFor();
    await go('/workspace/operations');
    const row = page.getByRole('row').filter({ hasText: 'CK-41' });
    await row.getByText('Pending confirmation', { exact: true }).waitFor();
    const progress = page.getByRole('region',{name:'Career progress'});
    await progress.getByText('Level 1 · 20 XP',{exact:true}).waitFor();
    await capture('05-pending');
    await page.locator('select[name=applicationId]').selectOption(application);
    await page.locator('select[name=kind]').selectOption('employer_receipt');
    await page.locator('input[name=dedupeKey]').fill('fictional-ck-41');
    await page.getByRole('button', { name: 'Record event' }).click();
    await page.getByText(/Event recorded\./).waitFor();
    await go('/workspace/operations');
    await row.getByText('Confirmed', { exact: true }).waitFor();
    await progress.getByText('Level 1 · 20 XP',{exact:true}).waitFor();
    await capture('06-confirmed');
    const backup = await context.request.get(appOrigin + '/api/export/applications', { maxRedirects: 0 });
    assert.equal(backup.status(), 200);
    assert.match(backup.headers()['cache-control'], /no-store/);
    const csv = await backup.text();
    assert(csv.includes('fictional-ck-41'));
    await go('/workspace/import');
    await page.locator('#import-text').fill(csv);
    await page.getByRole('button', { name: 'Preview import' }).click();
    await page.getByRole('button', { name: 'Save to my account' }).click();
    await page.getByText(/Everything in this list is already saved/).waitFor();
    await signOut();
    assert.equal((await context.request.get(appOrigin + filePath, { maxRedirects: 0 })).status(), 401);
    await signIn();
    await go('/workspace/operations');
    await row.getByText('Confirmed', { exact: true }).waitFor();

    await progress.getByText('Level 1 · 20 XP',{exact:true}).waitFor();
    await page.getByText('Compare fictional inbox and calendar',{exact:true}).click();
    const comparison=page.getByRole('listitem').filter({hasText:'Inbox and calendar · test-102'});
    assert.equal(await comparison.count(),1);
    await comparison.getByText('Review evidence',{exact:true}).waitFor();
    assert.equal(await comparison.getByRole('link',{name:'Check CK-41 timeline'}).getAttribute('href'),'/workspace/operations/'+application);
    await capture('07-read-only-comparison');
    await go('/workspace/contacts?application='+application);
    const directory=page.getByRole('complementary',{name:'Fictional directory'});
    await directory.getByRole('button',{name:'Find contacts at Copper Kite Observatory'}).click();
    await directory.getByRole('button',{name:'Review Kit Alder'}).click();
    const createForm=page.locator('form').filter({has:page.getByRole('heading',{name:'Add contact',exact:true})});
    assert.equal(await createForm.getByRole('textbox',{name:'Email',exact:true}).inputValue(),'');
    assert.equal(await page.getByRole('article').filter({hasText:'Kit Alder'}).count(),0);
    await capture('07-directory-draft');
    await createForm.getByRole('button',{name:'Create contact'}).click();
    await page.getByText('Contact created.',{exact:true}).waitFor();
    await go('/workspace/contacts');
    const savedContact=page.getByRole('article').filter({has:page.getByRole('heading',{name:'Kit Alder',exact:true})});
    await savedContact.getByText('Linked application: Copper Kite Observatory — Operations analyst',{exact:true}).waitFor();
    assert.equal(await savedContact.count(),1);

    step = 'review a fictional capture without writing until Save';
    const captureUrl = reviewLink({company:'Silver Orchard',role:'Transit analyst',url:'https://jobs.example.test/open/19'});
    assert.equal(new URL(captureUrl).origin,appOrigin);
    await page.goto(captureUrl);
    await page.waitForURL(appOrigin+'/workspace/capture');
    assert.equal(await page.getByLabel('Company',{exact:true}).inputValue(),'Silver Orchard');
    const capturedInExport = async () => {
      const result = await context.request.get(appOrigin+'/api/export/applications',{maxRedirects:0});
      assert.equal(result.status(),200);
      return (await result.text()).split('\n').filter(line=>line.includes('Silver Orchard'));
    };
    assert.deepEqual(await capturedInExport(),[]);
    await page.getByLabel('Job title',{exact:true}).fill('Transit analyst II');
    await capture('07-capture-review');
    await page.getByRole('button',{name:'Save job',exact:true}).click();
    await page.getByText('Saved to this account. Nothing was submitted.',{exact:true}).waitFor();
    const capturedRows=await capturedInExport();
    assert.equal(capturedRows.length,1);
    assert.match(capturedRows[0],/Transit analyst II/);
    await page.getByRole('link',{name:'Review in Prepare'}).click();
    await page.getByRole('heading',{name:'Silver Orchard',exact:true}).waitFor();
    const routes = ['/', '/quest', '/tracker', '/prepare', '/login', '/workspace', '/workspace/discover',
      '/workspace/today', prepare, '/workspace/prepare/tutorial', '/workspace/qualification?application=' + application,
      '/workspace/operations', '/workspace/operations/' + application, '/workspace/import', '/workspace/resume-library',
      '/workspace/resumes', '/workspace/capture', '/workspace/contacts', '/workspace/simulation', '/workspace/help'];
    for (const [width, height] of [[1440,900], [768,1024], [390,844], [320,568]]) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const path of routes) {
        await go(path);
        if (path === '/workspace/simulation') {
          await page.getByRole('heading',{ name:'Simulation permissions', level:1 }).waitFor();
          await page.getByText('No permissions recorded.', {exact:true}).waitFor();
          assert.equal(await page.getByRole('checkbox', {name:/I allow only/}).isChecked(),false);
        }
        const label = width + '-' + (path.split('?')[0].slice(1).replace(application, 'history').replaceAll('/', '-') || 'home');
        await page.keyboard.press('Tab');
        if (!await page.evaluate(() => document.activeElement?.matches(':focus-visible'))) findings.push(label + ' focus');
        await capture(label);
        if (AxeBuilder) {
          step = 'accessibility on ' + label;
          const scan = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
          // Only rule identifiers and counts, never page HTML or account fields.
          const issues = scan.violations.map(v => ({ rule:v.id, impact:v.impact, count:v.nodes.length }));
          audits.push({label, issues, incomplete:scan.incomplete.map(v=>v.id)});
          if (issues.length) findings.push(label + ' accessibility ' + issues.map(v=>v.rule).join(', '));
          writeFileSync(folder + '/axe.json', JSON.stringify({head, audits}, null, 2));
        }
        if (path === '/quest') {
          step = 'keyboard and reduced motion ' + label;
          assert(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
          const skip = page.getByRole('link',{name:'Skip to content'});
          assert(await skip.evaluate(el => el === document.activeElement));
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(() => document.activeElement?.id), 'careeros-content');
          if (width < 1280) {
            const menu = page.getByRole('button',{name:'Menu', exact:true});
            await menu.focus();
            await page.keyboard.press('Enter');
            await page.keyboard.press('Tab');
            assert(await page.evaluate(() => !!document.activeElement?.closest('#careeros-navigation')));
            await page.keyboard.press('Escape');
            assert.equal(await menu.getAttribute('aria-expanded'), 'false');
            assert(await menu.evaluate(el => el === document.activeElement));
          }
          const encounter = page.getByTestId('quest-card');
          const before = await roleOnCard(page);
          await encounter.focus();
          await page.keyboard.press('ArrowRight');
          assert.notEqual(await roleOnCard(page), before);
          await page.keyboard.press('ArrowLeft');
          assert.equal(await roleOnCard(page), before);
        }
      }
    }
    await signOut();
    step = 'create isolated account';
    await page.getByText('Local sandbox · Fictional accounts only').waitFor();
    const signup = page.getByRole('form', { name: 'Create account' });
    await signup.locator('[name=email]').fill('signup@example.test');
    await signup.locator('[name=password]').fill(env.SANDBOX_PASSWORD_SIGNUP);
    await signup.locator('[name=confirmPassword]').fill(env.SANDBOX_PASSWORD_SIGNUP);
    await signup.getByRole('button', { name: 'Sign up' }).click();
    await page.waitForURL(appOrigin + '/workspace');
    await page.getByRole('button', { name: 'Sign out', exact: true }).waitFor();
    assert.equal(await page.locator('input[name=company][value="Copper Kite Observatory"]').count(), 0);
    assert.equal((await context.request.get(appOrigin + filePath, { maxRedirects: 0 })).status(), 404);
    step = 'quick start for a new fictional account';
    await go('/workspace/today');
    await page.getByRole('link',{name:'Start with one job'}).click();
    await page.getByRole('radio',{name:'Infrastructure', exact:true}).check();
    await page.getByRole('radio',{name:/Infrastructure associate/}).check();
    await capture('05-onboarding-before');
    await page.getByRole('button',{name:'Add to Today'}).click();
    await page.getByText(/Paper Comet Transit is on your list/).waitFor();
    await page.getByRole('link',{name:'Open my plan'}).click();
    await page.getByRole('region',{name:'Next action'}).getByText(/Paper Comet Transit/).waitFor();
    await page.getByRole('region',{name:'Today',exact:true}).getByText('Paper Comet Transit',{exact:true}).waitFor();
    await capture('06-onboarding-after');
    await signOut();
    step = 'guest creation';
    await page.getByRole('button', { name: 'Start as guest' }).click();
    await page.waitForURL(appOrigin + '/workspace');
    await page.getByLabel('Fictional email').waitFor();
    await go('/workspace/discover');
    await page.getByRole('article').filter({ hasText: 'PC-27' }).getByRole('button', { name: 'Add to Today' }).click();
    await link.waitFor();
    const guestRole = await link.getAttribute('href');
    assert.match(guestRole, /^\/workspace\/prepare\?application=[0-9a-f-]{36}$/);
    await go('/workspace');
    step = 'attach guest email and save password';
    await capture('07-guest');
    await page.getByLabel('Fictional email').fill('guest@example.test');
    await page.getByRole('button', { name: 'Attach email' }).click();
    await page.getByLabel('New sandbox password', { exact: true }).fill(env.SANDBOX_PASSWORD_GUEST);
    await page.getByLabel('Confirm sandbox password', { exact: true }).fill(env.SANDBOX_PASSWORD_GUEST);
    await page.getByRole('button', { name: 'Save sign-in' }).click();
    await page.getByRole('status').filter({hasText:'Sign-in saved for this local account.'}).waitFor();
    await page.getByText('Keep your guest workspace').waitFor({ state: 'detached' });
    await capture('07-guest-confirmed');
    await signOut();
    await signIn('guest@example.test', env.SANDBOX_PASSWORD_GUEST);
    await go(guestRole);
    await page.getByRole('heading', { name: 'Paper Comet Transit', exact: true }).waitFor();
    await capture('08-guest-restored');
    await signOut();
    if (refused) findings.push('Non-local browser requests blocked: ' + refused);
    writeFileSync(folder + '/README.md', [
      '# Local sandbox browser evidence', '', 'Commit ' + head, 'Chromium ' + browser.version(),
      'Seeded sign-in, saved listing, selection, pending report, receipt, sign-out persistence, new signup and guest conversion checked.',
      'Route captures use reduced motion and keyboard focus. Review visuals, contrast, zoom, targets and assistive technology separately.',
      AxeBuilder ? 'Automated axe scans recorded in axe.json. Review incomplete checks manually.' : 'No axe scan requested.',
      '', ...findings,
    ].join('\n') + '\n');
    step = 'review layout, focus and network findings';
    assert.equal(findings.length, 0);
    console.log('Local browser assertions passed. Review screenshots in ' + folder);
  } finally { await browser.close(); }
}

run().catch(() => {
  console.error('Browser acceptance incomplete at step: ' + step);
  process.exitCode = 1;
});
