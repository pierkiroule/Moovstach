import {bandLevels, levelFromWaveform, smoothLevel} from './reactivity.js';

// One analyser feeds both the artistic reaction and the video recorder.
// The microphone never reaches the speakers: it only feeds analysis and the
// recording bus, which avoids feedback on a phone.
export class AudioEngine {
  #context = null; #analyser = null; #master = null; #recordBus = null;
  #source = null; #buffer = null; #stream = null;
  #wave = null; #spectrum = null; #level = 0;
  #trackName = null;

  get ready() { return !!this.#buffer || !!this.#stream; }
  get trackName() { return this.#trackName; }
  get durationMs() { return this.#buffer ? this.#buffer.duration * 1000 : 0; }
  get recordingStream() { return this.#recordBus?.stream ?? null; }

  async #ensure() {
    if (!this.#context) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (!Context) throw new Error('Le son n’est pas pris en charge par ce navigateur.');
      this.#context = new Context();
      this.#analyser = this.#context.createAnalyser();
      this.#analyser.fftSize = 1024;
      this.#analyser.smoothingTimeConstant = .6;
      this.#master = this.#context.createGain();
      this.#recordBus = this.#context.createMediaStreamDestination();
      this.#master.gain.value = .8;
      this.#master.connect(this.#context.destination);
      this.#master.connect(this.#analyser);
      this.#master.connect(this.#recordBus);
      this.#wave = new Uint8Array(this.#analyser.fftSize);
      this.#spectrum = new Float32Array(this.#analyser.frequencyBinCount);
    }
    if (this.#context.state === 'suspended') await this.#context.resume();
    return this.#context;
  }

  #stopSource() {
    try { this.#source?.stop?.(); } catch {}
    try { this.#source?.disconnect?.(); } catch {}
    this.#source = null;
  }

  async loadFile(file,{autoplay=true}={}) {
    const context = await this.#ensure();
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    this.#stopMic();
    this.#buffer = buffer;
    this.#trackName = file.name;
    this.#stopSource();if(autoplay)this.#startBuffer();
    return {name: file.name, durationMs: buffer.duration * 1000};
  }

  #startBuffer(offsetMs=0,loop=true) {
    if (!this.#buffer) return;
    this.#stopSource();
    const source = this.#context.createBufferSource();
    source.buffer = this.#buffer;
    source.loop = loop;
    source.connect(this.#master);
    const offset=Math.max(0,offsetMs/1000);
    if(!loop&&offset>=this.#buffer.duration){source.disconnect();return;}
    source.start(0,loop?offset%this.#buffer.duration:offset);
    this.#source = source;
  }

  async startMic() {
    const context = await this.#ensure();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Le microphone n’est pas accessible ici.');
    this.#stopMic();
    this.#stopSource();
    const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}});
    const source = context.createMediaStreamSource(stream);
    source.connect(this.#analyser);
    source.connect(this.#recordBus);
    this.#stream = stream;
    this.#source = source;
    this.#trackName = 'Micro';
    return {name: 'Micro', durationMs: 0};
  }

  #stopMic() {
    for (const track of this.#stream?.getTracks() ?? []) track.stop();
    this.#stream = null;
  }

  setVolume(value) {
    const level = Math.max(0, Math.min(1, Number(value) || 0));
    if (this.#master) this.#master.gain.value = level;
    return level;
  }

  // Restart the track from its beginning so a recorded loop stays aligned
  // with the scene clock. Microphone input has no timeline to rewind.
  restart() {
    if (this.#buffer) this.#startBuffer();
  }

  pause(){this.#stopSource();}
  playAt(offsetMs=0,{loop=false}={}){if(this.#buffer)this.#startBuffer(offsetMs,loop);}

  sample() {
    if (!this.#analyser) return {level: 0, bass: 0, mid: 0, treble: 0};
    this.#analyser.getByteTimeDomainData(this.#wave);
    this.#analyser.getFloatFrequencyData(this.#spectrum);
    const bands = bandLevels(this.#spectrum, this.#context.sampleRate, this.#analyser.fftSize);
    this.#level = smoothLevel(this.#level, levelFromWaveform(this.#wave));
    return {level: this.#level, ...bands};
  }

  stop() {
    this.#stopSource();
    this.#stopMic();
    this.#buffer = null;
    this.#trackName = null;
  }

  async dispose() {
    this.#stopSource();
    this.#stopMic();
    this.#buffer = null;
    try { await this.#context?.close(); } catch {}
    this.#context = null;
    this.#analyser = null;
    this.#master = null;
    this.#recordBus = null;
  }
}
