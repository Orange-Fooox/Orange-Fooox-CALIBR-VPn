(function(root){
  'use strict';
  const BLOCKED_COUNTRIES = new Set(['RU']);
  const PREFERRED_COUNTRIES = ['DE','NL','FR','GB','CH','SE'];
  function countryCode(server){return String(server && server.cc || '').trim().toUpperCase();}
  function isAllowed(server){return !!server && /^[A-Z]{2}$/.test(countryCode(server)) && !BLOCKED_COUNTRIES.has(countryCode(server));}
  function filterAllowed(list){return (Array.isArray(list)?list:[]).filter(isAllowed);}
  function score(server){
    const ping=Math.max(1,Number(server.ping)||1000);
    const speed=Math.max(0,Number(server.speed)||0);
    const sessions=Math.max(0,Number(server.sessions)||0);
    const uptime=Math.max(0,Number(server.uptime)||0);
    const country=PREFERRED_COUNTRIES.indexOf(countryCode(server));
    const regionBonus=country<0?0:(PREFERRED_COUNTRIES.length-country)*0.035;
    const speedScore=Math.min(1,Math.log1p(speed)/Math.log1p(1_000_000_000));
    const latencyScore=1/(1+ping/120);
    const loadScore=1/(1+sessions/80);
    const uptimeScore=Math.min(1,Math.log1p(uptime)/Math.log1p(30*86400));
    return speedScore*0.42+latencyScore*0.32+loadScore*0.16+uptimeScore*0.10+regionBonus;
  }
  function rank(list,mode='smart'){
    return filterAllowed(list).slice().sort((a,b)=>{
      if(mode==='ping')return (Number(a.ping)||Infinity)-(Number(b.ping)||Infinity);
      if(mode==='speed')return (Number(b.speed)||0)-(Number(a.speed)||0);
      if(mode==='sessions')return (Number(b.sessions)||0)-(Number(a.sessions)||0);
      const delta=score(b)-score(a);
      return Math.abs(delta)>1e-9?delta:(Number(a.ping)||Infinity)-(Number(b.ping)||Infinity);
    });
  }
  root.CalibrServerEngine={BLOCKED_COUNTRIES,PREFERRED_COUNTRIES,isAllowed,filterAllowed,score,rank};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.CalibrServerEngine;
})(typeof globalThis!=='undefined'?globalThis:this);
