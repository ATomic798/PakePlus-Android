const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));
const port = 9341;
const tmp = path.join(os.tmpdir(), 'eb_dc_' + Date.now());
const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + port,
  '--user-data-dir=' + tmp, '--window-size=430,932', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let wsUrl = null;
  for (let i = 0; i < 40 && !wsUrl; i++) {
    await sleep(400);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const pg = list.find(t => t.type === 'page');
      if (pg) wsUrl = pg.webSocketDebuggerUrl;
    } catch (e) {}
  }
  const ws = new WebSocket(wsUrl);
  let id = 0; const errs = []; const pending = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || ''));
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  await new Promise(r => ws.onopen = r);
  const send = (method, params) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const evaluate = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    return r.result && r.result.result ? r.result.result.value : null;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: 'file:///C:/Users/ASUS/Desktop/decode.html' });
  await sleep(4500);

  console.log('HOME:', await evaluate(`JSON.stringify({
    homeHidden: document.getElementById('pageHome').hidden,
    setHidden: document.getElementById('pageSettings').hidden,
    setBtn: getComputedStyle(document.getElementById('btnNavSettings')).display,
    doneBtn: getComputedStyle(document.getElementById('btnNavHome')).display,
    btnText: document.getElementById('btnFetch').textContent,
    hint: document.getElementById('onlineHint').textContent,
    resultShown: getComputedStyle(document.getElementById('result')).display
  })`));
  const s1 = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 430, height: 932, scale: 2 } });
  fs.writeFileSync('C:\\Users\\ASUS\\Desktop\\_decode_home.png', Buffer.from(s1.result.data, 'base64'));

  await evaluate(`document.getElementById('btnNavSettings').click(); 1`);
  await sleep(700);
  console.log('SETTINGS:', await evaluate(`JSON.stringify({
    homeHidden: document.getElementById('pageHome').hidden,
    setHidden: document.getElementById('pageSettings').hidden,
    setBtn: getComputedStyle(document.getElementById('btnNavSettings')).display,
    doneBtn: getComputedStyle(document.getElementById('btnNavHome')).display,
    hasApi: document.getElementById('apiBase').value.length,
    hasWipe: !!document.getElementById('btnWipe'),
    hasCode: !!document.getElementById('code')
  })`));
  const s2 = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 430, height: 932, scale: 2 } });
  fs.writeFileSync('C:\\Users\\ASUS\\Desktop\\_decode_settings.png', Buffer.from(s2.result.data, 'base64'));

  await evaluate(`document.getElementById('btnNavHome').click(); 1`);
  await sleep(500);
  console.log('BACK:', await evaluate(`document.getElementById('pageHome').hidden`));
  console.log('ERRS:', errs.length ? errs.slice(0, 3).join(' // ') : 'none');

  ws.close(); child.kill(); process.exit(0);
})().catch(e => { console.error('ERR', e.message); try { child.kill(); } catch (_) {} process.exit(1); });