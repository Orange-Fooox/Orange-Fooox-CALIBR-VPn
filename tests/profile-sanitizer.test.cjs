const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const profile = [
  'client', 'dev tun', 'proto tcp', 'remote 203.0.113.8 443',
  'cipher AES-128-CBC', 'data-ciphers AES-128-CBC', 'auth SHA1',
  '<ca>', 'CA TEST DATA', '</ca>',
  '<cert>', 'CERT TEST DATA', '</cert>',
  '<key>', 'KEY TEST DATA', '</key>', ''
].join('\n');
const server = {
  ip: '203.0.113.8', host: 'vpn-gate-test', cc: 'JP', country: 'Japan',
  config: Buffer.from(profile, 'utf8').toString('base64')
};

const mainSource = fs.readFileSync('electron/main.cjs', 'utf8');
const validateFn = mainSource.slice(mainSource.indexOf('function isRussianServer('), mainSource.indexOf('\nfunction parseCsvLine'));
const decodeFn = mainSource.slice(mainSource.indexOf('function decodeProfile('), mainSource.indexOf('\nfunction findOpenVpn'));
const mainFn = `${russianFn}\n${validateFn}\n${decodeFn}`;
const mainContext = { Buffer, Error, Set };
vm.createContext(mainContext);
vm.runInContext(`${mainFn}; this.decodeProfile = decodeProfile;`, mainContext);
const desktopResult = mainContext.decodeProfile(server);
assert.match(desktopResult, /<ca>/);
assert.match(desktopResult, /<cert>/);
assert.match(desktopResult, /<key>/);
assert.match(desktopResult, /remote 203\.0\.113\.8 443/);

for (const unsafe of [
  profile.replace('remote 203.0.113.8 443', 'remote attacker.invalid 443'),
  profile.replace('<ca>', '<script>'),
  profile.replace('</key>', '')
]) {
  assert.throws(() => mainContext.decodeProfile({
    ...server, config: Buffer.from(unsafe).toString('base64')
  }));
}

const appSource = fs.readFileSync('app.js', 'utf8');
const appFns = appSource.slice(
  appSource.indexOf('function isRussianServer'),
  appSource.indexOf('\nasync function prepareProfile')
);
const browserContext = {
  atob: value => Buffer.from(value, 'base64').toString('binary'),
  TextDecoder, Uint8Array, Set, Error
};
vm.createContext(browserContext);
vm.runInContext(`${appFns}; this.safeProfile = safeProfile;`, browserContext);
const browserResult = browserContext.safeProfile(server);
assert.match(browserResult, /<ca>/);
assert.match(browserResult, /<cert>/);
assert.match(browserResult, /<key>/);

console.log('PASS: desktop and browser profile sanitizers accept valid CA/cert/key profiles');
for (const badServer of [
  { ...server, cc: '../JP' },
  { ...server, ip: '999.1.1.1' },
  { ...server, host: 'bad host' },
  { ...server, config: 'not base64!' }
]) assert.throws(() => mainContext.decodeProfile(badServer));

console.log('PASS: wrong remote, unknown inline block, malformed block, and invalid server metadata are rejected');
assert.throws(() => mainContext.decodeProfile({ ...server, cc: 'RU', country: 'Russia' }), /Российские VPN-узлы/);
assert.equal(browserContext.isRussianServer({ cc: 'RU', country: 'Russia' }), true);
assert.equal(browserContext.isRussianServer({ cc: 'GB', country: 'United Kingdom' }), false);
console.log('PASS: Russian endpoints are blocked by both desktop and browser profile guards');
