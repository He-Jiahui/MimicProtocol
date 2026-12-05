import assert from 'node:assert/strict';
import test from 'node:test';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { castSkill } from '../src/sim/skills.js';
import { generateWorld } from '../src/sim/world.js';
import { HitStop } from '../src/ui/hitstop.js';
import { LiveScores } from '../src/ui/live-scores.js';
import { lensLoad } from '../src/vfx/transport.js';

const dt=1/60, map=generateWorld(192,{annex:true});
map.fillRect(45,60,159,139,0);
for(const [id,classId,slot] of [['barrage','rifleman','channel'],['shearwake','blade','storm']]) {
  for(const mode of ['stationary','moving under HitStop','interrupted','replaced','unbound']) {
    test(`${id}: native ending while ${mode}`,()=>{
      const raid=new Raid({world:map,mode:'sandbox',classId,seed:19}),p=raid.player,live=new LiveScores(),hold=new HitStop();
      Object.assign(p,{x:100,z:100,face:0,crit:0});map.place(p);live.bind(raid);
      const moving=mode==='moving under HitStop', input={mx:moving?1:0,mz:0,aimX:120,aimZ:100};
      if(mode==='unbound') raid.onPresentation(id,p);
      else castSkill(raid,'r',input);
      const action=p[slot], [cast]=live.transport.casts, endDust=cast.score.tracks.filter(t=>t.channel==='dust').at(-1);
      let acc=0, pictures=0;
      for(let tick=1;tick<=350;tick++) {
        if(moving && tick%66===5) hold.fromEvents([{t:'poise'}]);
        acc+=hold.advance(dt);
        while(acc+1e-9>=dt) { stepRaid(raid,dt,input);acc-=dt; }
        if(tick===60 && mode==='interrupted') p[slot]=null;
        if(tick===60 && mode==='replaced') castSkill(raid,'r',input);
        const remaining=!action || p[slot]!==action ? 0 : id==='barrage' ? action.t : action.end-raid.time;
        live.draw({build(){}},{render(){}},raid,input,dt,1,{play(){}});
        const visible=live.transport.casts.includes(cast);
        const closing=visible && cast.state.clips.dust===endDust;
        assert.equal(closing,remaining>0 && remaining*60<=endDust.length+1e-7,`tick ${tick}: ${remaining} s remaining`);
        if(!closing) continue;
        assert.equal(live.transport.poses.get(p)?.animation,cast.state.channels.animation);
        assert.ok(Math.abs(cast.state.channels.animation)>0 && cast.state.channels.dust>0);
        assert.equal(lensLoad(cast.state.channels),0);
        assert.deepEqual([cast.anchor.x,cast.anchor.z],[p.x,p.z]);
        pictures++;
      }
      if(mode==='stationary' || moving) assert.ok(pictures>=endDust.length);
      else assert.equal(pictures,0);
    });
  }
}
