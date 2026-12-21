// BLIP in a browser: the audio thread. Runs the plug-in's engine, compiled to
// WebAssembly (plugins/blip/wasm/BlipWasm.cpp), 128 samples at a time, and
// sends the meters back about 30 times a second.
//
// Messages in (port): { type: "params", values: number[] }   every value, PARAM_IDS order
//                     { type: "note", key, velocity }         velocity 0 lets go
//                     { type: "allNotesOff" }
//                     { type: "bend", v } (semitones)  { type: "wheel", v } (0..1)  { type: "pedal", on }
//                     { type: "wave", steps }                 32 hex digits
// Messages out:       { type: "ready" }, then { type: "meters", ... }: the
//                     plug-in editor's meters event, less the keys (host.ts adds them)

class BlipProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { module, values, wave } = options.processorOptions;
    // The engine asks nothing of the outside world; anything the C library
    // links in answers "fine".
    const wasi = new Proxy({}, { get: (_, name) => (name === "proc_exit" ? (code) => { throw new Error(`exit ${code}`); } : () => 0) });
    this.instance = new WebAssembly.Instance(module, { wasi_snapshot_preview1: wasi });
    const e = (this.e = this.instance.exports);
    if (typeof e._initialize === "function") e._initialize();
    this.numParams = e.blip_num_params();
    this.writeParams(values);
    this.writeWave(wave);
    e.blip_prepare(sampleRate);

    this.blocks = 0;
    this.blocksPerMeter = Math.max(1, Math.round(sampleRate / 128 / 30));
    this.peaks = { outL: 0, outR: 0 };
    this.cellHold = [0, 0, 0, 0];
    this.limitHold = 1;

    this.port.onmessage = ({ data }) => {
      switch (data.type) {
        case "params": this.writeParams(data.values); e.blip_update(); break;
        case "note": data.velocity > 0 ? e.blip_note_on(data.key, data.velocity) : e.blip_note_off(data.key); break;
        case "allNotesOff": e.blip_all_notes_off(); break;
        case "bend": e.blip_bend(data.v); break;
        case "wheel": e.blip_wheel(data.v); break;
        case "pedal": e.blip_pedal(data.on ? 1 : 0); break;
        case "wave": this.writeWave(data.steps); break;
      }
    };
    this.port.postMessage({ type: "ready" });
  }

  writeParams(values) {
    const view = new Float64Array(this.e.memory.buffer, this.e.blip_params(), this.numParams);
    for (let i = 0; i < this.numParams && i < values.length; ++i) view[i] = values[i];
  }

  writeWave(steps) {
    for (let i = 0; i < 32; ++i) this.e.blip_set_wave_step(i, parseInt(steps[i], 16) || 0);
  }

  views() {
    const buf = this.e.memory.buffer;
    if (buf !== this.buffer) {
      this.buffer = buf;
      this.left = new Float32Array(buf, this.e.blip_left(), 128);
      this.right = new Float32Array(buf, this.e.blip_right(), 128);
    }
  }

  process(_, outputs) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const n = out[0].length;
    this.e.blip_process(n);
    this.views();
    const outL = out[0], outR = out[1] || out[0], p = this.peaks;
    for (let i = 0; i < n; ++i) {
      outL[i] = this.left[i];
      outR[i] = this.right[i];
      p.outL = Math.max(p.outL * 0.9995, Math.abs(outL[i]));
      p.outR = Math.max(p.outR * 0.9995, Math.abs(outR[i]));
    }

    // Held between blocks as the plug-in holds them, so a click shows.
    for (let c = 0; c < 4; ++c) this.cellHold[c] = Math.max(this.cellHold[c] * 0.93, this.e.blip_take_cell_peak(c));
    const g = this.e.blip_take_limit_gain();
    this.limitHold = g < this.limitHold ? g : this.limitHold + (1 - this.limitHold) * 0.2;

    if (++this.blocks >= this.blocksPerMeter) {
      this.blocks = 0;
      const r3 = (v) => Math.round(v * 1000) / 1000;
      this.port.postMessage({
        type: "meters",
        outL: r3(p.outL), outR: r3(p.outR),
        layers: this.cellHold.map(r3),
        strikes: [0, 1, 2, 3].map((c) => this.e.blip_strikes(c)),
        puck: [r3(this.e.blip_puck_x()), r3(this.e.blip_puck_y())],
        limit: r3(1 - this.limitHold),
      });
    }
    return true;
  }
}

registerProcessor("blip", BlipProcessor);
