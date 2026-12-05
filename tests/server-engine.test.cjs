const assert = require('node:assert/strict');
const engine = require('../server-engine.cjs');

const servers = [
  { cc: 'RU', country: 'Russia', ping: 5, speed: 900_000_000, sessions: 1, uptime: 2_000_000 },
  { cc: 'DE', country: 'Germany', ping: 55, speed: 400_000_000, sessions: 12, uptime: 2_000_000 },
  { cc: 'NL', country: 'Netherlands', ping: 42, speed: 350_000_000, sessions: 8, uptime: 2_000_000 },
  { cc: 'US', country: 'United States', ping: 20, speed: 300_000_000, sessions: 5, uptime: 2_000_000 },
  { cc: 'FR', country: 'France', ping: 60, speed: 250_000_000, sessions: 4, uptime: 2_000_000 }
];

assert.deepEqual(engine.filterAllowed(servers).map(s => s.cc), ['DE', 'NL', 'US', 'FR']);
assert.equal(engine.isAllowed({ cc: 'ru' }), false);
assert.equal(engine.isAllowed({ cc: '??' }), false);
assert.equal(engine.isAllowed({ cc: 'GB' }), true);
assert.equal(engine.rank(servers, 'smart').some(s => s.cc === 'RU'), false);
assert.equal(engine.rank(servers, 'smart')[0].cc, 'DE');
assert.equal(engine.rank(servers, 'ping')[0].cc, 'US');
assert.equal(engine.rank(servers, 'speed')[0].cc, 'DE');
assert.equal(engine.rank(servers, 'sessions')[0].cc, 'US');
console.log('PASS: RU endpoints are excluded and smart ranking balances speed, latency, load, uptime and preferred Europe');
