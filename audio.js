/**
 * AuraFocus - Audio Engine
 * Procedural ambient sound generator and zen completion bell synthesizer using Web Audio API.
 */

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.chimeGain = null;
    this.isInitialized = false;

    // Active ambient nodes
    this.ambientTracks = {
      rain: { active: false, gainNode: null, sourceNodes: [] },
      ocean: { active: false, gainNode: null, sourceNodes: [] },
      forest: { active: false, gainNode: null, sourceNodes: [] },
      binaural: { active: false, gainNode: null, sourceNodes: [] }
    };
  }

  init() {
    if (this.isInitialized) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.7;

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.5;

      this.chimeGain = this.ctx.createGain();
      this.chimeGain.gain.value = 0.8;

      this.ambientGain.connect(this.masterGain);
      this.chimeGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.isInitialized = true;
    } catch (e) {
      console.warn('AudioEngine: Web Audio API not fully supported', e);
    }
  }

  ensureContext() {
    if (!this.isInitialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMasterVolume(vol) {
    if (!this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime, 0.05);
  }

  setAmbientVolume(vol) {
    if (!this.ambientGain) return;
    this.ambientGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), this.ctx.currentTime, 0.05);
  }

  // --- Zen Singing Bowl / Chime Synthesizer ---
  playCompletionChime(type = 'zen_bowl') {
    this.ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    
    if (type === 'zen_bowl') {
      const baseFreq = 432;
      const harmonics = [
        { mult: 1.0, gain: 0.6, decay: 4.5 },
        { mult: 2.71, gain: 0.25, decay: 3.5 },
        { mult: 5.18, gain: 0.12, decay: 2.5 },
        { mult: 8.2, gain: 0.05, decay: 1.8 }
      ];

      harmonics.forEach(h => {
        const osc = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * h.mult, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * h.mult * 0.998, now + h.decay);

        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(h.gain, now + 0.04);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + h.decay);

        osc.connect(gainNode);
        gainNode.connect(this.chimeGain);

        osc.start(now);
        osc.stop(now + h.decay + 0.1);
      });
    } else if (type === 'gentle_bell') {
      const freqs = [528, 660, 792];
      freqs.forEach((freq, idx) => {
        const startTime = now + idx * 0.15;
        const osc = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);

        gainNode.gain.setValueAtTime(0, startTime);
        gainNode.gain.linearRampToValueAtTime(0.4, startTime + 0.02);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 3.0);

        osc.connect(gainNode);
        gainNode.connect(this.chimeGain);

        osc.start(startTime);
        osc.stop(startTime + 3.1);
      });
    }
  }

  // --- Procedural Noise Buffer Generator ---
  createNoiseBuffer(type = 'pink', durationSec = 5) {
    const bufferSize = this.ctx.sampleRate * durationSec;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        data[i] *= 0.11;
        b6 = white * 0.115926;
      }
    } else if (type === 'brown') {
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + (0.02 * white)) / 1.02;
        lastOut = data[i];
        data[i] *= 3.5;
      }
    } else {
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    return buffer;
  }

  // --- Ambient Sound Controls ---
  toggleAmbientSound(trackName, enable, volume = 0.5) {
    this.ensureContext();
    if (!this.ctx) return;

    const track = this.ambientTracks[trackName];
    if (!track) return;

    if (!enable) {
      if (track.gainNode) {
        track.gainNode.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
        setTimeout(() => {
          track.sourceNodes.forEach(node => {
            try { node.stop(); node.disconnect(); } catch (e) {}
          });
          track.sourceNodes = [];
          track.active = false;
        }, 400);
      }
      return;
    }

    if (track.active) {
      if (track.gainNode) {
        track.gainNode.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.1);
      }
      return;
    }

    track.active = true;
    const trackGain = this.ctx.createGain();
    trackGain.gain.setValueAtTime(0, this.ctx.currentTime);
    trackGain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.5);
    trackGain.connect(this.ambientGain);
    track.gainNode = trackGain;
    track.sourceNodes = [];

    if (trackName === 'rain') {
      const noiseBuffer = this.createNoiseBuffer('pink', 4);
      const noiseSource = this.ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;

      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.2;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 300;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      noiseSource.connect(filter);
      filter.connect(trackGain);

      lfo.start();
      noiseSource.start();
      track.sourceNodes.push(noiseSource, lfo);

    } else if (trackName === 'ocean') {
      const noiseBuffer = this.createNoiseBuffer('brown', 5);
      const noiseSource = this.ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400;

      const swellLfo = this.ctx.createOscillator();
      swellLfo.frequency.value = 0.08;
      const swellGain = this.ctx.createGain();
      swellGain.gain.value = 250;

      swellLfo.connect(swellGain);
      swellGain.connect(filter.frequency);

      noiseSource.connect(filter);
      filter.connect(trackGain);

      swellLfo.start();
      noiseSource.start();
      track.sourceNodes.push(noiseSource, swellLfo);

    } else if (trackName === 'forest') {
      const noiseBuffer = this.createNoiseBuffer('pink', 6);
      const noiseSource = this.ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 800;
      filter.Q.value = 1.2;

      const breezeLfo = this.ctx.createOscillator();
      breezeLfo.frequency.value = 0.15;
      const breezeGain = this.ctx.createGain();
      breezeGain.gain.value = 400;

      breezeLfo.connect(breezeGain);
      breezeGain.connect(filter.frequency);

      noiseSource.connect(filter);
      filter.connect(trackGain);

      breezeLfo.start();
      noiseSource.start();
      track.sourceNodes.push(noiseSource, breezeLfo);

    } else if (trackName === 'binaural') {
      const baseFreq = 210;
      const beatFreq = 10;

      const oscL = this.ctx.createOscillator();
      oscL.type = 'sine';
      oscL.frequency.setValueAtTime(baseFreq, this.ctx.currentTime);

      const oscR = this.ctx.createOscillator();
      oscR.type = 'sine';
      oscR.frequency.setValueAtTime(baseFreq + beatFreq, this.ctx.currentTime);

      const merger = this.ctx.createChannelMerger(2);

      oscL.connect(merger, 0, 0);
      oscR.connect(merger, 0, 1);

      const binauralSubGain = this.ctx.createGain();
      binauralSubGain.gain.value = 0.3;

      merger.connect(binauralSubGain);
      binauralSubGain.connect(trackGain);

      oscL.start();
      oscR.start();
      track.sourceNodes.push(oscL, oscR);
    }
  }

  stopAllAmbient() {
    Object.keys(this.ambientTracks).forEach(trackName => {
      this.toggleAmbientSound(trackName, false);
    });
  }
}

const audioEngine = new AudioEngine();
window.audioEngine = audioEngine;
