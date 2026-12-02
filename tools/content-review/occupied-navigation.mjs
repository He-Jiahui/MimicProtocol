// Local ?raid&god tab, CDP_PORT and LAYOUT_TAB. Check the actual HUD after starting the
// maximum range group or Chapter 1's last task: approach, boss, and urgent rush response.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {cmd, ev, close} from './cdp.mjs';

const viewports = [[1280,720,false], [844,390,true], [390,844,true], [568,320,true], [320,568,true]];
async function startFixture(fixture) {
  return ev(`(async()=>{
    const g=__game, fixture=${JSON.stringify(fixture)};
    if(fixture==='range') {
      const {PracticeSession,RANGE_CAP}=await import('/src/sim/practice.js');
      g.range=new PracticeSession(); g.state='range';
      g.begin(g.range.build(g.annex,{...g.range.setup,count:RANGE_CAP}),g.annex);
      g.raid.player.x+=10; // Move clear of the chest, so its contextual prompt does not hide telemetry.
    } else {
      g.profile.tutorial.done=g.profile.tutorial.annex=true;
      g.profile.chapter={step:9,mode:'mainline',facts:{carrier:'arcade',supply:'arcade',breach:true}};
      g.startRaid();
    }
    g.raid.meter.record(1,'dealt','Suppressive Fire',128); g.raid.time=3; g.tick(performance.now());
    if(fixture==='boss' || fixture==='rush') {
      const {startBoss}=await import('/src/sim/boss.js'); startBoss(g.raid);
      if(!g.raid.boss?.unfinished) throw Error('Expected unfinished Matron');
      if(fixture==='rush') g.raid.boss.rush={}; // Exercise HUD priority; this is not a fight replay.
    }
  })()`);
}
async function capture(fixture,w,h,touch,scale) {
  await cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
  const selector=fixture==='range'?'#rangeTargets':fixture==='approach'?'#lessonCard':'#bossBar';
  const r=await ev(`(async()=>{
    const g=__game; g.input.setTouchMode(${touch}); g.settings.uiScale=${scale}; g.settings.damageMeter=true;
    g.applySettings(); g.hud.update(g.raid,g.scene,0,g.input); g.meterView.draw(true);
    const field=measure(), el=document.querySelector(${JSON.stringify(selector)}), b=g.raid.boss;
    const {pauseBriefHTML}=await import('/src/ui/mode-panels.js');
    return {...field,active:el.checkVisibility(),content:el.innerText,contentOverflow:el.scrollWidth-el.clientWidth,
      plates:document.querySelectorAll('#rangeTargets .plates i').length,
      bossPause:b?.active?pauseBriefHTML(g.hud.layout,g.raid,${touch}):null,
      wide:field.rects.filter(b=>b.right>.3*field.w&&b.left<.7*field.w&&b.bottom>.3*field.h&&b.top<.7*field.h).map(b=>b.id)};
  })()`);
  return {fixture,...r};
}
function check(r) {
  const tag=`${r.fixture} ${r.w}×${r.h} @ ${r.scale}`;
  assert.equal(r.mode,r.fixture==='range'?'range':'mainline',tag);
  assert.ok(r.active && r.rects.some(b=>b.id==='meterLive'),tag);
  if(r.fixture==='range') { assert.match(r.content,/8\/8/,tag); assert.equal(r.plates,8,tag); }
  else if(r.fixture==='approach') assert.match(r.content,/Matron/,tag);
  else {
    assert.match(r.content,/PHASE 1/,tag);
    assert.match(r.bossPause,/Matron of Hollows · PHASE 1/i,tag);
    assert.match(r.bossPause,r.fixture==='rush'?/step out of the amber lane/:/break Bridle Eggs/,tag);
    if(r.fixture==='rush') assert.match(r.content,r.touch?/Dodge/:/step out of the amber lane/,tag);
  }
  for (const id of ['hpOrb','ultOrb']) {
    const bar=r.rects.find(b=>b.id===id); assert.ok(bar && bar.right-bar.left>=80,`${tag}: ${id} collapsed`);
  }
  assert.ok(r.coverage<=25&&r.centerPx2===0&&!r.wide.length&&!r.collisions.length&&!r.offscreen.length&&
    r.contentOverflow<=1&&r.targets.every(t=>t.hit), `${tag}: ${r.coverage}%, overflow ${r.contentOverflow}`);
}
try {
  await ev(`(async()=>{__game.frame=()=>{}; window.measure=(await import('/tools/layout-probe.js')).measureField})()`);
  const rows=[];
  for (const fixture of ['range','approach','boss','rush']) {
    await startFixture(fixture);
    for (const [w,h,touch] of viewports) for(const scale of [1,1.5]) rows.push(await capture(fixture,w,h,touch,scale));
  }
  await writeFile(process.argv[2],JSON.stringify(rows)+'\n'); rows.forEach(check);
  console.log(`${rows.length} states passed, ${Math.min(...rows.map(r=>r.coverage))}–${Math.max(...rows.map(r=>r.coverage))}%`);
} finally { close(); }
