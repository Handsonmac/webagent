// Isolated E2E: Ryan config (defaultRealBrowser=true, DeepSeek slot) ->
// manual real-Chrome -> webagent click must auto-return to built-in ->
// existing nexus block executes (auto) + manual confirm card + backfill.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.env.NEXBR_ROOT || process.cwd();
const TMP = path.join(ROOT, '.e2e-0312');
const CDP = 19312;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log('[e2e]', ...a);
let failures = 0;
const check = (name, ok, extra='') => { log(ok ? 'PASS' : 'FAIL', name, extra); if (!ok) failures++; };

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(path.join(TMP, 'userData'), { recursive: true });
const state = {
  activeProviderId: 'deepseek', activeAccountId: 'deepseek:1',
  accounts: [
    { id:'deepseek:1', providerId:'deepseek', slotIndex:1, label:'main', partition:'persist:nexlite-deepseek-slot-1', createdAt:Date.now() },
    { id:'gpt:1', providerId:'gpt', slotIndex:1, label:'main', partition:'persist:nexlite-gpt-slot-1', createdAt:Date.now() },
  ],
  settings: { defaultRealBrowser:true, autoExecute:true, webagentEnabled:true, promptInjectEnabled:true, promptInjectConfigured:true, confirmDangerous:false, sendDelay:0.5, maxSteps:20, language:'zh-CN' },
};
fs.writeFileSync(path.join(TMP,'state.json'), JSON.stringify(state));

const env = { ...process.env,
  NEXLITE_USER_DATA: path.join(TMP,'userData'),
  NEXLITE_STATE_PATH: path.join(TMP,'state.json'),
  NEXLITE_BRIDGE_PORT: '47995',
  NEXLITE_HIDDEN: '1',
  NEXBR_BROWSER_EXE: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
};
const child = spawn(path.join(ROOT,'release','win-unpacked','Nexbr.exe'),
  [`--remote-debugging-port=${CDP}`], { cwd: ROOT, env, shell: false, detached: false });
let childLog = '';
child.stdout.on('data', d => { childLog += d; });
child.stderr.on('data', d => { childLog += d; });

async function targets() {
  const r = await fetch(`http://127.0.0.1:${CDP}/json/list`);
  return r.json();
}
function cdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let id = 0; const pending = new Map();
    ws.onmessage = (m) => { const j = JSON.parse(m.data); if (j.id && pending.has(j.id)) { pending.get(j.id)(j); pending.delete(j.id); } };
    ws.onerror = reject;
    ws.onopen = () => resolve({
      eval: (expr) => new Promise((res) => {
        const i = ++id; pending.set(i, res);
        ws.send(JSON.stringify({ id:i, method:'Runtime.evaluate', params:{ expression: expr, awaitPromise:true, returnByValue:true } }));
      }).then(j => {
        const r = j.result?.result;
        if (j.result?.exceptionDetails) return { __error: JSON.stringify(j.result.exceptionDetails).slice(0,500) };
        return r?.value;
      }),
      close: () => ws.close(),
    });
  });
}
async function waitFor(name, fn, timeout=45000) {
  const t0 = Date.now();
  while (Date.now()-t0 < timeout) { try { const v = await fn(); if (v) return v; } catch {} await sleep(1000); }
  throw new Error('timeout: '+name);
}

try {
  const mainT = await waitFor('main target', async () => (await targets()).find(t => t.type==='page' && !/deepseek|chatgpt/.test(t.url)));
  const main = await cdp(mainT.webSocketDebuggerUrl);
  const snap = () => main.eval(`window.nexLite.getState()`);
  await waitFor('nexLite api', async () => await main.eval(`!!window.nexLite`));
  let s = await snap();
  log('initial chromeEmbedded=', s.chromeEmbedded, 'active=', s.activeAccountId);
  check('startup DeepSeek built-in despite defaultRealBrowser', s.chromeEmbedded === false);

  const dsT = await waitFor('deepseek target', async () => (await targets()).find(t => /chat\.deepseek\.com/.test(t.url)));
  const ds = await cdp(dsT.webSocketDebuggerUrl);
  await waitFor('shim injected', async () => await ds.eval(`!!window.__NEXUS_WORKBENCH_SHIM__`), 60000);
  check('content shim injected in built-in DeepSeek', true);
  check('resetScan exposed', await ds.eval(`typeof window.__nexbrResetScan`) === 'function');

  // Manual globe -> real Chrome (Ryan screenshot 1 state)
  s = await main.eval(`window.nexLite.toggleChrome()`);
  log('after manual toggle chromeEmbedded=', s.chromeEmbedded);
  check('manual toggle embeds real Chrome', s.chromeEmbedded === true);
  // Re-selecting same slot must not clear manual choice
  s = await main.eval(`window.nexLite.selectAccount('deepseek:1')`);
  await sleep(1500); s = await snap();
  check('manual real-Chrome sticks after re-select', s.chromeEmbedded === true);
  // Globe again -> back to built-in + reinject/rescan
  s = await main.eval(`window.nexLite.toggleChrome()`);
  check('globe toggles back to built-in', s.chromeEmbedded === false);
  // Globe once more -> real again (manual both ways)
  s = await main.eval(`window.nexLite.toggleChrome()`);
  check('globe toggles to real again', s.chromeEmbedded === true);

  // Click webagent: must auto-return to built-in, not error real-Chrome
  const inj = await main.eval(`window.nexLite.injectWebAgentPrompt()`);
  log('inject result', JSON.stringify(inj));
  s = await snap();
  check('webagent click auto-returns to built-in', s.chromeEmbedded === false);
  check('no real-Chrome inject error', !/真 ?Chrome|real Chrome/i.test(inj?.error || ''));

  // Existing code block (as in Ryan screenshot 2) + fake composer for backfill
  await ds.eval(`(() => {
    document.querySelectorAll('.e2e-block').forEach(e=>e.remove());
    const wrap=document.createElement('div'); wrap.className='ds-message e2e-block';
    wrap.innerHTML='<div class="ds-markdown"><p>run it</p><pre><code class="language-nexus">{\\n"tool": "command_run",\\n"command": "git --version"\\n}</code></pre></div>';
    document.body.appendChild(wrap);
    if(!document.querySelector('#chat-input')){const ta=document.createElement('textarea');ta.id='chat-input';ta.dataset.e2e='1';ta.placeholder='给 DeepSeek 发送消息';document.body.appendChild(ta);}
    return true; })()`);
  // Trigger rescan path used after cut-back / settings toggle
  await main.eval(`window.nexLite.updateSettings({ autoExecute: true })`);
  const done1 = await waitFor('auto exec card done', async () => {
    const st = await snap();
    return (st.execCards||[]).find(c => c.tool==='command_run' && c.state==='done');
  }, 60000).catch(e => null);
  check('existing block auto-executes', !!done1, done1 ? JSON.stringify(done1).slice(0,300) : 'no done card');
  check('result contains git version', /git version/i.test(done1?.resultSummary || ''));
  await sleep(8000);
  const composerVal = await ds.eval(`Array.from(document.querySelectorAll('textarea')).map(t=>t.id+'|'+(t.placeholder||'')+'|'+t.value).join(' ;; ')`);
  log('composer backfill:', String(composerVal).slice(0,200));
  check('backfill into composer', /git version/i.test(String(composerVal)));

  // Manual mode: confirm card must appear (auto-expand state via card presence)
  await main.eval(`window.nexLite.updateSettings({ autoExecute: false })`);
  await ds.eval(`(() => {
    const wrap=document.createElement('div'); wrap.className='ds-message e2e-block2';
    wrap.innerHTML='<div class="ds-markdown"><p>again please now</p><pre><code class="language-nexus">{\\n"tool": "command_run",\\n"command": "git --version"\\n}</code></pre></div>';
    document.body.appendChild(wrap); return true; })()`);
  await main.eval(`window.nexLite.updateSettings({ autoExecute: false })`);
  const confirm = await waitFor('confirm card', async () => {
    const st = await snap();
    return (st.execCards||[]).find(c => c.tool==='command_run' && c.state==='confirm');
  }, 60000).catch(e => null);
  check('manual mode confirm card appears', !!confirm, confirm ? confirm.id : 'none');
  if (confirm) {
    await main.eval(`window.nexLite.respondExecConfirm(${JSON.stringify(confirm.id)}, true)`);
    const done2 = await waitFor('manual exec done', async () => {
      const st = await snap();
      return (st.execCards||[]).find(c => c.id===confirm.id && c.state==='done');
    }, 60000).catch(e => null);
    check('manual confirm executes', !!done2 && /git version/i.test(done2.resultSummary||''));
  }
  main.close(); ds.close();
} catch (e) {
  check('e2e completed without exception', false, String(e && e.message || e));
} finally {
  try { const {execSync}=await import('node:child_process'); execSync(`taskkill /PID ${child.pid} /T /F`,{stdio:'ignore'}); } catch {}
  await sleep(1500);
  log('child log tail:', childLog.slice(-1500).replace(/\r/g,''));
  log(failures ? `E2E FAILURES=${failures}` : 'E2E ALL PASS');
  process.exit(failures ? 1 : 0);
}
