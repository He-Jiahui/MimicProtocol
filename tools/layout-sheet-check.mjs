// CDP_PORT and LAYOUT_TAB must name a disposable localhost /?raid&god&seed=12 game.
// Prints JSON even on a failed geometry gate. See tools/layout-check-client.mjs.
import assert from 'node:assert/strict';
import { cmd, run, close } from './layout-check-client.mjs';
const viewports = [[844,390],[667,375],[740,360],[568,320],[1180,820],[1024,768],[390,844]];
const scales = [1,1.25], locales = ['en','zh-CN'];
const trials = [], legacy = [], ceilings = [];
const stations = ['barracks','armory','lab','quartermaster','elevator','liaison','dispatch'];
const requiredSheets = ['pause','pause:Guide','pause:SETTINGS','pause:GRAPHICS','pause:COMBAT',
  'map','map:legend','map:quests','bag','bag:selected','offer','stall','stall:confirm','range-setup','range:journal','bestiary',
  ...stations.flatMap(id=>['station:'+id,'walk-up:'+id]), 'quartermaster:selected','quartermaster:sale',
  'lift-step:loadout','lift-step:missions','lift-step:summary','lift-back','title','title:recovery','debrief',
  'barracks-tree','cutscene-skip','prologue-card','end-card','chapter-card','ward-return','lift-choice','lift-confirm'];
// Count the active scroll owner, even when the surrounding sheet fits the viewport.
// Guide is a reader. Its controls and Resume still go through the usual hit tests.
const phoneDepthLimit = {
  pause: 1.25, 'pause:SETTINGS': 1.25, 'pause:COMBAT': 1.25, 'pause:GRAPHICS': 1.5,
  map: 1.5, 'map:legend': 1.5, 'map:quests': 1.5, stall: 1.25, 'stall:confirm': 1.25,
};
const pairs = {
  'pause:SETTINGS':['label.language span','#language'], bag:['.bagMain','.bagSide'], offer:['.card[data-i="0"]','.card[data-i="1"]'],
  'station:barracks':['.stCol:first-child','.stCol:nth-child(2)'], 'station:armory':['.gearShelf','.gearShelf + .stCol'],
  'station:lab':['.stCol:first-child','.stCol:nth-child(2)'], 'station:quartermaster':['.qmBrowse','.stashDetail'], 'quartermaster:selected':['.qmBrowse','.stashDetail'],
  'station:liaison':['.stCol:first-child','.stCol:nth-child(2)'], 'station:dispatch':['.stCol:has(.histList)','.stCol:has(.histList) + .stCol'],
};
const insets = {left:22,right:28,top:12,bottom:18};
async function setView(width,height,touch,scale) {
  await cmd('Emulation.setTouchEmulationEnabled',{enabled:touch});
  await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch});
  await run(`g.input.setTouchMode(${touch}); g.settings.uiScale=${scale}; g.applySettings(); await settle();`);
}
try {
  const deadline = Date.now()+90000;
  while (!(await run('return !!window.__game?.raid'))) {
    if (Date.now()>deadline) throw Error('Expected an active raid');
    await new Promise(r=>setTimeout(r,300));
  }
  await run(`window.g=__game; g.frame=()=>{}; g.settings.damageMeter=true; g.applySettings();
    g.raid.meter.record(g.raid.time,'dealt','Suppressive Fire',256);
    window.settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    window.probe=await import('/tools/layout-sheet-probe.js');
    window.clerk=await import('/src/sim/clerk.js');
    window.hub=await import('/src/ui/hub.js');`);
  // Keep the original containment, localization and meter checks, including the
  // narrow mouse fallback. MC1 owns touch portrait: do not reach behind its gate.
  for (const locale of locales) {
    await run(`const s=document.querySelector('#language');s.value=${JSON.stringify(locale)};s.dispatchEvent(new Event('change'));`);
    for (const [w,h,touch] of [[1280,720,false],[844,390,true],[320,568,false]]) for (const z of [1,1.5]) {
      await setView(w,h,touch,z);
      const samples = await run(`g.setPaused(true); return probe.measurePausePanes();`);
      legacy.push({locale,w,h,touch,z,samples,gateOpen:await run(`return document.querySelector('#orientationGate').open;`)});
    }
  }
  await cmd('Emulation.setSafeAreaInsetsOverride',{insets});
  const safeRect = ([w,h]) => [insets.left,insets.top,w-insets.right,h-insets.bottom];
  for (const locale of locales) {
    await run(`const s=document.querySelector('#language');s.value=${JSON.stringify(locale)};s.dispatchEvent(new Event('change'));`);
    for (const [w,h] of viewports) for (const scale of scales) {
      await setView(w,h,true,scale);
      const compact=h<=500 && w>h;
      const row = {locale,w,h,scale,sheets:[]}; trials.push(row);
      if (h>w) {
        row.gate=await run(`const el=document.querySelector('#orientationGate');const b=el.getBoundingClientRect();
          return {open:el.open, paused:g.paused, box:[b.left,b.top,b.right,b.bottom], ownsCenter:el.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)),
            sample:probe.measureSheet(el,[0,0,innerWidth,innerHeight])};`);
        continue;
      }
      const sample = async (name,open,selector,pins=[]) => {
        const stats=await run(`${open}
          const root=document.querySelector(${JSON.stringify(selector)}); if(!root) throw Error(${JSON.stringify('Missing '+name)});
          await Promise.allSettled(root.getAnimations({subtree:true}).filter(a=>Number.isFinite(a.effect.getComputedTiming().endTime)).map(a=>a.finished));
          ${['map','map:quests'].includes(name) ? `await settle();const canvas=document.querySelector('#bigMap'), bounds=canvas.getBoundingClientRect();
          canvas.dispatchEvent(new PointerEvent('pointerdown',{isPrimary:true,pointerType:'touch',button:0,clientX:bounds.left+bounds.width*.45,clientY:bounds.top+bounds.height*.45}));
          if (!document.querySelector('#mapTip').textContent.trim()) throw Error('Map press did not describe the spot');` : ''}
          const safe=${JSON.stringify(safeRect([w,h]))}, stats=probe.measureSheet(root,safe);
          const limit=${JSON.stringify(h <= 500 ? phoneDepthLimit[name] ?? null : null)};
          if (limit) {
            const owners=[root,...root.querySelectorAll('*')].filter(el=>el.clientHeight && el.checkVisibility()
              && ['auto','scroll'].includes(getComputedStyle(el).overflowY) && el.scrollHeight>el.clientHeight+1);
            stats.depth=Math.max(1,...owners.map(el=>el.scrollHeight/el.clientHeight));
            if (stats.depth>limit) stats.failures.depth={actual:stats.depth,limit};
          }
          const text=${JSON.stringify({'stall:confirm':'.sConfirm > :first-child, .sPhoneCard > b','lift-confirm':'.liftAsk','quartermaster:sale':'#offerPrice'}[name] || null)};
          if (text) {const lines=probe.unreadableLines(root,text);if(lines.length) stats.failures.coveredLines=lines;}
          const primary=${JSON.stringify(pins)};
          return {...stats,primary,pins:probe.measurePinned(root,safe,primary)};`);
        const compactPair = compact && name.startsWith('station:') && !['station:lab','station:elevator'].includes(name);
        const pairSelectors=compactPair?['.stationPanes','.stationList']:compact && name==='quartermaster:selected'?null:pairs[name];
        if (pairSelectors) {
          const pair=await run(`const root=document.querySelector(${JSON.stringify(selector)}),nodes=${JSON.stringify(pairSelectors)}.map(sel=>root.querySelector(sel));
            return nodes.every(Boolean) && probe.beside(...nodes.map(el=>el.getBoundingClientRect()));`);
          if (!pair) stats.failures.columns=pairSelectors;
        }
        row.sheets.push({name,...stats});
        if(Object.keys(stats.failures).length || Object.keys(stats.pins).length) console.error(JSON.stringify({locale,w,h,scale,name,failures:stats.failures,pins:stats.pins}));
      };
      await run(`if(g.state!=='raid')g.startRaid(); g.setPaused(true); document.querySelectorAll('#pause details').forEach(d=>d.open=false);`);
      await sample('pause','','#pause .modalBox',['#resumeBtn']);
      for (const pane of ['Guide','SETTINGS','GRAPHICS','COMBAT']) {
        await sample('pause:'+pane,`const d=document.querySelector('#pause [data-i18n="${pane}"]').closest('details');d.open=true;
          if(${pane==='Guide'})document.querySelector('#touchSkills').open=true;`, '#pause .modalBox',['#resumeBtn']);
      }
      await sample('map',`g.setPaused(false);g.toggleMap();g.tick(performance.now()); document.querySelector('#mapToolsTab')?.click();document.querySelector('#legendTitle').parentElement.open=false;`, '#mapModal .modalBox',['#closeMap','#mapTip']);
      if (h <= 500) {
        // The strip may abbreviate the marker. The reader must preserve its exact text.
        await run(`const read=document.querySelector('#mapReadTip'), tip=document.querySelector('#mapTip').textContent;
          if (!read.checkVisibility() || !tip) throw Error('Missing map inspection control or text');
          const rail=document.querySelector('.mapWork').getBoundingClientRect();
          if ([read, document.querySelector('#mapTip')].some(el=>el.getBoundingClientRect().right>rail.left+1))
            throw Error('Map caption covers the side pane');
          read.click(); const card=document.querySelector('#mapNotice');
          if (!card.matches(':modal') || !document.querySelector('#mapNoticeBody').textContent.startsWith(tip))
            throw Error('Lost the inspected marker: '+JSON.stringify({tip,body:card.textContent,open:card.open}));
          card.querySelector('button').click(); if (card.open) throw Error('Could not return to the map');`);
      }
      await sample('map:legend',`document.querySelector('#legendTitle').parentElement.open=true;`, '#mapModal .modalBox',['#closeMap']);
      await run(`document.querySelector('#legendTitle').parentElement.open=false;`);
      const questTab=await run(`return document.querySelector('#mapQuestsTab[aria-controls]')?.id || null;`);
      row.questTab=!!questTab;
      if (questTab) {
        await sample('map:quests',`document.getElementById(${JSON.stringify(questTab)}).click();`, '#mapModal .modalBox',['#closeMap','#mapTip']);
        row.mapSplit=await run(`const view=document.querySelector('#mapViewport'), a=view.getBoundingClientRect(), b=document.querySelector('#mapQuestPane').getBoundingClientRect(),
            rail=document.querySelector('.mapWork'), canvas=document.querySelector('#bigMap'), q=document.querySelector('#mapQuestsTab');
          const y=rail.scrollTop;rail.scrollTop=rail.scrollHeight;
          const c=canvas.getBoundingClientRect(), hit=document.elementFromPoint((c.left+c.right)/2,(c.top+c.bottom)/2);
          const quests=q.checked && !document.querySelector('#mapFilters').checkVisibility();
          document.querySelector('#mapToolsTab').click();rail.scrollTop=y;
          const tools=!q.checked && document.querySelector('#mapFilters').checkVisibility() && !document.querySelector('#mapQuestPane').checkVisibility();
          return {sideBySide:b.width>0 && a.right<=b.left+1, mapHeight:a.height, railHeight:rail.getBoundingClientRect().height,
            canvasHit:hit===canvas, tabs:quests && tools};`);
      }
      await sample('bag',`g.toggleMap();g.toggleBag();g.tick(performance.now());`, '#invModal .modalBox',['#closeInv']);
      await sample('bag:selected', `const r=g.raid,item=r.resource('sample');
        if (!r.addInv(item)) throw Error('Expected room for one sample');
        r.dropPickup('sample',r.player.x,r.player.z,{item:r.resource('sample')});
        g.hud.bag.render(); document.querySelector('.packGrid .piece[data-uid="'+item.uid+'"]').click();`, '#invModal .modalBox',['#closeInv']);
      assert.ok(row.sheets.at(-1).placementCount>0, 'Expected empty placement targets beside the selected sample');
      await sample('offer', `g.toggleBag(); const c=n=>({name:'Long offered accessory '+n,desc:'A sentence of rules text that a player must read before choosing; it names a trigger, an effect and a duration in seconds.',tag:'Enhanced · Lv 1 → 2',col:'#8fe9ff',glyph:'◆'});
        g.raid.offerChoice('Choose one: three offered pieces',['a','b','c'],()=>{},{a:c(1),b:c(2),c:c(3)});g.tick(performance.now());`, '#choice .modalBox');
      await sample('stall', `g.raid.choice=null;g.hud.closeModals?.();g.tick(performance.now());const r=g.raid,C=clerk.initClerk(r,true),site=clerk.clerkPool(r)[0];
        Object.assign(r.player,{x:site.x,z:site.z}); r.zone=1; r.bannerAt=-Infinity; C.dueAt=r.time;
        clerk.updateClerk(r,1/60,g.input.sim); if(!C.cur)throw Error('Missing clerk: '+C.why);
        Object.assign(r.player,{x:C.cur.x+1.2,z:C.cur.z}); clerk.openStall(r,C.cur);g.hud.update(r,g.scene,0,g.input);`, '#stall',['.sX[data-stall=close]']);
      // A few exposed pixels can pass a point-hit test while leaving no room
      // for a whole target. Measure the free row when the last offer is in view.
      row.sheets.at(-1).freeRow = await run(`const box=document.querySelector('#stall'), saved=box.scrollTop;
        box.scrollTop=box.scrollHeight; const header=box.querySelector('.sTop').getBoundingClientRect();
        const b=box.getBoundingClientRect(), z=box.currentCSSZoom, top=b.top+box.clientTop*z;
        const free=top+box.clientHeight*z-Math.max(top,header.bottom); box.scrollTop=saved; return free;`);
      await sample('stall:confirm',`g.raid.player.credits=999;g.hud.stallAct('pick:med');g.hud.update(g.raid,g.scene,0,g.input);`, '#stall',['.sX[data-stall=close]','[data-stall=confirm]','[data-stall=back]']);
      await run(`clerk.closeStall(g.raid);g.openHub();`);
      await sample('range-setup','g.configureRange();','#rangeSetup[open]',['[data-back]','button[type=submit]']);
      await sample('range:journal',`document.querySelector('[data-field=page][value=journal]').click();if(document.querySelector('[data-panel=journal]').hidden) throw Error('Expected journal');`, '#rangeSetup[open]',['[data-back]','button[type=submit]']);
      await run(`document.querySelector('#rangeSetup').close();`);
      await sample('bestiary','g.openBestiary();','#rangeSetup[open]',['[data-back]']);
      await run(`document.querySelector('#rangeSetup').close();`);
      for (const id of stations) {
        await sample('station:'+id,`hub.showStation(g,${JSON.stringify(id)});`, `.stationBox[data-station="${id}"]`,id==='elevator' ? ['[data-act=leave]','[data-act=deploy]'] : ['[data-act=leave]']);
        if (id==='quartermaster') {
          await sample('quartermaster:selected',`const {rollGear}=await import('/src/sim/loot.js'),{Rng}=await import('/src/core/rng.js');
            const item=rollGear(new Rng(121),{slot:'body',rarity:2});g.profile.stash.unshift(item);hub.showStation(g,'quartermaster');
            const trigger=document.querySelector('[data-act=select][data-uid="'+item.uid+'"]');trigger.focus({preventScroll:true});trigger.click();`,
            compact?'.sheetCard:modal:has([data-act=sell])':'.stationBox:has(.stashDetail [data-act=sell])',compact?['[data-card-close]','[data-act=sell]']:['[data-act=leave]']);
          await sample('quartermaster:sale',`const sell=document.querySelector('${compact?'.sheetCard:modal':'.stashDetail'} [data-act=sell]');sell.focus({preventScroll:true});sell.click();`,
            '.saleOffer:modal',['[data-act=cancelOffer]','[data-act=acceptOffer]']);
          await run(`document.querySelector('[data-act=cancelOffer]').click();if(document.querySelector('.saleOffer:modal') || document.activeElement.dataset.act!=='sell')throw Error('Sale did not return to its quote trigger');
            if(${compact}) {const card=document.querySelector('.sheetCard:modal'); const closed=new Promise(r=>card.addEventListener('close',r,{once:true}));card.querySelector('[data-card-close]').click();await closed;
              if(document.activeElement.dataset.uid!==g.hubSel || document.activeElement.dataset.act!=='select')throw Error('Item detail did not return to its row');}`);
        }
        if (id==='elevator') for (const step of ['loadout','missions','summary']) {
          await sample('lift-step:'+step,`document.querySelector('${compact?`.liftSteps [data-id=${step}]`:'.liftNav .primary'}').click();if(!document.querySelector('.liftSteps [data-id="${step}"][aria-selected=true]'))throw Error('Wrong step');`, '.stationBox',['[data-act=leave]','[data-act=deploy]']);
        }
        if(id==='elevator') await sample('lift-back',`document.querySelector('${compact?'.liftSteps':'.liftNav'} [data-id=missions]').click();if(!document.querySelector('.liftSteps [data-id=missions][aria-selected=true]'))throw Error('Expected previous step');`,'.stationBox',['[data-act=leave]','[data-act=deploy]']);
        await run('hub.closeStation(g);');
      }
      await sample('title',"g.toTitle();document.querySelector('.titleBrief').open=true;",'#screen > .title',['[data-act=deploy]']);
      if(scale===1.25) {
        await setView(w,h,true,1.5);
        await sample('title:150%','','#screen > .title',['[data-act=deploy]']);
        await setView(w,h,true,scale);
      }
      await sample('debrief', `g.startRaid({explore:true});g.raid.finish("extracted");g.endRaid();document.querySelectorAll('.debrief details').forEach(d=>d.open=true);`, '.debrief .modalBox',['[data-act=hub]','[data-act=explore]']);
      // Drive the seven station entrances through world interaction as well as the direct fixtures.
      await run(`const {newProfile}=await import('/src/sim/profile.js');g.profile=newProfile();g.openHub();`);
      for (const id of ['liaison','dispatch','armory','lab','quartermaster','elevator','barracks']) {
        await sample('walk-up:'+id,`const {stations,gate}=g.hubWorld.hubData, poi='${id}'==='elevator' ? gate : stations.find(p=>p.station==='${id}');
          Object.assign(g.raid.player,{x:poi.x,z:poi.z});const offer=g.raid.findInteract();if(offer?.poi!==poi)throw Error('Wrong station');
          g.raid.completeInteract(offer);g.tick(performance.now());`,`.stationBox[data-station="${id}"]`,['[data-act=leave]']);
        if (id!=='barracks') await run(`document.querySelector('[data-act=leave]').click();`);
      }
      await sample('barracks-tree',`if (${compact}) document.querySelector('[data-act=stationPane][data-id=tree]').click();document.querySelector('[data-act=barracks]').click();`,'#screen .barracks',['[data-act=back]','[role=tab][aria-selected=true]','[data-node]']);
      await sample('cutscene-skip',`g.startPrologue({stage:'P-C1',replay:true});g.tick(performance.now());g.cutscene.update(2.2);g.tick(performance.now());`,'#skipPlate');
      await sample('prologue-card',`g.startPrologue({stage:'P-T1',replay:true});g.tick(performance.now());`,'#lessonCard:has(.frameTitle)');
      await sample('end-card',`g.completePrologue();`,'#screen .endCard');
      await run(`const card=document.querySelector('.endCard'),r=card.querySelector('.plate').getBoundingClientRect(),hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
        if(!card.contains(hit))throw Error('End card is covered');
        for(const type of ['pointerdown','pointerup'])hit.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:'touch'}));
        if(g.endCard?.open)throw Error('Fresh press did not dismiss end card');`);
      await sample('chapter-card',`const {chooseChapterMode}=await import('/src/sim/chapter-track.js');chooseChapterMode(g.profile,'mainline');g.startRaid();g.tick(performance.now());`,'#lessonCard:has([data-field-task])');
      await sample('ward-return',`g.state='debrief';g.backdrop();g.profile.chapter={step:5,mode:'mainline',facts:{carrier:'arcade',dropWindow:{retry:15}}};
        hub.showDebrief(g,{mode:'chapter',outcome:'extracted',tier:1,classId:g.profile.classId,value:100,cashGain:9,kept:2,assessed:30,collected:9});document.querySelector('.wardNotes').open=true;`,'.wardReturn .modalBox',['[data-act=hub]','[data-act=explore]']);
      await sample('lift-choice',`g.profile.pendingLift={drone:'courier',cargo:[{uid:'probe',kind:'loot',name:'Power Cell',value:45}]};g.liftSel=[];g.liftAsk=null;g.openHub();`,'#screen [aria-labelledby=liftTitle]',['[data-act=confirm]']);
      await sample('lift-confirm',`document.querySelector('[data-act=confirm]').click();`,'#screen [aria-labelledby=liftTitle]:has(.liftAsk)',['[data-act=confirm]']);
      await sample('title:recovery',`g.toTitle();document.querySelector('.titleBrief').open=true;`, '#screen > .title',['[data-act=hub]']);
      await run(`g.profile.pendingLift=null;`);
      await run(`g.startRaid({explore:true});`);
    }
  }
  for (const [h,touch] of [[429,true],[430,true],[429,false]]) {
    await setView(844,h,touch,1.5);
    ceilings.push({h,touch,...await run(`g.setPaused(true);return {requested:g.settings.uiScale,effective:document.querySelector('#pause .modalBox').currentCSSZoom};`)});
  }
  await setView(568,320,true,.75);
  const lowScale=[];
  for (const pane of ['Guide','GRAPHICS']) {
    const s=await run(`g.setPaused(true); document.querySelector('#pause [data-i18n="${pane}"]').closest('details').open=true;
      if (${pane==='Guide'}) document.querySelector('#touchSkills').open=true;
      return probe.measureSheet(document.querySelector('#pause .modalBox'),${JSON.stringify(safeRect([568,320]))});`);
    lowScale.push({pane,...s});
  }
  console.log(JSON.stringify({insets,legacy,trials,ceilings,lowScale}));
  const failures = [];
  for(const {locale,w,h,touch,z,gateOpen,samples} of legacy) for(const p of samples)
    if (gateOpen || !p.controls || p.outside.length || p.meterNameCollides || p.overflow>1) failures.push({locale,w,h,touch,z,p});
  for(const {locale,w,h,scale,sheets,gate,questTab,mapSplit} of trials) {
    if (h>w) {
      if (!gate.open || !gate.paused || !gate.ownsCenter || gate.box.join()!==[0,0,w,h].join() || Object.keys(gate.sample.failures).length) failures.push({locale,w,h,scale,gate});
    } else {
      assert.deepEqual(sheets.map(s=>s.name).sort(),[...requiredSheets,...(scale===1.25?['title:150%']:[])].sort());
      if (!questTab || !mapSplit?.sideBySide || !mapSplit.canvasHit || !mapSplit.tabs || mapSplit.mapHeight < mapSplit.railHeight-1)
        failures.push({locale,w,h,scale,questTab,mapSplit});
      const stall=sheets.find(s=>s.name==='stall');
      if (stall.freeRow<44) failures.push({locale,w,h,scale,stallFreeRow:stall.freeRow});
      for (const s of sheets) if ((!s.controlCount && !['end-card','prologue-card','chapter-card'].includes(s.name)) || Object.keys(s.failures).length || Object.keys(s.pins).length) failures.push({locale,w,h,scale,name:s.name,issues:Object.keys(s.failures),pins:Object.keys(s.pins)});
    }
  }
  for(const c of ceilings) if(c.requested!==1.5 || c.effective!==(c.touch&&c.h<430 ? 1.25 : 1.5)) failures.push(c);
  for (const s of lowScale) if (!s.controlCount || Object.keys(s.failures).length) failures.push({lowScale:s});
  assert.equal(failures.length,0,JSON.stringify(failures.slice(0,4)));
} finally { close(); }
