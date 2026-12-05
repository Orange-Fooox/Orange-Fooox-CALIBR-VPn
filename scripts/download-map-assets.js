const fs = require('node:fs/promises');
const path = require('node:path');

const maps = [
  {
    "file": "cosmodrome.jpg",
    "url": "https://cdn-ws.playcaliber.com/media/news/2024/06/05/Screen_5.jpg"
  },
  {
    "file": "frozen-city.jpg",
    "url": "https://cdn-ws.playcaliber.com/media/news/2023/12/11/Screen1.jpg"
  },
  {
    "file": "radar.jpg",
    "url": "https://cdn-ws.playcaliber.com/media/news/2022/07/06/scr1.jpg"
  },
  {
    "file": "crossing.jpg",
    "url": "https://cdn-ws.playcaliber.com/media/news/2021/09/20/04.jpg"
  }
];
const destinations = [
  path.join(__dirname, '..', 'assets', 'maps'),
  path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'assets', 'assets', 'maps')
];

async function download(url, destination) {
  const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} while downloading ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 10000 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new Error(`Downloaded file is not a valid JPEG or is unexpectedly small: ${url}`);
  }
  await fs.writeFile(destination, bytes);
  return bytes.length;
}

(async () => {
  for (const dir of destinations) await fs.mkdir(dir, { recursive: true });
  for (const map of maps) {
    for (const dir of destinations) {
      const size = await download(map.url, path.join(dir, map.file));
      console.log(`Saved ${map.file}: ${size} bytes -> ${dir}`);
    }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
