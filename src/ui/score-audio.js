// A single quiet, continuous voice follows the foreground envelope. Impact cues
// use AudioSys's ordinary sampled/synth path and distance attenuation.
export class ScoreAudio {
  update(audio, cast, distance=0) {
    const v=cast?.state.channels;
    const level=((v?.rumble||0)+(v?.tailTone||0))/(1+distance*distance/500);
    if (!audio.ctx || audio.ctx.state!=='running') return;
    if (!level && !this.voice) return;
    const ctx=audio.ctx, now=ctx.currentTime;
    if (!this.voice) {
      this.voice=ctx.createOscillator(); this.gain=ctx.createGain(); this.gain.gain.value=0;
      this.voice.connect(this.gain); this.gain.connect(audio.master); this.voice.start();
    }
    this.voice.frequency.setTargetAtTime(46+level*100,now,.015);
    this.gain.gain.setTargetAtTime(level*.22,now,.012);
    if (!level) { this.voice.stop(now+.07); this.voice=null; }
  }
}
