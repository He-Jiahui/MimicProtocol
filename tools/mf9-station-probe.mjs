// MF9 uses the same disposable game and phone emulation as tools/mobile-probe.mjs.
// node tools/mobile-probe.mjs . 5289 --mf9 > receipt.json
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function sourceDigest(root) {
  const paths = execFileSync('git', ['ls-files','--cached','--others','--exclude-standard','--',
    'src','index.html','tools/mf9-*','tools/mobile-probe.mjs'], {cwd:root,encoding:'utf8'}).trimEnd().split('\n').sort();
  const hash = createHash('sha256');
  for(const path of paths) hash.update(path+'\0').update(createHash('sha256').update(readFileSync(join(root,path))).digest());
  return hash.digest('hex');
}
const viewports = [[844,390],[740,360],[667,375],[568,320]];
const stationIds = ['liaison','quartermaster','armory','barracks','dispatch','elevator'];
const settle = `await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  await Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));`;
// This function runs in the game document. Depth is raw scrollHeight/clientHeight of
// the named main scroller; record inner scroll regions separately, including long lists.
function snapshot(selector, primarySelector) {
  const root = document.querySelector(selector);
  if (!root || !root.checkVisibility() || !root.clientHeight) throw Error('Missing surface: ' + selector);
  const visible = el => el.checkVisibility({visibilityProperty:true}) && el.getClientRects().length && el.clientHeight;
  const zoom = root.currentCSSZoom || 1;
  const name = el => el.id || el.className || el.tagName;
  const geometry = el => ({el:name(el), sh:el.scrollHeight, ch:el.clientHeight, sw:el.scrollWidth, cw:el.clientWidth,
    top:el.scrollTop, left:el.scrollLeft, overflow:getComputedStyle(el).overflowY});
  const main = geometry(root);
  const scrollers = [...root.querySelectorAll('*')].filter(el=>visible(el) &&
    /(auto|scroll)/.test(getComputedStyle(el).overflowX+' '+getComputedStyle(el).overflowY) &&
    (el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1)).map(geometry);
  const primary = [...root.querySelectorAll(primarySelector)].filter(visible).map(el=>{
    const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {text:el.textContent.trim(), bounds:[r.left,r.top,r.right,r.bottom], hit:el.contains(hit),
      inView:r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1};
  });
  const listRows=[...root.querySelectorAll('.stationItem,[data-act=contractTerms],[data-act=hist],.rangeEntry')].filter(visible).map(el=>el.getBoundingClientRect().height);
  const rowHeights=listRows.length?{count:listRows.length,min:Math.min(...listRows),max:Math.max(...listRows)}:null;
  return {main,depth:main.sh/main.ch,scrollers,primary,zoom,rowHeights,focus:document.activeElement?.outerHTML?.split('>')[0].slice(0,150)};
}
export async function measure({out,run,setView}) {
  out.sourceSha256=sourceDigest(out.checkout);
  // Seeded inputs exercise the paid/item and recorded/empty branches without migrating a save.
  const populated = `const {historyEntry}=await import('/src/sim/profile.js');
    const {rollGear}=await import('/src/sim/loot.js'); const {Rng}=await import('/src/core/rng.js');
    const {DISTRICTS}=await import('/src/sim/districts.js');const rng=new Rng(221);
    const {monsterKinds}=await import('/src/sim/bestiary.js');g.profile.bestiary=[...monsterKinds];g.profile.equipped.waist=null;g.liftTab='route';
    g.profile.stash=Array.from({length:23},(_,i)=>({...rollGear(rng,{tier:1,rarity:i%5}),uid:'mf9-'+i,unid:false}));
    g.profile.history=Array.from({length:24},(_,i)=>historyEntry(i+1,{classId:'rifleman', tier:1,
      outcome:i%3?'extracted':'dead',route:Object.keys(DISTRICTS).slice(0,2),seconds:370+i,
      value:147+i,cashGain:20+i,at:1735689600000+i*10000}));`;
  const openStation = id=>`const {showStation}=await import('/src/ui/hub.js');showStation(g,'${id}');`;
  const closeStation = `const {closeStation}=await import('/src/ui/hub.js');closeStation(g);`;
  const stay = '[data-act=leave]';
  const geometryFails = (name,data) => {
    const issues=[], tree=name.startsWith('barracks-tree:');
    if(tree) {
      if(data.scrollers.some(s=>s.el!=='sheetCardBody')) issues.push('nested scroller');
      if(data.primary.some(({bounds:[l,t,r,b]})=>Math.min(r-l,b-t)<43.98)) issues.push('touch target');
      if(data.main.sw>data.main.cw) issues.push('sideways scroll');
    }
    if(data.depth>(tree ? 1.00 : 1.5)) issues.push('depth');
    // An outer box can fit while a populated table grows the page, or a row wraps
    // to hide half its price. Both dimensions are part of the list exception.
    if(data.rowHeights && (data.rowHeights.min < 43.98 || data.rowHeights.max > 45)) issues.push('row height');
    if(data.main.top>1 || data.scrollers.some(s=>s.top>1)) issues.push('open-scroll');
    if(data.main.sw>data.main.cw+1) issues.push('horizontal overflow');
    if(!data.primary.length || data.primary.some(el=>!el.hit||!el.inView)) issues.push('primary hit');
    return issues;
  };
  out.viewports=viewports; out.scales=[1,1.25]; out.failures=[];
  for (const [w,h] of viewports) for (const scale of out.scales) {
    await setView(w,h,scale);
    await run(`const {newProfile}=await import('/src/sim/profile.js'); g.profile=newProfile(); g.openHub();`);
    const row={w,h,scale,surfaces:[]}; out.rows.push(row);
    const prefix=`${w}x${h}@${scale}`;
    const check=async(name,fn)=>{
      row.exercises??={};
      try { row.exercises[name]=await fn(); }
      catch(error){row.exercises[name]={error:String(error.message).split('\n')[0]};out.failures.push(`${prefix} ${name}: ${row.exercises[name].error}`);}
    };
    // Focus via a real pointer hit target. Scrolling the list to an offscreen row is
    // allowed; a CSS-clipped row or a footer painted over it cannot satisfy this tap.
    const tap=(selector,index=0)=>`{
      const el=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(e=>e.checkVisibility() && e.getClientRects().length)[${index}];
      if(!el || el.disabled)throw Error('Unavailable: '+${JSON.stringify(selector)});
      el.scrollIntoView({block:'nearest',inline:'nearest'});
      const b=el.getBoundingClientRect();if(!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))throw Error('Covered: '+${JSON.stringify(selector)});
      el.click(); }`;
    const sample=async(name,open,selector,primary,extra={})=>{
      const data=await run(open+settle+`return (${snapshot})(${JSON.stringify(selector)},${JSON.stringify(primary)})`);
      row.surfaces.push({name,...extra,...data});
      const issues=geometryFails(name,data);
      if(issues.length) out.failures.push(`${prefix} ${name}: ${issues.join(', ')}`);
      return data;
    };
    for(const id of stationIds) {
      await sample('station:'+id,`const {showStation}=await import('/src/ui/hub.js');showStation(g,'${id}');`,
        `.stationBox[data-station="${id}"]`, id==='elevator'?'[data-act=deploy], [data-act=leave]':'[data-act=leave]');
      if(id==='barracks') {
        const panes=await run(`return [...document.querySelectorAll('[data-act=stationPane]')].map(el=>el.dataset.id)`);
        for(const pane of panes) await sample('barracks:'+pane,tap(`[data-act=stationPane][data-id="${pane}"]`),'.stationBox',stay);
        const tree='#screen .barracks', card=tree+' dialog[open]', tab=i=>`[role=tab][data-id="${i}"]`;
        await sample('barracks-tree:opening', `const {xpForLevel}=await import('/src/sim/progress.js');
          g.profile.classes.rifleman.xp=xpForLevel(17);document.querySelector('[data-act=stationPane][data-id=tree]')?.click();
          document.querySelector('[data-act=barracks]').click();`,tree,'button');
        await check('tree:pad-learn',()=>run(`const {learnAndReturn}=await import('/tools/mf9-barracks-check.js');return await learnAndReturn(g);`));
        for(const [i,label] of ['M1','M2','S','R','training'].entries()) {
          await sample('barracks-tree:'+label,tap(tab(i)),tree,'button');
          if(!await run(`return g.treeDrafts.rifleman.lingeringFire===1 && document.activeElement.matches('${tab(i)}[aria-selected=true]')
            && new Set([...document.querySelectorAll('.btHead button')].map(b=>b.getBoundingClientRect().y)).size===1
            && [...document.querySelectorAll('.btBadge')].every(b=>{ const tab=b.parentElement.getBoundingClientRect(), r=b.getBoundingClientRect();
              return r.left>=tab.left && r.right<=tab.right; });`))
            out.failures.push(`${prefix} ${label}: draft, tab focus, header row or clipped badge`);
          await check('pad:'+label,()=>run(`const {walkPage}=await import('/tools/mf9-barracks-check.js');return walkPage(g);`));
        }
        const closeCard=tap('[data-card-close]')+settle;
        await sample('barracks-tree:training-options',tap('[data-act=options]'),card,'button');
        await sample('barracks-tree:aptitude',closeCard+tap('[data-act=apt]'),card,'[data-card-close]');
        await sample('barracks-tree:options',closeCard+tap(tab(1))+tap('[data-act=options]'),card,'button');
        await sample('barracks-tree:classes',closeCard+tap('[data-act=classes]'),card,'[data-card-close]');
        await run(closeCard+tap('[data-node=broadAperture]')+tap('dialog [data-act=take]')+closeCard);
        await sample('barracks-tree:line-discharge',tap('[data-node=lineDischarge]'),card+':has([data-act=take]:enabled):has([data-card-close])','button');
        await run(closeCard+`const {xpForLevel}=await import('/src/sim/progress.js');g.profile.classes.seamwright.xp=xpForLevel(5);`+
          tap('[data-act=classes]')+tap('[data-act=bclass][data-id=seamwright]'));
        await check('tree:pad-exact',()=>run(`const {learnAndReturn}=await import('/tools/mf9-barracks-check.js');return await learnAndReturn(g,true);`));
        await check('tree:pad-other-classes',()=>run(`const {walkOtherClasses}=await import('/tools/mf9-barracks-check.js');return await walkOtherClasses(g);`));
      }
      await run(`const {closeStation}=await import('/src/ui/hub.js');closeStation(g);`);
    }
    await sample('range-setup',`g.configureRange();`,'#rangeSetup[open]','[type=submit], [data-back]');
    await run(`document.querySelector('#rangeSetup').close();`);
    await sample('bestiary',`g.openBestiary();`,'#rangeSetup[open]','[data-back]');
    await run(`document.querySelector('#rangeSetup').close();`);
    await sample('guided:liaison', `const {startHubTraining}=await import('/src/sim/profile.js');
      if(!startHubTraining(g.profile))throw Error('Missing workshop entry');`+openStation('liaison'),
      '.stationBox','[data-act=leave], [data-act=endTraining]');
    await run(closeStation + `const {newProfile}=await import('/src/sim/profile.js');g.profile=newProfile();`);
    await run(populated);
    await sample('populated:bestiary',`g.openBestiary();`,'#rangeSetup[open]','[data-back]');
    await run(`document.querySelector('#rangeSetup').close();`);
    await sample('range:journal',`g.configureRange();`+tap('#rangeSetup [data-field=page][value=journal]'),'#rangeSetup[open]','[type=submit], [data-back]');
    await run(`document.querySelector('#rangeSetup').close();`);
    const card='.sheetCard[open]';
    for(const [id,action,cardAction] of [
      ['liaison','[data-act=contractTerms]','[data-act=accept]'],
      ['quartermaster','[data-act=select][data-uid]','[data-act=sell]'],
      ['armory','[data-act=select][data-uid]','[data-act=equip]'],
      ['dispatch','[data-act=hist]',null],
    ]) {
      const selector=`.stationBox[data-station="${id}"]`;
      await sample('populated:'+id,openStation(id),selector,stay);
      await check('inspect:'+id,async()=>{
        const initial=await run(`return JSON.stringify(g.profile)`);
        const match = id==='liaison' ? action+'[data-id='+JSON.stringify(await run('return g.profile.ops.board[0].id'))+']' : action;
        const last=await run(`return document.querySelectorAll(${JSON.stringify(selector+' '+match)}).length-1`);
        const data=await run(tap(selector+' '+match,last)+settle+`const el=document.querySelector('${card}');
          if(!el || !el.textContent.trim())throw Error('Detail not open');
          const labels=[...el.querySelectorAll('button')].map(b=>b.dataset.act??b.textContent.trim());
          return {...(${snapshot})('${card}','[data-card-close]'),labels,chars:el.textContent.trim().length};`);
        if(data.primary.length!==1 || !data.primary[0].hit || !data.primary[0].inView) throw Error('Card close inaccessible');
        if(cardAction && !await run(`return !!document.querySelector('${card} ${cardAction}')`)) throw Error('Missing detail action: '+cardAction);
        await run(tap(card+' [data-card-close]')+settle);
        if(initial!==await run(`return JSON.stringify(g.profile)`)) throw Error('Inspection changed the profile');
        return data;
      });
      await run(`document.querySelector('${card}')?.close();`);
      const panes=await run(`return [...document.querySelectorAll('${selector} [data-act=stationPane]')].map(e=>e.dataset.id)`);
      for(const pane of panes) await check(id+':'+pane,async()=>{
        const data=await sample(id+':'+pane,tap(`${selector} [data-act=stationPane][data-id="${pane}"]`),selector,stay);
        return {depth:data.depth};
      });
      await run(closeStation);
    }
    const lift='.stationBox[data-station="elevator"]', liftPrimary='[data-act=deploy],[data-act=leave]';
    await sample('lift:route',openStation('elevator'),lift,liftPrimary);
    for(const tab of ['loadout','missions','summary']) await check('step:'+tab,async()=>{
      const sel=`${lift} [role=tab][data-act=liftTab][data-id=${tab}]`;
      const data=await sample('lift:'+tab,tap(sel),lift,liftPrimary);
      if(!await run(`return g.liftTab==='${tab}' && document.querySelector('${sel}').getAttribute('aria-selected')==='true'`))throw Error('Step did not change');
      return {depth:data.depth};
    });
    await check('lift-checklist',async()=>{
      const initial=await run('return JSON.stringify(g.profile)');
      const data=await run(tap(lift+' [data-lift-check]')+settle+`return (${snapshot})('${card}','[data-card-close]');`);
      if(!data.primary[0]?.hit || !data.primary[0].inView)throw Error('Checklist close inaccessible');
      await run(tap(card+' [data-gap=waist]')+settle);
      if(!await run(`return g.liftTab==='loadout' && g.liftSub==='gear' && !document.querySelector('${card}')`))throw Error('Advisory did not reach gear step');
      if(initial!==await run('return JSON.stringify(g.profile)')) throw Error('Checklist changed the profile');
      return {depth:data.depth,waistTarget:'loadout / gear'};
    });
    await run(`document.querySelector('${card}')?.close();`+closeStation);
    await check('range-draft',async()=>await run(`const {checkRangeDraft}=await import('/tools/mf9-range-check.js'); return await checkRangeDraft();`));
    await run(`document.querySelector('.sheetCard[open]')?.close();document.querySelector('#rangeSetup[open]')?.close();`);
  }
  if(out.sourceSha256!==sourceDigest(out.checkout)) out.failures.push('Sources changed during the probe');
}
