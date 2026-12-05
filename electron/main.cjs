const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const https = require('node:https');
const API = 'https://www.vpngate.net/api/iphone/';
let win, vpnTimer = null, vpnMonitor = null, vpnProfileName = null, vpnGuiPath = null;
let serverCache = null, serverCacheAt = 0, serverFetchInFlight = null;
const SERVER_CACHE_TTL_MS = 90_000;
let status = { connected: false, state: 'disconnected', message: 'НЕ ПОДКЛЮЧЕНО' };
function createWindow() {
  win = new BrowserWindow({ width: 1280, height: 850, minWidth: 900, minHeight: 650, backgroundColor: '#1A1D22', title: 'ВПН', icon: path.join(__dirname, '..', 'assets', 'icon.ico'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.loadFile(path.join(__dirname, '..', 'index.html'));
}
function emitStatus(next) { status = { ...status, ...next }; if (win && !win.isDestroyed()) win.webContents.send('vpn:status-event', status); }
function httpsGet(url) { return new Promise((resolve, reject) => {
  const req = https.get(url, { headers: { 'User-Agent': 'CALIBR-VPN/0.3' }, timeout: 12000 }, res => {
    if (res.statusCode !== 200) { res.resume(); return reject(new Error(`VPN Gate HTTP ${res.statusCode}`)); }
    let data = ''; let bytes = 0; res.setEncoding('utf8');
    res.on('data', chunk => { bytes += Buffer.byteLength(chunk); if (bytes > 8 * 1024 * 1024) { req.destroy(new Error('Ответ VPN Gate слишком большой.')); return; } data += chunk; });
    res.on('end', () => resolve(data));
  });
  req.on('error', reject); req.on('timeout', () => req.destroy(new Error('Тайм-аут VPN Gate API')));
}); }
function isRussianServer(server) {
  const cc = String(server?.cc || '').trim().toUpperCase();
  const country = String(server?.country || '').trim().toLowerCase();
  return cc === 'RU' || /^(russia|russian federation|россия|российская федерация)$/.test(country);
}
function validateServerRecord(server) {
  if (String(server?.cc || '').toUpperCase() === 'RU') throw new Error('Российские VPN-узлы запрещены настройками КАЛИБР VPN.');
  if (!server || typeof server !== 'object') throw new Error('Некорректные данные сервера.');
  if (isRussianServer(server)) throw new Error('Российские VPN-узлы отключены в КАЛИБР VPN.');
  if (!/^(?:[A-Z]{2})$/.test(String(server.cc || ''))) throw new Error('Некорректный код страны.');
  if (!/^(?=.{1,253}$)[a-zA-Z0-9.-]+$/.test(String(server.host || ''))) throw new Error('Некорректное имя узла.');
  if (!/^(?:\d{1,3}\.){3}\d{1,3}$/.test(String(server.ip || '')) || server.ip.split('.').some(n => Number(n) > 255)) throw new Error('Некорректный IP-адрес узла.');
  if (typeof server.config !== 'string' || server.config.length > 2_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(server.config)) throw new Error('Некорректный OpenVPN-профиль.');
  if (!server.country || String(server.country).length > 80) throw new Error('Некорректное название страны.');
}
function parseCsvLine(line) { let out=[], v='', q=false; for(let i=0;i<line.length;i++){const c=line[i]; if(c==='"' && line[i+1]==='"' && q){v+='"';i++;} else if(c==='"') q=!q; else if(c===','&&!q){out.push(v);v='';} else v+=c;} out.push(v); return out; }
function parseCsv(text) { const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(Boolean); const hi=lines.findIndex(x=>x.startsWith('#HostName,')||x.startsWith('HostName,')); if(hi<0) throw new Error('Неизвестный формат VPN Gate API'); const headers=parseCsvLine(lines[hi].replace(/^#/,'')); return lines.slice(hi+1).filter(x=>!x.startsWith('*')&&!x.startsWith('#')).map(line=>{const vals=parseCsvLine(line),r={};headers.forEach((h,i)=>r[h]=vals[i]||'');return {host:r.HostName,ip:r.IP,country:r.CountryLong,cc:r.CountryShort,ping:+r.Ping||0,speed:+r.Speed||0,sessions:+r.NumVpnSessions||0,uptime:+r.Uptime||0,config:r.OpenVPN_ConfigData_Base64||''};}).filter(s=>s.ip&&s.country&&s.config&&s.ping>0&&!isRussianServer(s)); }
ipcMain.removeHandler('vpn:get-servers');
ipcMain.handle('vpn:get-servers', async () => {
  if (serverCache && Date.now() - serverCacheAt < SERVER_CACHE_TTL_MS) return serverCache;
  if (serverFetchInFlight) return serverFetchInFlight;
  serverFetchInFlight = (async () => {
    const fresh = parseCsv(await httpsGet(API));
    if (!fresh.length) throw new Error('VPN Gate не вернул подходящих серверов.');
    serverCache = fresh; serverCacheAt = Date.now();
    return fresh;
  })();
  try { return await serverFetchInFlight; }
  finally { serverFetchInFlight = null; }
});
function decodeProfile(server) {
  validateServerRecord(server);
  const raw=Buffer.from(server.config,'base64').toString('utf8').replace(/^\uFEFF/,''); const lines=raw.split(/\r?\n/), out=[]; let remote=false, inline=false;
  const blocked=new Set(['up','down','route-up','route-pre-down','ipchange','plugin','tls-verify','learn-address','client-connect','client-disconnect','auth-user-pass-verify','management','daemon','cd','log','log-append','writepid','script-security','setenv','askpass']);
  const allowed=new Set(['client','dev','proto','remote','resolv-retry','nobind','persist-key','persist-tun','cipher','data-ciphers','auth','verb','remote-cert-tls','key-direction','tls-version-min','explicit-exit-notify','auth-nocache','pull-filter','redirect-gateway','route-nopull','tun-mtu','mssfix','connect-retry','connect-timeout','remote-random','float','fast-io']);
  for(const line of lines){const t=line.trim(),open=t.match(/^<([\w-]+)>$/),close=t.match(/^<\/(\w[\w-]*)>$/); if(open){const tag=open[1].toLowerCase();if(inline||!['ca','cert','key'].includes(tag))throw new Error(`Запрещённый встроенный блок <${tag}> в профиле.`);inline=tag;out.push(line);continue;} if(close){if(!inline||close[1].toLowerCase()!==inline)throw new Error('Нарушена структура сертификатов в профиле.');inline=false;out.push(line);continue;} if(inline){out.push(line);continue;} if(!t||t.startsWith('#')||t.startsWith(';')){out.push(line);continue;} const key=t.split(/\s+/)[0].toLowerCase(); if(blocked.has(key)||!allowed.has(key)) continue; if(key==='remote'){const p=t.split(/\s+/);if(p[1]!==server.ip&&p[1]!==server.host)continue;if(!/^\d+$/.test(p[2]||'')||+p[2]<1||+p[2]>65535)continue;remote=true;} if(key==='proto'&&!/^proto\s+(tcp|udp)$/i.test(t))continue; if(key==='dev'&&!/^dev\s+tun$/i.test(t))continue; out.push(line); }
  if(inline)throw new Error('Не закрыт встроенный блок сертификата.');
  if(!remote) throw new Error('Адрес сервера в профиле не совпадает с каталогом.'); if(!out.some(x=>/^<ca>$/i.test(x.trim()))) throw new Error('В профиле нет CA-сертификата.'); if(!out.some(x=>/^<cert>$/i.test(x.trim()))||!out.some(x=>/^<key>$/i.test(x.trim()))) throw new Error('В профиле нет клиентской пары сертификат/ключ.'); return out.join('\n').trim()+'\n';
}
function findOpenVpnGui() { const roots=[process.env.ProgramFiles||'C:\\Program Files',process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)']; return roots.map(root=>path.join(root,'OpenVPN','bin','openvpn-gui.exe')).find(p=>fs.existsSync(p)); }
function stopVpnWatch() { if(vpnTimer)clearTimeout(vpnTimer);vpnTimer=null;if(vpnMonitor)clearInterval(vpnMonitor);vpnMonitor=null; }
function runOpenVpnGui(args) { return new Promise((resolve,reject)=>{ if(!vpnGuiPath) return reject(new Error('Не найден встроенный OpenVPN GUI.')); const child=spawn(vpnGuiPath,args,{windowsHide:true,stdio:'ignore',detached:true}); child.once('error',reject); child.once('spawn',()=>{child.unref();resolve();}); }); }
ipcMain.handle('vpn:connect', async (_e, server) => {
  if(process.platform!=='win32') throw new Error('Встроенный VPN-движок пока доступен только в Windows. Android-интеграция OpenVPN Core ещё разрабатывается.');
  if(vpnProfileName) throw new Error('Сначала отключи текущее соединение.');
  vpnGuiPath=findOpenVpnGui();
  if(!vpnGuiPath){const choice=await dialog.showMessageBox(win,{type:'warning',buttons:['Открыть сайт OpenVPN','Отмена'],defaultId:0,message:'Не найден встроенный OpenVPN Community',detail:'Переустанови КАЛИБР VPN: установщик должен включать OpenVPN Community.'});if(choice.response===0)await shell.openExternal('https://openvpn.net/community-downloads/');throw new Error('OpenVPN Community не найден. Переустанови КАЛИБР VPN.');}
  const config=decodeProfile(server),profileName=`CALIBR-${server.cc}-${server.ip.replaceAll('.','-')}`;
  const configDir=path.join(os.homedir(),'OpenVPN','config'),logDir=path.join(os.homedir(),'OpenVPN','log');
  fs.mkdirSync(configDir,{recursive:true});fs.mkdirSync(logDir,{recursive:true});
  const configPath=path.join(configDir,`${profileName}.ovpn`),logPath=path.join(logDir,`${profileName}.log`);
  fs.writeFileSync(configPath,config,{mode:0o600});try{fs.rmSync(logPath,{force:true});}catch{}
  vpnProfileName=profileName;
  emitStatus({connected:false,state:'connecting',message:`СОЕДИНЕНИЕ С ${server.country.toUpperCase()}…`});
  try { await runOpenVpnGui(['--command','rescan']); await runOpenVpnGui(['--command','connect',profileName]); }
  catch(e){vpnProfileName=null;emitStatus({connected:false,state:'error',message:'НЕ УДАЛОСЬ ЗАПУСТИТЬ OPENVPN GUI'});throw e;}
  stopVpnWatch();
  vpnTimer=setTimeout(()=>{if(vpnProfileName===profileName){stopVpnWatch();runOpenVpnGui(['--command','disconnect',profileName]).catch(()=>{});vpnProfileName=null;emitStatus({connected:false,state:'error',message:'ТАЙМ-АУТ ПОДКЛЮЧЕНИЯ · ВЫБЕРИ ДРУГОЙ УЗЕЛ'});}},60000);
  vpnMonitor=setInterval(()=>{if(vpnProfileName!==profileName)return;let log='';try{log=fs.readFileSync(logPath,'utf8').slice(-30000);}catch{return;}
    if(log.includes('Initialization Sequence Completed')){stopVpnWatch();emitStatus({connected:true,state:'connected',message:`ПОДКЛЮЧЕНО · ${server.country.toUpperCase()}`});}
    else if(/AUTH_FAILED|TLS Error|Connection refused|Exiting due to fatal error|Options error|All TAP-Windows adapters on this system are currently in use/i.test(log)){stopVpnWatch();vpnProfileName=null;emitStatus({connected:false,state:'error',message:'ОШИБКА ПОДКЛЮЧЕНИЯ · ПОПРОБУЙ ДРУГОЙ УЗЕЛ'});}
  },1200);
  return {ok:true};
});
ipcMain.handle('vpn:disconnect', async()=>{const name=vpnProfileName;if(!name){emitStatus({connected:false,state:'disconnected',message:'НЕ ПОДКЛЮЧЕНО'});return {ok:true};}stopVpnWatch();emitStatus({connected:false,state:'disconnecting',message:'РАЗРЫВ СОЕДИНЕНИЯ…'});try{await runOpenVpnGui(['--command','disconnect',name]);vpnProfileName=null;emitStatus({connected:false,state:'disconnected',message:'ОТКЛЮЧЕНО'});return {ok:true};}catch(e){emitStatus({connected:false,state:'error',message:'НЕ УДАЛОСЬ ОТПРАВИТЬ КОМАНДУ ОТКЛЮЧЕНИЯ'});throw e;}});
ipcMain.handle('vpn:status',()=>status);
app.whenReady().then(createWindow);app.on('window-all-closed',()=>{const name=vpnProfileName;stopVpnWatch();if(name&&vpnGuiPath)runOpenVpnGui(['--command','disconnect',name]).catch(()=>{});vpnProfileName=null;if(process.platform!=='darwin')app.quit();});
