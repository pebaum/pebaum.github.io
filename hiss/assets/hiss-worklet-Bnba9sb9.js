// HISS in a browser: the audio thread. Runs the plug-in's engine, compiled to
// WebAssembly (plugins/hiss2/wasm/HissWasm.cpp), 128 samples at a time, on the
// input it is given, and sends the meters back about 30 times a second.
//
// Messages in (port): { type: "params", values: number[] }   every value, PARAM_IDS order
//                     { type: "note", on, note, velocity }
//                     { type: "allNotesOff" }
//                     { type: "paint", row, lo, hi }          one row of the paint, as two 32-bit halves
//                     { type: "playing", on }                 the transport
// Messages out:       { type: "meters", ... }                 the plug-in editor's meters event

class HissProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { module, values, paint } = options.processorOptions;
    // The engine asks nothing of the outside world; anything the C library
    // links in answers "fine".
    const wasi = new Proxy({}, { get: (_, name) => (name === "proc_exit" ? (code) => { throw new Error(`exit ${code}`); } : () => 0) });
    this.instance = new WebAssembly.Instance(module, { wasi_snapshot_preview1: wasi });
    const e = (this.e = this.instance.exports);
    if (typeof e._initialize === "function") e._initialize();
    this.numParams = e.hiss_num_params();
    this.writeParams(values);
    for (const [row, lo, hi] of paint) e.hiss_set_paint_row(row, lo >>> 0, hi >>> 0);
    e.hiss_prepare(sampleRate);

    this.playing = true;
    this.blocks = 0;
    this.blocksPerMeter = Math.max(1, Math.round(sampleRate / 128 / 30));
    this.peaks = { inL: 0, inR: 0, outL: 0, outR: 0 };
    this.layerHold = [0, 0, 0, 0];
    this.limitHold = 1;

    this.port.onmessage = ({ data }) => {
      switch (data.type) {
        case "params": this.writeParams(data.values); e.hiss_update(); break;
        case "note": data.on ? e.hiss_note_on(data.note, data.velocity) : e.hiss_note_off(data.note); break;
        case "allNotesOff": e.hiss_all_notes_off(); break;
        case "paint": e.hiss_set_paint_row(data.row, data.lo >>> 0, data.hi >>> 0); break;
        case "playing": this.playing = !!data.on; break;
      }
    };
  }

  writeParams(values) {
    const view = new Float64Array(this.e.memory.buffer, this.e.hiss_params(), this.numParams);
    for (let i = 0; i < this.numParams && i < values.length; ++i) view[i] = values[i];
  }

  views() {
    const buf = this.e.memory.buffer;
    if (buf !== this.buffer) {
      this.buffer = buf;
      this.left = new Float32Array(buf, this.e.hiss_left(), 128);
      this.right = new Float32Array(buf, this.e.hiss_right(), 128);
    }
  }

  process(inputs, outputs) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const n = out[0].length;
    this.views();
    const input = inputs[0];
    const inL = input && input[0];
    const inR = input && (input[1] || input[0]);
    const p = this.peaks;
    for (let i = 0; i < n; ++i) {
      const l = inL ? inL[i] : 0, r = inR ? inR[i] : 0;
      this.left[i] = l; this.right[i] = r;
      p.inL = Math.max(p.inL * 0.9995, Math.abs(l));
      p.inR = Math.max(p.inR * 0.9995, Math.abs(r));
    }
    this.e.hiss_process(n, this.playing ? 1 : 0);
    const outL = out[0], outR = out[1] || out[0];
    for (let i = 0; i < n; ++i) {
      outL[i] = this.left[i];
      outR[i] = this.right[i];
      p.outL = Math.max(p.outL * 0.9995, Math.abs(outL[i]));
      p.outR = Math.max(p.outR * 0.9995, Math.abs(outR[i]));
    }

    // Held between blocks as the plug-in holds them, so a click shows.
    for (let l = 0; l < 4; ++l) this.layerHold[l] = Math.max(this.layerHold[l] * 0.93, this.e.hiss_layer_peak(l));
    const g = this.e.hiss_take_limit_gain();
    this.limitHold = g < this.limitHold ? g : this.limitHold + (1 - this.limitHold) * 0.2;

    if (++this.blocks >= this.blocksPerMeter) {
      this.blocks = 0;
      const r3 = (v) => Math.round(v * 1000) / 1000, r4 = (v) => Math.round(v * 10000) / 10000;
      this.port.postMessage({
        type: "meters",
        inL: r4(p.inL), inR: r4(p.inR), outL: r4(p.outL), outR: r4(p.outR),
        bass: 0, mid: 0, high: 0, spectrum: [],
        layers: this.layerHold.map(r4),
        puck: [r3(this.e.hiss_puck_x()), r3(this.e.hiss_puck_y())],
        scan: r3(this.e.hiss_scan()),
        limit: r3(1 - this.limitHold),
      });
    }
    return true;
  }
}

registerProcessor("hiss", HissProcessor);
