const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));
const port = 9343;
const tmp = path.join(os.tmpdir(), 'eb_dl_' + Date.now());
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
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.text);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  await new Promise(r => ws.onopen = r);
  const send = (method, params) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const evaluate = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    return r.result && r.result.result ? r.result.result.value : null;
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 932, deviceScaleFactor: 2, mobile: true });
  const shot = async (file, full) => {
    const s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full, clip: full ? await evaluate(`JSON.stringify({x:0,y:0,width:430,height:document.documentElement.scrollHeight,scale:1})`).then(JSON.parse) : { x: 0, y: 0, width: 430, height: 932, scale: 2 } });
    fs.writeFileSync(file, Buffer.from(s.result.data, 'base64'));
  };

  // 1) 从盒子本机数据打包一份快照（不写云端）
  await send('Page.navigate', { url: 'file:///C:/Users/ASUS/Desktop/Emotion%20Box/index.html' });
  await sleep(9000);
  const blob = await evaluate(`upPackSnapshot().then(b=>{ localStorage.setItem("__tmp_blob", b); return "len:"+b.length; }).catch(e=>"ERR:"+e.message)`);
  console.log('BLOB', typeof blob === 'string' ? blob.slice(0, 40) : blob);

  // 2) 解压页粘进去解密，看常驻卡片
  await send('Page.navigate', { url: 'file:///C:/Users/ASUS/Desktop/decode.html' });
  await sleep(2500);
  const st = await evaluate(`(()=>{ const b = localStorage.getItem("__tmp_blob")||""; document.getElementById("code").value = b; document.getElementById("btnDecrypt").click(); return "blobLen:"+b.length; })()`);
  console.log('PASTE', st);
  await sleep(2500);
  console.log('CARDS', await evaluate(`JSON.stringify({
    menus: document.getElementById('secMenus').offsetHeight,
    ach: document.getElementById('secAch').offsetHeight,
    decide: document.getElementById('secDecide').offsetHeight,
    achBadge: document.getElementById('achBadge').textContent,
    menuBadge: document.getElementById('menuBadge').textContent,
    decideBadge: document.getElementById('decideBadge').textContent,
    err: document.getElementById('err').textContent
  })`));
  await shot('C:\\Users\\ASUS\\Desktop\\_decode_home.png', false);
  await evaluate(`window.scrollTo(0, document.body.scrollHeight); 1`);
  await sleep(600);
  await shot('C:\\Users\\ASUS\\Desktop\\_decode_home2.png', false);
  console.log('ERRS:', errs.length ? errs.slice(0, 3).join(' // ') : 'none');
  ws.close(); child.kill(); process.exit(0);
})().catch(e => { console.error('ERR', e.message); try { child.kill(); } catch (_) {} process.exit(1); });