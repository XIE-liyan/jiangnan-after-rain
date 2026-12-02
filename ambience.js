// Ambient sound for the 环河街镇 play test, synthesised with Web Audio (no sound files).
// Beds that follow the weather and place: rain (hiss, body, drops on tiles), thunder, water
// lapping near the canal, wind (stronger high up and in flight), hull gurgle on the boat.
// Creatures by time of day: sparrows and the 布谷 cuckoo by day, crickets and frogs at night.
// Town: the temple bell at dawn and dusk, the night watchman's clapper (打更).
// The player: footsteps (wet in rain), jump, landing, splash, boarding, 橹 creak and strokes,
// swallow wing beats.
const rand = (a, b) => a + Math.random() * (b - a);

export function createAmbience({ waterNear, temple }) {
  let ctx = null, master, bus, verb, meter, muffle, enabled = false;
  const beds = {};
  let white, brown, dropsA, dropsB;
  const next = { bird: 1, cuckoo: 8, cricket: 0, frog: 2, bell: 6, watch: 15 };
  const last = { walk: 0, run: 0, row: 0, events: null, flap: 0 };

  function noise(seconds, colour) {
    const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = b.getChannelData(0);
    let v = 0;
    for (let i = 0; i < d.length; i++) {
      const r = Math.random() * 2 - 1;
      if (colour === 'brown') { v = (v + .02 * r) / 1.02; d[i] = v * 3.5; } else d[i] = r;
    }
    return b;
  }
  // A loop of scattered droplet ticks: rain on tiles and stone.
  function drops(seconds, count) {
    const b = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let k = 0; k < count; k++) {
        const at = Math.floor(Math.random() * (d.length - 2000));
        const f = rand(1800, 5200) / ctx.sampleRate * Math.PI * 2;
        const amp = rand(.15, 1) ** 2;
        const len = Math.floor(rand(150, 700));
        for (let i = 0; i < len; i++) d[at + i] += Math.sin(i * f) * amp * Math.exp(-i / (len * .25)) * .5;
      }
    }
    return b;
  }
  function impulse(seconds, decay) {
    const b = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** decay;
    }
    return b;
  }
  function loop(buffer, chain, rate = 1) {
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true; src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = 0;
    let node = src;
    for (const n of chain) { node.connect(n); node = n; }
    node.connect(g).connect(bus);
    src.start(0, Math.random() * buffer.duration);
    return g;
  }
  const filter = (type, f, q = .7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  function out({ pan = 0, wet = .25, at = null, ref = 8 } = {}) {
    // A one-shot's gain node, routed dry plus a little reverb; placed in 3D when `at` is given.
    const g = ctx.createGain();
    let tail;
    if (at) {
      tail = ctx.createPanner();
      Object.assign(tail, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: ref, rolloffFactor: 1.2, maxDistance: 400 });
      tail.positionX.value = at.x; tail.positionY.value = at.y; tail.positionZ.value = at.z;
    } else { tail = ctx.createStereoPanner(); tail.pan.value = pan; }
    g.connect(tail).connect(bus);
    if (wet > 0) { const s = ctx.createGain(); s.gain.value = wet; tail.connect(s).connect(verb); }
    return g;
  }
  function burst(t, { dur = .06, f = 1500, q = 1, type = 'bandpass', gain = .3, pan = 0, attack = .002, buffer = white, wet = .15, at = null, sweep = null, ref = 8 }) {
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const flt = filter(type, f, q);
    if (sweep) flt.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = out({ pan, wet, at, ref });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    src.connect(flt).connect(g);
    // Loop the noise so a burst longer than the buffer (thunder) never runs out.
    src.loop = true;
    src.start(t, Math.random() * buffer.duration * .9);
    src.stop(t + dur + .05);
  }
  function tone(t, { f, f2 = f, dur = .1, gain = .1, type = 'sine', pan = 0, attack = .005, wet = .3, at = null, vibrato = 0, ref = 8 }) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    if (vibrato) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = vibrato; depth.gain.value = f * .03;
      lfo.connect(depth).connect(o.frequency); lfo.start(t); lfo.stop(t + dur + .05);
    }
    const g = out({ pan, wet, at, ref });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); o.start(t); o.stop(t + dur + .05);
  }

  // ------------------------------------------------------------ creatures and town
  function sparrow(t) {
    const pan = rand(-.9, .9), base = rand(3200, 4600), n = Math.floor(rand(2, 6));
    for (let i = 0; i < n; i++) {
      const s = t + i * rand(.09, .16);
      tone(s, { f: base * rand(.9, 1.1), f2: base * rand(.6, .8), dur: rand(.05, .09), gain: rand(.12, .2), pan, wet: .3 });
    }
  }
  function cuckoo(t) {
    // 布谷: two soft falling notes, far away.
    const pan = rand(-.8, .8);
    for (let k = 0; k < 2; k++) {
      const s = t + k * 1.1;
      tone(s, { f: 680, f2: 650, dur: .32, gain: .14, pan, attack: .04, wet: .5 });
      tone(s + .38, { f: 540, f2: 520, dur: .45, gain: .12, pan, attack: .04, wet: .5 });
    }
  }
  function cricket(t, gain) {
    const pan = rand(-1, 1), f = rand(4200, 5000);
    for (let k = 0; k < 3; k++) tone(t + k * .045, { f, dur: .025, gain: gain * rand(.6, 1), pan, attack: .003, wet: .2 });
  }
  function frog(t, at) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = rand(150, 230);
    const am = ctx.createOscillator(); am.frequency.value = rand(22, 32);
    const amg = ctx.createGain(); amg.gain.value = .5;
    const bp = filter('bandpass', rand(500, 900), 3);
    const g = out({ at, wet: .3 });
    const dur = rand(.18, .35), level = ctx.createGain(); level.gain.value = .5;
    am.connect(amg).connect(level.gain);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.35, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(bp).connect(level).connect(g);
    o.start(t); am.start(t); o.stop(t + dur + .05); am.stop(t + dur + .05);
  }
  function bell(t) {
    // Temple bell: inharmonic partials with a long decay, placed at the temple.
    for (const [ratio, amp, decay] of [[.5, .5, 9], [1, .35, 7], [1.19, .2, 5], [1.56, .14, 4], [2.0, .1, 3], [2.74, .06, 2]]) {
      tone(t, { f: 210 * ratio, dur: decay, gain: amp * 1.1, attack: .01, wet: .5, at: temple, vibrato: .7, ref: 40 });
    }
  }
  function watchman(t, at) {
    // 打更 bamboo clapper: two dry knocks.
    for (const k of [0, .55]) burst(t + k, { dur: .07, f: 1100, q: 6, gain: .6, at, wet: .5, ref: 25 });
  }
  function thunder(t, near) {
    // A close strike cracks first, then rolls; a far one is only the low rumble.
    if (near > .4) burst(t, { dur: .5, f: 3000, type: 'lowpass', q: .5, gain: .9 * near, attack: .003, wet: .5 });
    burst(t + .04, { dur: rand(4, 7), f: 320, type: 'lowpass', q: .3, gain: 1.6, attack: .25, buffer: brown, wet: .7, sweep: 80 });
    burst(t + .3, { dur: rand(2.5, 4), f: 140, type: 'lowpass', q: .3, gain: 1.4, attack: .6, buffer: brown, wet: .6 });
  }

  // ------------------------------------------------------------ the player
  function footstep(t, wet, run) {
    const pan = rand(-.15, .15);
    burst(t, { dur: .06, f: 180, type: 'lowpass', gain: run ? .65 : .45, buffer: brown, pan, wet: .05 });
    burst(t, { dur: run ? .05 : .04, f: rand(1600, 2400), q: 1.2, gain: (run ? .19 : .13) * (1 - wet * .4), pan, wet: .1 });
    if (wet > .1) burst(t + .005, { dur: .12, f: rand(2500, 3500), q: .8, gain: .14 * wet, pan, wet: .1 });
  }
  function creak(t) {
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(rand(70, 90), t); o.frequency.linearRampToValueAtTime(rand(110, 140), t + .25);
    const bp = filter('bandpass', 900, 4), g = out({ wet: .1 });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + .3);
    o.connect(bp).connect(g); o.start(t); o.stop(t + .35);
  }
  const stroke = (t, k) => burst(t, { dur: .5, f: 400, q: .9, gain: .4 * k, attack: .12, wet: .2, sweep: 1200 });
  const splash = (t, k = 1) => { burst(t, { dur: .5, f: 900, q: .6, gain: .8 * k, attack: .01, wet: .3, sweep: 300 }); burst(t + .05, { dur: .8, f: 3000, q: .5, gain: .2 * k, attack: .02, wet: .3 }); };

  function init() {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    muffle = filter('lowpass', 20000, .5);
    master.connect(muffle).connect(comp).connect(ctx.destination);
    meter = ctx.createAnalyser(); meter.fftSize = 2048; comp.connect(meter);
    bus = ctx.createGain(); bus.connect(master);
    verb = ctx.createConvolver(); verb.buffer = impulse(2.2, 3);
    const verbOut = ctx.createGain(); verbOut.gain.value = .5; verb.connect(verbOut).connect(master);
    white = noise(4, 'white'); brown = noise(8, 'brown');
    dropsA = drops(3, 260); dropsB = drops(3.7, 180);
    beds.hiss = loop(white, [filter('highpass', 800), filter('lowpass', 7500)]);
    beds.body = loop(brown, [filter('lowpass', 700)]);
    beds.dropsA = loop(dropsA, [], 1);
    beds.dropsB = loop(dropsB, [filter('lowpass', 3500)], .83);
    beds.water = loop(brown, [filter('lowpass', 380)], .7);
    beds.lap = loop(white, [filter('bandpass', 520, 1.5)], 1);
    beds.wind = loop(white, [filter('bandpass', 380, .6)]);
    beds.hull = loop(brown, [filter('bandpass', 260, 1.2)], 1.3);
    beds.under = loop(brown, [filter('lowpass', 240)], .6);
    beds.bubble = loop(dropsB, [filter('bandpass', 600, 1.5)], .35);
  }

  const set = (g, v, tc = .4) => g.gain.setTargetAtTime(v, ctx.currentTime, tc);
  const crossed = (prev, now, at) => (prev < at && now >= at) || (prev > now && (now >= at || prev < at));

  return {
    get enabled() { return enabled; },
    // Thunder `delay` seconds after a flash; `near` 0 (far) … 1 (overhead).
    thunder(delay, near) { if (ctx && enabled) thunder(ctx.currentTime + delay, near); },
    // RMS of the output and the share of energy above 2 kHz (for tests).
    level() {
      if (!meter) return null;
      const d = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(d);
      const f = new Float32Array(meter.frequencyBinCount); meter.getFloatFrequencyData(f);
      const bin = ctx.sampleRate / meter.fftSize;
      let hi = 0, all = 0;
      f.forEach((db, i) => { const e = 10 ** (db / 10); all += e; if (i * bin > 2000) hi += e; });
      return { rms: Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length), high: all ? hi / all : 0 };
    },
    async setEnabled(on) {
      if (on && !ctx) init();
      if (!ctx) return false;
      await ctx.resume();
      enabled = on;
      master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, .3);
      return enabled;
    },
    // env: { camera, focus (Vector3), sound (player.sound), period, rain (0…1), wet (0…1) }
    update(dt, { camera, focus, sound, period, rain, wet, underwater = false }) {
      if (!ctx || !enabled) return;
      const t = ctx.currentTime;
      // Listener follows the camera.
      const L = ctx.listener, p = camera.position;
      const fwd = camera.getWorldDirection(camera.userData.audioDir ??= p.clone());
      if (L.positionX) {
        L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
        L.forwardX.value = fwd.x; L.forwardY.value = fwd.y; L.forwardZ.value = fwd.z;
        L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
      }
      const height = Math.max(0, p.y - 2);
      const near = waterNear(focus.x, focus.z);           // 0 … 1 share of water around the player
      const day = { dawn: .8, day: 1, dusk: .45, night: 0 }[period];
      const night = { dawn: .1, day: 0, dusk: .6, night: 1 }[period];
      const high = Math.min(1, height / 40);
      // Beds.
      set(beds.hiss, rain * .05);
      set(beds.body, rain * .12);
      set(beds.dropsA, rain * .3 * (1 - high * .6));
      set(beds.dropsB, rain * .2 * (1 - high * .6));
      set(beds.water, (.015 + .07 * near) * (1 - high * .8));
      set(beds.lap, near * .03 * (1 + .6 * Math.sin(t * .9)) * (1 - high));
      const flying = sound.mode === 'fly';
      set(beds.wind, .004 + .025 * high + (flying ? .015 + .05 * Math.min(1, sound.flySpeed / 20) : 0) + rain * .008, .6);
      set(beds.hull, sound.mode === 'boat' ? Math.min(.2, Math.abs(sound.boatSpeed) * .12) : 0, .3);
      // Under water everything above is heard through the water: muffled, plus a low hum and bubbles.
      muffle.frequency.setTargetAtTime(underwater ? 520 : 20000, t, .08);
      set(beds.under, underwater ? .5 : 0, .15);
      set(beds.bubble, sound.mode === 'swim' && !sound.leaping ? .25 + .5 * sound.flyEffort : 0, .2);

      // Creatures: fewer in rain; schedule a little ahead.
      const dry = 1 - rain * .85;
      for (const k of Object.keys(next)) next[k] -= dt;
      if (next.bird <= 0) { next.bird = rand(1.5, 5) / Math.max(.05, day * dry); if (day * dry > .1 && high < .8) sparrow(t + .05); }
      if (next.cuckoo <= 0) { next.cuckoo = rand(25, 60); if ((period === 'dawn' || period === 'day') && rain < .3) cuckoo(t + .05); }
      if (next.cricket <= 0) {
        next.cricket = rand(.08, .3) / Math.max(.05, night * dry);
        if (night * dry > .1) cricket(t + .02, .06 * night * (1 - high * .7));
      }
      if (next.frog <= 0) {
        next.frog = rand(1.5, 5);
        if (night > .5 && near > .05) frog(t + .05, { x: focus.x + rand(-12, 12), y: 0, z: focus.z + rand(-12, 12) });
      }
      if (next.bell <= 0) { next.bell = rand(50, 80); if (period === 'dawn' || period === 'dusk') bell(t + .1); }
      if (next.watch <= 0) {
        next.watch = rand(40, 70);
        if (period === 'night') watchman(t + .1, { x: focus.x + rand(-30, 30), y: 2, z: focus.z + rand(-30, 30) });
      }

      // Player sounds from gait phases (two steps per cycle) and event counters.
      if (sound.mode === 'ground') {
        const running = sound.run > sound.walk;
        const ph = running ? sound.runPhase : sound.walkPhase, prev = running ? last.run : last.walk;
        if ((sound.walk + sound.run) > .5 && (crossed(prev, ph, .02) || crossed(prev, ph, .52))) footstep(t, wet, running);
      }
      last.walk = sound.walkPhase; last.run = sound.runPhase;
      if (sound.mode === 'boat' && sound.row > .5) {
        const k = Math.min(1, .3 + Math.abs(sound.boatSpeed));
        if (crossed(last.row, sound.rowPhase, .1)) creak(t);
        if (crossed(last.row, sound.rowPhase, .45) || crossed(last.row, sound.rowPhase, .95)) stroke(t, k);
      }
      last.row = sound.rowPhase;
      if (flying) {
        last.flap -= dt;
        if (last.flap <= 0) {
          last.flap = .32 - .18 * sound.flyEffort;
          burst(t, { dur: .09, f: 600, type: 'lowpass', gain: .14 + .16 * sound.flyEffort, attack: .02, wet: .05 });
        }
      }
      const e = sound.events, was = last.events;
      if (was) {
        if (e.jump > was.jump) burst(t, { dur: .2, f: 900, q: .6, gain: .18, attack: .05, wet: .05 });
        if (e.land > was.land) { burst(t, { dur: .12, f: 140, type: 'lowpass', gain: 1, buffer: brown, wet: .1 }); if (wet > .1) burst(t, { dur: .25, f: 2800, q: .7, gain: .12 * wet, wet: .1 }); }
        if (e.splash > was.splash) splash(t, 1);
        if (e.dive > was.dive) splash(t, 1.1);
        if (e.leap > was.leap) splash(t, .6);
        if (e.surface > was.surface) splash(t, .5);
        if (e.airJump > was.airJump) burst(t, { dur: .25, f: 1300, q: .5, gain: .22, attack: .03, wet: .1, sweep: 500 });
        if (e.board > was.board) { burst(t, { dur: .08, f: 300, q: 2, gain: .4, wet: .2 }); splash(t + .05, .35); }
      }
      last.events = { ...e };
    },
  };
}
