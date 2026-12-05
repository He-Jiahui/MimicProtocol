// BT3 board and leave. Use --barracks-tree for just these gates on a disposable game.
import assert from 'node:assert/strict';

export async function measureBoard({ cmd, run }) {
  const rows = [], switches = [];
  const settle = `await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));`;
  const view = async (width, height, touch) => {
    await cmd('Emulation.setTouchEmulationEnabled', { enabled: touch });
    await cmd('Emulation.setDeviceMetricsOverride', { width, height, mobile: touch, deviceScaleFactor: 1 });
    await run(`g.input.setTouchMode(${touch}); ${settle}`);
  };
  const click = selector => run(`document.querySelector(${JSON.stringify(selector)}).click(); ${settle}`);
  const key = async (code, key = code) => {
    for (const type of ['keyDown', 'keyUp']) await cmd('Input.dispatchKeyEvent', { type, key, code });
    if (code === 'Escape') await run(`g.menuBack();g.input.endFrame(); ${settle}`);
  };
  const digit = i => key('Digit' + i, String(i));
  const pad = name => run(`const {PAD}=await import('/src/ui/pad.js'); g.padInput({edges:new Set([PAD.${name}]),held:new Set()}); g.menuBack();g.input.endFrame(); ${settle}`);
  const scale = n => run(`g.settings.uiScale=${n}; g.applySettings(); ${settle}`);
  const open = async () => {
    await run(`const {showStation}=await import('/src/ui/hub.js'); const {newProfile}=await import('/src/sim/profile.js');
      const {xpForLevel}=await import('/src/sim/progress.js'); g.profile=newProfile();g.openHub();g.profile.classes.rifleman.xp=xpForLevel(12);g.profile.classes.rifleman.tree={lingeringFire:1};
      g.profile.classes.blade.xp=xpForLevel(8);showStation(g,'barracks');document.querySelector('[data-act=stationPane][data-id=tree]')?.click();`);
    await click('[data-act=barracks]');
  };
  const check = async (expr, msg) => assert.equal(await run(`return (${expr}) ? true : { focus:document.activeElement.outerHTML.slice(0,180), view:g.hubView, tabs:g.barracksTab, card:g.barracksCard }`), true, msg);
  const station = async compact => check(`g.stationPane==='tree' && g.hubView==='station' && document.activeElement.matches('[data-act=barracks]') &&
    (!${compact} || !!document.querySelector('[data-act=stationPane][data-id=tree][aria-pressed=true]'))`, 'Return pane or focus');
  const read = () => run(`return {mode:document.querySelector('.barracks').dataset.treeMode,tab:g.barracksTab.rifleman,
    node:g.barracksCard,rank:g.treeDrafts.rifleman.broadAperture,modal:!!document.querySelector('[data-node-card]:modal'),orientation:g.orientation.visible}`);
  const keeps = async (mode, orientation = false) => {
    const state = await read(); switches.push(state);
    assert.deepEqual(state,{mode,tab:1,node:'broadAperture',rank:1,modal:mode==='pages',orientation});
  };
  const act = name => click(`[data-act="${name}"]`);
  for (const [w,h,touch] of [[1180,820,true],[1280,720,false]]) {
    await view(w,h,touch); await scale(1); await open();
    await check(`document.querySelectorAll('[role=tab]').length===2 && document.activeElement.id==='btTabTree' &&
      document.querySelector('.btDock').textContent.includes('110 health')`, 'Board opening');
    await click('[data-node=broadAperture]'); await act('take');
    const geometry = await run(`const board=document.querySelector('.barracks'), screen=board.parentElement;
      const bounds=el=>{const r=el.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
      return {depth:board.scrollHeight/board.clientHeight,screenDepth:screen.scrollHeight/screen.clientHeight,
        width:board.scrollWidth/board.clientWidth,columns:[...board.querySelectorAll('.btBranch')].map(bounds),dock:bounds(board.querySelector('.btDock')),
        actions:[...board.querySelectorAll('button')].every(el=>{const [l,t,r,b]=bounds(el);return el.contains(document.elementFromPoint((l+r)/2,(t+b)/2));})};`);
    assert.equal(geometry.columns.length,4); let right = 0;
    for(const [l,t,r,b] of [...geometry.columns,geometry.dock]) { assert.ok(l>=right && r<=w && t>=0 && b<=h, `Board column or dock clipped: ${w}x${h} ${JSON.stringify(geometry)}`); right=r; }
    assert.ok(geometry.depth<=1 && geometry.screenDepth<=1 && geometry.width===1 && geometry.actions, `Board depth or hit targets: ${JSON.stringify(geometry)}`);
    rows.push({w,h,touch,...geometry});
    await digit(5); await keeps('board'); // A selected card owns its digits.
    if(touch) {
      await view(568,320,true); await keeps('pages'); await scale(1.25);
      await view(320,568,true); await keeps('pages',true); await view(568,320,true); await keeps('pages');
      await pad('B'); await check(`!g.barracksCard && document.activeElement.dataset.node==='broadAperture'`, 'Pad card return');
      await pad('B'); await check(`document.activeElement.textContent==='LEAVE · DISCARD 1?'`, 'Pad B did not arm');
      const armed = await run(`const b=document.querySelector('.barracks'),back=document.activeElement,r=back.getBoundingClientRect();
        return {depth:b.scrollHeight/b.clientHeight,width:b.scrollWidth/b.clientWidth, labelFits:back.scrollWidth<=back.clientWidth,
          allHit:[...b.querySelectorAll('.btHead button')].every(el=>{const x=el.getBoundingClientRect();return el.contains(document.elementFromPoint(x.x+x.width/2,x.y+x.height/2))})};`);
      assert.deepEqual(armed,{depth:1,width:1,labelFits:true,allHit:true}); rows.at(-1).armedPhone=armed;
      await run(`await new Promise(r=>setTimeout(r,360));`); await pad('B'); await station(true);
    } else {
      await view(860,720,false); await keeps('pages'); await digit(4); await keeps('pages');
      await view(1280,720,false); await keeps('board'); await scale(1.5); await keeps('pages'); await scale(1); await keeps('board');
      await view(900,560,false); await keeps('board');
      await view(900,559,false); await keeps('pages'); await view(899,560,false); await keeps('pages');
      await view(1280,720,false); await keeps('board'); await act('undock');
      for(let i=1;i<=5;i++) { await digit(i); await check(`g.barracksTab.rifleman===${i-1} && ${i===5 ? "document.activeElement.id==='btTab4'" : `document.activeElement.closest('[data-branch]')?.dataset.branch==='${i-1}'`}`, 'Board digit '+i); }
      await view(860,720,false);
      for(let i=1;i<=5;i++) { await digit(i); await check(`document.activeElement.id==='btTab${i-1}'`, 'Page digit '+i); }
      await act('options'); await digit(2); await check(`g.barracksTab.rifleman===4 && !!document.querySelector('dialog:modal')`, 'Options digit leak');
      await click('[data-card-close]'); await run(`g.openSettings();`); await digit(1); await check(`g.barracksTab.rifleman===4 && g.settingsOnly`, 'Settings digit leak');
      await run('g.closeSettings();'); await act('classes'); await click('[data-act=bclass][data-id=blade]');
      for(let i=0;i<2;i++) { await digit(i+1); await click('[data-node]'); await act('take'); await click('[data-card-close]'); }
      await key('Escape'); await check(`document.activeElement.textContent==='LEAVE · DISCARD 3?'`, 'Escape focus or cross-class count');
      await pad('RB'); await check(`document.querySelector('[data-act=back]').textContent==='BACK'`, 'Focus did not disarm');
      await pad('LB'); await check(`document.activeElement.dataset.act==='back'`, 'LB no longer steps back');
      await run(`const b=document.activeElement;b.click();b.click();`); await check(`g.hubView==='barracks' && document.activeElement.matches('.armed')`, 'Rapid clicks discarded');
      await run(`await new Promise(r=>setTimeout(r,360));`); await key('Escape'); await station(false);
      await check(`!Object.keys(g.treeDrafts).length && JSON.stringify(g.profile.classes.rifleman.tree)==='{"lingeringFire":1}' && !Object.keys(g.profile.classes.blade.tree).length`, 'Discard did not leave saved trees intact');
      await act('barracks'); await act('back'); await station(false);
      await run(`g.startRaid();`); await digit(1); await check(`g.input.take('Digit1') && g.state==='raid'`, 'Raid medkit key intercepted');
    }
  }
  const pages = [];
  for (const [width,height] of [[844,390],[740,360],[667,375],[568,320]]) for (const zoom of [1,1.25]) {
    await view(width,height,true); await scale(zoom); await open();
    const depths = await run(`const {walkPage}=await import('/tools/mf9-barracks-check.js');const depths=[];
      for(let i=0;i<5;i++) {document.querySelector('#btTab'+i).click();const root=document.querySelector('.barracks');
        walkPage(g); if(root.dataset.treeMode!=='pages' || root.scrollWidth>root.clientWidth) throw Error('Phone mode or width');
        depths.push(root.scrollHeight/root.clientHeight);} return depths;`);
    assert.deepEqual(depths,[1,1,1,1,1]); pages.push({width,height,zoom,depths});
  }
  return {rows,switches,pages};
}
