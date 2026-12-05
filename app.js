const API_URL = 'https://www.vpngate.net/api/iphone/';
const serverEngine = window.CalibrServerEngine;
let androidRequestId = 0;
window.__calibrAndroidResult = (id, result) => { const pending = window.__calibrAndroidPending?.[id]; if (!pending) return; delete window.__calibrAndroidPending[id]; result.ok ? pending.resolve(result.data) : pending.reject(new Error(result.error || 'Ошибка Android-клиента')); };
window.__calibrAndroidPending = {};
function androidGetServers(){ return new Promise((resolve,reject)=>{ const id=String(++androidRequestId); window.__calibrAndroidPending[id]={resolve,reject}; window.calibrAndroid.getServers(id); }); }
const $ = (id) => document.getElementById(id);
let servers = [];
let serverCacheAt = 0;
let serverRefreshPromise = null;
let deferredInstall = null;
const SERVER_CACHE_TTL = 90_000;
const PREFERRED_COUNTRIES = ['DE','NL','FR','GB','CH','SE'];
function isRussianServer(server) {
  const cc = String(server?.cc || '').trim().toUpperCase();
  const country = String(server?.country || '').trim().toLowerCase();
  return cc === 'RU' || /^(russia|russian federation|россия|российская федерация)$/.test(country);
}
function qualityScore(server) {
  const ping = Math.max(1, Number(server.ping) || 9999);
  const speed = Math.max(0, Number(server.speed) || 0);
  const uptime = Math.max(0, Number(server.uptime) || 0);
  const sessions = Math.max(0, Number(server.sessions) || 0);
  const countryRank = PREFERRED_COUNTRIES.indexOf(String(server.cc || '').toUpperCase());
  const countryBonus = countryRank < 0 ? 0 : 14 - countryRank * 1.5;
  return countryBonus
    + 32 / (1 + ping / 120)
    + 30 * (speed / (speed + 120_000_000))
    + 14 * (uptime / (uptime + 604_800))
    + 10 * (1 / (1 + sessions / 18));
}
function normalizeServerList(list) {
  const seen = new Set();
  return list.filter(s => {
    if (!s || !s.ip || isRussianServer(s)) return false;
    const key = String(s.ip);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
const gameMaps = [
  {name:'КОСМОДРОМ', subtitle:'АРХИПЕЛАГ ИСВЕРДЕН · ПУСКОВАЯ ПЛОЩАДКА', image:'assets/maps/cosmodrome.jpg'},
  {name:'ЗАМЁРЗШИЙ ГОРОД', subtitle:'АРХИПЕЛАГ ИСВЕРДЕН · СЕВЕРНЫЙ ПОСЁЛОК', image:'assets/maps/frozen-city.jpg'},
  {name:'РАДАР', subtitle:'ЗАЛЕССЬЕ · РАДИОЛОКАЦИОННЫЙ КОМПЛЕКС', image:'assets/maps/radar.jpg'},
  {name:'ПЕРЕПРАВА', subtitle:'ЗАЛЕССЬЕ · РЕЧНОЙ РАЙОН', image:'assets/maps/crossing.jpg'}
];
function mapForCountry(cc){const code=String(cc||'');const index=code ? [...code].reduce((sum,ch)=>sum+ch.charCodeAt(0),0)%gameMaps.length : 0;return gameMaps[index];}
function updateHeroMap(map){
  const art=document.querySelector('.hero-art'),title=$('hero-map-name'),subtitle=$('hero-map-subtitle');
  if(!art||!title||!subtitle)return;
  if(art.dataset.image===map.image)return;
  art.classList.add('map-transition-out');
  window.setTimeout(()=>{
    art.style.setProperty('--hero-map-image',`url("${map.image}")`);art.dataset.image=map.image;
    title.textContent=map.name;subtitle.textContent=map.subtitle;
    art.classList.remove('map-transition-out');art.classList.add('map-transition-in');
    window.setTimeout(()=>art.classList.remove('map-transition-in'),650);
  },220);
}
const fmtSpeed = (n) => { const mb = Number(n||0)/1e6; return mb>=1000 ? `${(mb/1000).toFixed(1)} Гбит/с` : `${mb.toFixed(1)} Мбит/с`; };
const fmtUptime = (s) => { const d = Math.floor(Number(s||0)/86400); return d>=1 ? `${d} дн.` : 'меньше суток'; };
function parseCsv(text){
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x && !x.startsWith('*') && (!x.startsWith('#') || x.startsWith('#HostName,')));
  const headerIndex=lines.findIndex(x=>x.startsWith('#HostName,') || x.startsWith('HostName,'));
  if(headerIndex<0) throw new Error('VPN Gate API вернул неизвестный формат данных.');
  const headers=parseCsvLine(lines[headerIndex].replace(/^#/,''));
  return lines.slice(headerIndex+1).map(line=>{
    const values=parseCsvLine(line); const row={}; headers.forEach((h,i)=>row[h]=values[i]??'');
    return {host:row.HostName,ip:row.IP,country:row.CountryLong,cc:row.CountryShort,ping:+row.Ping||0,speed:+row.Speed||0,sessions:+row.NumVpnSessions||0,uptime:+row.Uptime||0,config:row.OpenVPN_ConfigData_Base64||''};
  }).filter(s=>s.ip && s.country && s.config && s.ping>0 && !isRussianServer(s));
}
function parseCsvLine(line){let out=[],v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&q){v+='"';i++;}else if(c==='"'){q=!q;}else if(c===','&&!q){out.push(v);v='';}else v+=c;}out.push(v);return out;}
function setStatus(text,ok=false){$('api-status').textContent=text;$('api-status').previousElementSibling.style.background=ok?'var(--green)':'var(--red)';}
async function loadServers(){
  if (servers.length && Date.now() - serverCacheAt < SERVER_CACHE_TTL) {
    render();
    $('message').style.display='none';
    setStatus('КЭШ КАТАЛОГА · ОБНОВЛЕНИЕ',true);
  }
  if (serverRefreshPromise) return serverRefreshPromise;
  serverRefreshPromise = (async () => {
  $('refresh').disabled=true;$('refresh').textContent='ЗАГРУЗКА…';$('message').className='message';$('message').textContent='ЗАПРАШИВАЕМ ПУБЛИЧНЫЙ КАТАЛОГ VPN GATE…';
  try{
    const data = window.calibrNative?.isDesktop ? await window.calibrNative.getServers() : window.calibrAndroid ? await androidGetServers() : await (async()=>{const res=await fetch(API_URL,{cache:'no-store'});if(!res.ok)throw new Error(`Сервис вернул HTTP ${res.status}`);return parseCsv(await res.text());})();
    if(!data.length)throw new Error('Список серверов пуст. Попробуй обновить позже.');
    servers=normalizeServerList(data);serverCacheAt=Date.now();populateCountries();render();setStatus('КАТАЛОГ ОБНОВЛЁН',true);$('updated-at').textContent=`ОБНОВЛЕНО ${new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}`;$('message').style.display='none';
  }catch(err){setStatus('НЕТ ДОСТУПА К API');$('message').className='message error';$('message').innerHTML=`НЕ УДАЛОСЬ ПОЛУЧИТЬ СПИСОК: ${escapeHtml(err.message)}<br><br>Возможно, браузер блокирует запрос к API. Открой <a href="https://www.vpngate.net/en/" target="_blank" rel="noopener">официальный список VPN Gate</a> или попробуй позже.`;}
  finally{$('refresh').disabled=false;$('refresh').innerHTML='<span>↻</span> ОБНОВИТЬ';serverRefreshPromise=null;}
  })();
  return serverRefreshPromise;
}
function populateCountries(){const sel=$('country'),old=sel.value;const countries=[...new Map(servers.map(s=>[s.cc,{cc:s.cc,name:s.country}])).values()].sort((a,b)=>a.name.localeCompare(b.name,'ru'));sel.innerHTML='<option value="">ВСЕ СТРАНЫ</option>'+countries.map(c=>`<option value="${escapeAttr(c.cc)}">${escapeHtml(c.name)}</option>`).join('');sel.value=countries.some(c=>c.cc===old)?old:'';}
function render(){const term=$('search').value.trim().toLowerCase(),operation=$('country').value,sort=$('sort').value;let list=servers.filter(s=>(!operation||mapForCountry(s.cc).name===operation)&&(!term||`${mapForCountry(s.cc).name} ${s.ip} ${s.host}`.toLowerCase().includes(term)));list.sort((a,b)=>sort==='ping'?a.ping-b.ping:sort==='sessions'?b.sessions-a.sessions:sort==='speed'?b.speed-a.speed:qualityScore(b)-qualityScore(a));$('server-count').textContent=servers.length.toLocaleString('ru-RU');$('shown-count').textContent=list.length.toLocaleString('ru-RU');$('country-count').textContent=gameMaps.length;
  if(!list.length){$('server-list').innerHTML='<div class="empty">НЕТ УЗЛОВ ПО ЭТИМ ФИЛЬТРАМ</div>';return;}
  $('server-list').innerHTML=list.slice(0,100).map((s,i)=>`<article class="server-card"><div class="map-thumb" role="img" aria-label="Карта ${mapForCountry(s.cc).name}" style="--map-image:url(&quot;${mapForCountry(s.cc).image}&quot;)"><span>${mapForCountry(s.cc).name}</span></div><div class="server-country"><strong>${mapForCountry(s.cc).name}</strong><small>СЕТЕВОЙ УЗЕЛ · ${escapeHtml(s.ip)} · ${escapeHtml(s.host)}</small></div><div class="metric"><b class="${s.ping<100?'good':s.ping>250?'bad':''}">${s.ping} мс</b><small>ПИНГ · ${s.sessions} СЕССИЙ</small></div><div class="metric"><b>${fmtSpeed(s.speed)}</b><small>СКОРОСТЬ ЛИНИИ</small></div><div class="metric"><b>${fmtUptime(s.uptime)}</b><small>АПТАЙМ УЗЛА</small></div><button class="connect-btn" data-index="${servers.indexOf(s)}">${window.calibrNative?.isDesktop?'ПОДКЛЮЧИТЬ':window.calibrAndroid?'ИМПОРТ':'ВЫБРАТЬ ↗'}</button></article>`).join('');
  document.querySelectorAll('.connect-btn').forEach(btn=>btn.addEventListener('click',()=>window.calibrNative?.isDesktop?connectNative(servers[+btn.dataset.index]):prepareProfile(servers[+btn.dataset.index])));
}
function decodeBase64Utf8(input){const bin=atob(input);const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));return new TextDecoder().decode(bytes);}
function safeProfile(server){
  if (isRussianServer(server)) throw new Error('Российские VPN-узлы отключены в настройках КАЛИБР VPN.');
  const raw=decodeBase64Utf8(server.config).replace(/^\uFEFF/,'');
  const lines=raw.split(/\r?\n/);
  const allowedDirectives=new Set(['client','dev','proto','remote','resolv-retry','nobind','persist-key','persist-tun','cipher','data-ciphers','auth','verb','remote-cert-tls','key-direction','tls-version-min','explicit-exit-notify','pull-filter','redirect-gateway','route-nopull','tun-mtu','mssfix','auth-nocache','connect-retry','connect-timeout','remote-random','float','fast-io']);
  const allowedBlocks=new Set(['ca','cert','key']);
  const out=[]; let remoteFound=false,insideBlock=null;
  for(const line of lines){
    const t=line.trim(),open=t.match(/^<([a-zA-Z0-9_-]+)>$/),close=t.match(/^<\/([a-zA-Z0-9_-]+)>$/);
    if(open){const tag=open[1].toLowerCase();if(insideBlock||!allowedBlocks.has(tag))throw new Error(`Запрещённый встроенный блок <${tag}> в профиле.`);insideBlock=tag;out.push(line);continue;}
    if(close){const tag=close[1].toLowerCase();if(!insideBlock||tag!==insideBlock)throw new Error('Нарушена структура сертификатов в профиле.');out.push(line);insideBlock=null;continue;}
    if(insideBlock){out.push(line);continue;}
    if(!t||t.startsWith('#')||t.startsWith(';')){out.push(line);continue;}
    const parts=t.split(/\s+/),key=parts[0].toLowerCase();if(!allowedDirectives.has(key))continue;
    if(key==='remote'){const port=Number(parts[2]);if((parts[1]!==server.ip&&parts[1]!==server.host)||!Number.isInteger(port)||port<1||port>65535)continue;remoteFound=true;}
    if(key==='proto'&&!/^proto\s+(tcp|udp)$/i.test(t))continue;
    if(key==='dev'&&!/^dev\s+tun$/i.test(t))continue;
    out.push(line);
  }
  if(insideBlock)throw new Error(`Не закрыт блок <${insideBlock}>.`);
  if(!remoteFound)throw new Error('Профиль не прошёл проверку адреса и порта сервера.');
  if(!out.some(l=>/^<ca>$/i.test(l.trim())))throw new Error('В профиле отсутствует сертификат центра сертификации.');
  if(!out.some(l=>/^<cert>$/i.test(l.trim()))||!out.some(l=>/^<key>$/i.test(l.trim())))throw new Error('В профиле отсутствует клиентская пара сертификат/ключ.');
  return out.join('\n').trim()+'\n';
}
async function prepareProfile(server){try{const profile=safeProfile(server);const filename=`CALIBR-${server.cc}-${server.ip.replaceAll('.','-')}.ovpn`;if(window.calibrAndroid){const bytes=new TextEncoder().encode(profile);let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);window.calibrAndroid.saveProfile(filename,btoa(binary));$('message').style.display='block';$('message').className='message';$('message').textContent=`ПРОФИЛЬ УЗЛА ${server.ip} ПЕРЕДАН В МЕНЮ ИМПОРТА OPENVPN.`;return;}const blob=new Blob([profile],{type:'application/x-openvpn-profile'});const file=new File([blob],filename,{type:'application/x-openvpn-profile'});
  if(navigator.canShare?.({files:[file]})&&/Android|iPhone|iPad/i.test(navigator.userAgent)){await navigator.share({files:[file],title:'КАЛИБР VPN · профиль OpenVPN',text:`Узел ${server.ip}. Импортируй файл в OpenVPN.`});return;}
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  $('message').style.display='block';$('message').className='message';$('message').innerHTML=`ПРОФИЛЬ ПОДГОТОВЛЕН: <b>${escapeHtml(server.ip)}</b><br>Открой скачанный файл в OpenVPN Connect. КАЛИБР VPN не запускает туннель самостоятельно: для подключения нужен установленный OpenVPN-клиент.`;
 }catch(e){$('message').style.display='block';$('message').className='message error';$('message').textContent=`Профиль не подготовлен: ${e.message}`;}}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}function escapeAttr(s){return escapeHtml(s);}

async function connectNative(server){
  try{
    $('message').style.display='block';$('message').className='message';$('message').textContent=`ПОДКЛЮЧАЕМСЯ К ${mapForCountry(server.cc).name}…`;
    await window.calibrNative.connect(server);
  }catch(e){$('message').style.display='block';$('message').className='message error';$('message').textContent=e.message||'Не удалось подключиться.';}
}
function updateNativeStatus(s){
  const el=$('vpn-state');if(!el)return;el.textContent=s.message;el.dataset.state=s.state;
  $('disconnect-btn').disabled=!s.connected && s.state!=='connecting';
  $('vpn-state-dot').className='live-dot '+(s.connected?'connected':s.state==='error'?'failed':'');
}
if(window.calibrNative?.isDesktop){
  window.calibrNative.onStatus(updateNativeStatus);
  window.calibrNative.status().then(updateNativeStatus);
  $('disconnect-btn').addEventListener('click',()=>window.calibrNative.disconnect());
}else{ $('native-status').classList.add('hidden'); }

$('refresh').addEventListener('click',loadServers);$('search').addEventListener('input',render);$('country').addEventListener('change',()=>{render();updateHeroMap(mapForCountry($('country').value));});$('sort').addEventListener('change',render);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('install-btn').classList.remove('hidden');});$('install-btn').addEventListener('click',async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('install-btn').classList.add('hidden');});
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
updateHeroMap(gameMaps[0]);
loadServers();
