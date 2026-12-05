const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };
const demoServers = [
  {host:'CALIBR-DEMO-01',ip:'198.51.100.10',country:'United States',cc:'US',ping:38,speed:42000000,sessions:8,uptime:8640000,config:'cHJldmlldy1wcm9maWxl'},
  {host:'CALIBR-DEMO-02',ip:'198.51.100.20',country:'Germany',cc:'DE',ping:54,speed:76000000,sessions:12,uptime:17280000,config:'cHJldmlldy1wcm9maWxl'},
  {host:'CALIBR-DEMO-03',ip:'198.51.100.30',country:'Japan',cc:'JP',ping:112,speed:18500000,sessions:4,uptime:4320000,config:'cHJldmlldy1wcm9maWxl'},
  {host:'CALIBR-DEMO-04',ip:'198.51.100.40',country:'Russia',cc:'RU',ping:86,speed:51000000,sessions:6,uptime:25920000,config:'cHJldmlldy1wcm9maWxl'}
];

(async () => {
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404).end('Not found'); return; }
      res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  await new Promise(resolve => server.listen(4173, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1050 }, deviceScaleFactor: 1 });
    await page.addInitScript(({ servers }) => {
      window.calibrNative = {
        isDesktop: true,
        getServers: async () => servers,
        connect: async () => {},
        disconnect: async () => {},
        status: async () => ({ connected: false, state: 'disconnected', message: 'НЕ ПОДКЛЮЧЕНО' }),
        onStatus: () => {}
      };
    }, { servers: demoServers });
    await page.goto('http://127.0.0.1:4173/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.server-card', { timeout: 20000 });
    await page.waitForTimeout(1200);
    await page.locator('.build-tag').evaluate(el => { el.textContent = 'ПРЕДПРОСМОТР · ДЕМО-ДАННЫЕ'; });
    await fs.promises.mkdir(path.join(root, 'artifacts'), { recursive: true });
    await page.screenshot({ path: path.join(root, 'artifacts', 'calibr-vpn-preview.png'), fullPage: true });
    console.log('Screenshot captured: artifacts/calibr-vpn-preview.png (Electron bridge mocked; server rows are demo data).');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
