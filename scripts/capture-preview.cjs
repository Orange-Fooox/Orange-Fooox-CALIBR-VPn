const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };
const csv = [
  '#HostName,IP,CountryLong,CountryShort,Ping,Speed,NumVpnSessions,Uptime,OpenVPN_ConfigData_Base64',
  ['CALIBR-DEMO-01','198.51.100.10','United States','US',38,42000000,8,8640000,Buffer.from('preview-profile').toString('base64')].join(','),
  ['CALIBR-DEMO-02','198.51.100.20','Germany','DE',54,76000000,12,17280000,Buffer.from('preview-profile').toString('base64')].join(','),
  ['CALIBR-DEMO-03','198.51.100.30','Japan','JP',112,18500000,4,4320000,Buffer.from('preview-profile').toString('base64')].join(','),
  ['CALIBR-DEMO-04','198.51.100.40','Russia','RU',86,51000000,6,25920000,Buffer.from('preview-profile').toString('base64')].join(',')
].join('\n');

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
    await page.route(/https:\/\/www\.vpngate\.net\/api\/iphone\/?/, route => route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: csv }));
    await page.goto('http://127.0.0.1:4173/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.server-card', { timeout: 20000 });
    await page.waitForTimeout(1800);
    await fs.promises.mkdir(path.join(root, 'artifacts'), { recursive: true });
    await page.screenshot({ path: path.join(root, 'artifacts', 'calibr-vpn-preview.png'), fullPage: true });
    console.log('Screenshot captured: artifacts/calibr-vpn-preview.png');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
