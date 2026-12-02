export function riverAudio() {
  let context;
  let master;
  let rain;
  let water;
  let stall;
  let oar;
  let enabled = false;

  function layer(kind, frequency) {
    const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const data = buffer.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < data.length; i++) {
      const random = Math.random() * 2 - 1;
      smooth = .82 * smooth + .18 * random;
      data[i] = kind === 'highpass' ? random : smooth;
    }
    const player = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    gain.gain.value = 0;
    player.buffer = buffer;
    player.loop = true;
    filter.type = kind;
    filter.frequency.value = frequency;
    filter.Q.value = .62;
    player.connect(filter).connect(gain).connect(master);
    player.start();
    return gain;
  }
  return {
    get enabled() { return enabled; },
    async toggle() {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0;
        master.connect(context.destination);
        rain = layer('highpass', 1170);
        water = layer('lowpass', 620);
        stall = layer('bandpass', 440);
        oar = layer('bandpass', 380);
      }
      await context.resume();
      enabled = !enabled;
      master.gain.setTargetAtTime(enabled ? .39 : 0, context.currentTime, .20);
      return enabled;
    },
    update(state, position, moving, seconds) {
      if (!enabled) return;
      const y = position.y;
      const nearTea = Math.max(0, 1 - Math.hypot(position.x + 6.1, position.z - 4.52) / 8);
      const byWater = Math.max(0, 1 - (Math.max(0,y-1.1) / 10));
      const now = context.currentTime;
      rain.gain.setTargetAtTime(state.rain * (.29 - nearTea * .075), now, .32);
      water.gain.setTargetAtTime(.055 + .22 * byWater * (1 + .10 * Math.sin(seconds * 1.4)), now, .32);
      stall.gain.setTargetAtTime(.12 * nearTea * (.75 + .25 * Math.sin(seconds * 7.8)), now, .23);
      oar.gain.setTargetAtTime(moving ? .18 * Math.max(0, Math.sin(seconds * 4.3)) ** 3 : 0, now, .085);
    },
    splash() {
      if (!enabled) return;
      const length = Math.round(context.sampleRate * .19);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i=0; i<length; i++) data[i] = (Math.random()*2-1) * (1-i/length)**2;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = buffer;
      filter.type = 'bandpass';
      filter.frequency.value = 780;
      gain.gain.value = .19;
      source.connect(filter).connect(gain).connect(master);
      source.start();
    },
  };
}
