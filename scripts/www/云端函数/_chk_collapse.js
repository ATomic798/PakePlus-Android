const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));
const port = 9347;
const tmp = path.join(os.tmpdir(), 'eb_cl_' + Date.now());
const child = spawn(EDGE, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + port,
  '--user-data-dir=' + tmp, '--window-size=430,932', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let wsUrl = null;
  for (let i = 0; i < 40 && !wsUrl; i++) {
    await sleep(400);
    try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const pg = l.find(t => t.type === 'page'); if (pg) wsUrl = pg.webSocketDebuggerUrl; } catch (e) {}
  }
  const ws = new WebSocket(wsUrl);
  let id = 0; const errs = []; const pending = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.text); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise(r => ws.onopen = r);
  const send = (m, p) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
  const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : null; };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: 'file:///C:/Users/ASUS/Desktop/Emotion%20Box/index.html' });
  await sleep(9000);
  await ev(`upPackSnapshot().then(b=>{ localStorage.setItem("__tmp_blob", b); return b.length; })`);
  await send('Page.navigate', { url: 'file:///C:/Users/ASUS/Desktop/decode.html' });
  await sleep(2500);
  await ev(`(()=>{const b=localStorage.getItem("__tmp_blob")||""; document.getElementById("code").value=b; document.getElementById("btnDecrypt").click(); return b.length;})()`);
  await sleep(2500);
  console.log('OPEN-STATE', await ev(`JSON.stringify(['secSess','secMenus','secAch','secDecide'].map(i=>{const d=document.getElementById(i);return i+':'+(d.open?'open':'closed')+':'+d.querySelector('.acc-body').offsetHeight;}))`));
  await ev(`document.querySelector('#secAch>summary').click(); document.querySelector('#secDecide>summary').click(); 1`);
  await sleep(500);
  console.log('AFTER-CLICK', await ev(`JSON.stringify(['secMenus','secAch','secDecide'].map(i=>{const d=document.getElementById(i);const b=d.querySelector('.acc-body');return i+':'+(d.open?'open':'closed')+':h'+b.offsetHeight;}))`));
  await ev(`document.getElementById('secAch').scrollIntoView({block:'center'}); 1`);
  await sleep(400);
  { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync('C:\\Users\\ASUS\\Desktop\\_decode_collapsed.png', Buffer.from(s.result.data, 'base64')); }
  await ev(`document.querySelector('#secAch>summary').click(); 1`);
  await sleep(400);
  console.log('REOPEN', await ev(`document.getElementById('secAch').open`));
  console.log('ERRS:', errs.length ? errs.slice(0,2).join(' // ') : 'none');
  ws.close(); child.kill(); process.exit(0);
})().catch(e => { console.error('ERR', e.message); try { child.kill(); } catch (_) {} process.exit(1); });