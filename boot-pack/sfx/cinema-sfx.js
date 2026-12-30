/* CinemaSfx — Zero-dependency WebAudio studio mixer with MOSS voice bus & SFX ducking */
(function () {
  'use strict';
  if (window.CinemaSfx) return;

  var ctx = null;
  var masterGain = null;
  var sfxBus = null;
  var voiceBus = null;
  var comp = null;
  var buffers = new Map();
  var pendingLoads = new Map();
  var muted = false;
  var voiceMuted = false;
  var faded = false;

  // Monophonic MOSS voice tracking + smooth cinema ducking
  var activeVoice = null;
  var voiceSeq = 0;

  function ensureCtx() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        try { ctx.resume().catch(function () {}); } catch (e) {}
      }
      return ctx;
    }
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-10, ctx.currentTime);
      comp.knee.setValueAtTime(14, ctx.currentTime);
      comp.ratio.setValueAtTime(3.2, ctx.currentTime);
      comp.attack.setValueAtTime(0.004, ctx.currentTime);
      comp.release.setValueAtTime(0.18, ctx.currentTime);

      sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(1.0, ctx.currentTime);

      voiceBus = ctx.createGain();
      voiceBus.gain.setValueAtTime(1.08, ctx.currentTime);

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.86, ctx.currentTime);

      sfxBus.connect(comp);
      voiceBus.connect(comp);
      comp.connect(masterGain);
      masterGain.connect(ctx.destination);
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function resolveUrl(name) {
    if (/^(https?:|\/|\.\.)/i.test(name)) return name;
    var fname = /\.wav$/i.test(name) ? name : (name + '.wav');
    return '../sfx/' + fname;
  }

  function loadOne(name) {
    if (buffers.has(name)) return Promise.resolve(buffers.get(name));
    if (pendingLoads.has(name)) return pendingLoads.get(name);
    var ac = ensureCtx();
    if (!ac) return Promise.resolve(null);
    var p = fetch(resolveUrl(name), { cache: 'force-cache' })
      .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
      .then(function (arr) { return arr ? ac.decodeAudioData(arr) : null; })
      .then(function (buf) {
        if (buf) buffers.set(name, buf);
        pendingLoads.delete(name);
        return buf;
      })
      .catch(function () {
        pendingLoads.delete(name);
        return null;
      });
    pendingLoads.set(name, p);
    return p;
  }

  function duckSfx(ac, duckLevel, rampSec) {
    if (!ac || !sfxBus || faded) return;
    try {
      var now = ac.currentTime;
      sfxBus.gain.cancelScheduledValues(now);
      sfxBus.gain.setValueAtTime(sfxBus.gain.value, now);
      sfxBus.gain.linearRampToValueAtTime(duckLevel, now + (rampSec || 0.08));
    } catch (e) {}
  }

  function restoreSfx(ac, rampSec) {
    if (!ac || !sfxBus || faded) return;
    try {
      var now = ac.currentTime;
      sfxBus.gain.cancelScheduledValues(now);
      sfxBus.gain.setValueAtTime(sfxBus.gain.value, now);
      sfxBus.gain.linearRampToValueAtTime(1.0, now + (rampSec || 0.34));
    } catch (e) {}
  }

  function fireBuffer(ac, buf, opts) {
    if (!ac || !buf || !sfxBus || muted || faded) return;
    try {
      if (ac.state === 'suspended') ac.resume().catch(function () {});
      var src = ac.createBufferSource();
      src.buffer = buf;
      var rate = opts && Number(opts.rate);
      if (Number.isFinite(rate) && rate > 0.25 && rate <= 4) {
        src.playbackRate.setValueAtTime(rate, ac.currentTime);
      }
      var g = ac.createGain();
      var gainVal = (opts && Number.isFinite(Number(opts.gain))) ? Number(opts.gain) : 0.72;
      g.gain.setValueAtTime(Math.max(0.0001, gainVal), ac.currentTime);

      var panVal = opts && Number(opts.pan);
      if (Number.isFinite(panVal) && Math.abs(panVal) > 0.01 && typeof ac.createStereoPanner === 'function') {
        var panner = ac.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, panVal)), ac.currentTime);
        src.connect(panner);
        panner.connect(g);
      } else {
        src.connect(g);
      }
      g.connect(sfxBus);
      src.start(0);
    } catch (e) {}
  }

  function stopVoice(fadeMs) {
    if (!activeVoice) return;
    var prev = activeVoice;
    activeVoice = null;
    try {
      if (ctx && prev.gain) {
        var dur = Math.max(0.03, (Number(fadeMs) || 65) / 1000);
        var now = ctx.currentTime;
        prev.gain.gain.cancelScheduledValues(now);
        prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), now);
        prev.gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        try { prev.src.stop(now + dur + 0.02); } catch (e) {}
      } else if (prev.src) {
        try { prev.src.stop(); } catch (e) {}
      }
    } catch (e) {}
    if (ctx) restoreSfx(ctx, 0.26);
  }

  function fireVoiceBuffer(ac, buf, opts, mySeq) {
    if (!ac || !buf || !voiceBus || muted || voiceMuted || faded) return 0;
    if (mySeq !== voiceSeq) return 0;
    stopVoice(55);
    try {
      if (ac.state === 'suspended') ac.resume().catch(function () {});
      var src = ac.createBufferSource();
      src.buffer = buf;
      var rate = opts && Number(opts.rate);
      if (Number.isFinite(rate) && rate > 0.5 && rate <= 2.0) {
        src.playbackRate.setValueAtTime(rate, ac.currentTime);
      } else {
        rate = 1.0;
      }
      var g = ac.createGain();
      var gainVal = (opts && Number.isFinite(Number(opts.gain))) ? Number(opts.gain) : 0.96;
      g.gain.setValueAtTime(Math.max(0.0001, gainVal), ac.currentTime);

      src.connect(g);
      g.connect(voiceBus);

      var duck = (opts && Number.isFinite(Number(opts.duck))) ? Number(opts.duck) : 0.72;
      duckSfx(ac, Math.max(0.35, Math.min(1.0, duck)), 0.075);

      var handle = { src: src, gain: g, seq: mySeq };
      activeVoice = handle;

      src.onended = function () {
        if (activeVoice === handle) {
          activeVoice = null;
          restoreSfx(ac, 0.34);
        }
      };

      src.start(0);
      return Math.round((buf.duration / rate) * 1000);
    } catch (e) {
      return 0;
    }
  }

  function preload(names) {
    if (!Array.isArray(names)) return;
    for (var i = 0; i < names.length; i++) {
      loadOne(names[i]);
    }
  }

  function play(name, opts) {
    if (muted || faded || !name) return;
    var ac = ensureCtx();
    if (!ac) return;
    var buf = buffers.get(name);
    if (buf) {
      fireBuffer(ac, buf, opts);
      return;
    }
    var reqAt = performance.now();
    loadOne(name).then(function (decoded) {
      if (!decoded || faded || muted) return;
      if (performance.now() - reqAt > 360) return;
      fireBuffer(ac, decoded, opts);
    });
  }

  function playVoice(name, opts) {
    if (muted || voiceMuted || faded || !name) return Promise.resolve(0);
    var ac = ensureCtx();
    if (!ac) return Promise.resolve(0);
    var mySeq = ++voiceSeq;
    var buf = buffers.get(name);
    if (buf) {
      return Promise.resolve(fireVoiceBuffer(ac, buf, opts, mySeq));
    }
    var reqAt = performance.now();
    return loadOne(name).then(function (decoded) {
      if (!decoded || faded || muted || voiceMuted || mySeq !== voiceSeq) return 0;
      if (performance.now() - reqAt > 1200) return 0;
      return fireVoiceBuffer(ac, decoded, opts, mySeq);
    });
  }

  function fadeOut(ms) {
    if (faded) return;
    faded = true;
    activeVoice = null;
    if (!ctx || !masterGain) return;
    var dur = Math.max(0.06, (Number(ms) || 220) / 1000);
    try {
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), ctx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    } catch (e) {}
    setTimeout(function () {
      try { if (ctx && ctx.state !== 'closed') ctx.close(); } catch (e) {}
      ctx = null;
      masterGain = null;
      sfxBus = null;
      voiceBus = null;
      comp = null;
    }, Math.round(dur * 1000) + 100);
  }

  function unlock() {
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume().catch(function () {}); } catch (e) {}
    }
  }

  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('keydown', unlock, { passive: true });

  window.addEventListener('message', function (ev) {
    var d = ev && ev.data;
    if (d === 'ag-boot:audio-fadeout') {
      fadeOut(540);
    } else if (d && typeof d === 'object' && d.type === 'ag-boot:audio-fadeout') {
      fadeOut(Number(d.ms) || 540);
    } else if (d === 'ag-boot:shutter-open') {
      play('ueg-transition', { gain: 0.34, rate: 1.18 });
    }
  });

  window.CinemaSfx = {
    preload: preload,
    play: play,
    playVoice: playVoice,
    stopVoice: stopVoice,
    fadeOut: fadeOut,
    unlock: unlock,
    setMuted: function (v) { muted = Boolean(v); },
    setVoiceMuted: function (v) { voiceMuted = Boolean(v); if (voiceMuted) stopVoice(60); }
  };
})();
