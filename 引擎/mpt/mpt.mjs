// Thin libopenmpt (wasm, from chiptune3) wrapper for Node: open a module through the ext API,
// read its structure / pattern data, and render with per-channel mutes.
import factory from './libopenmpt.mjs';

const M = await factory();
const table = M.getTable();
const dv = () => new DataView(M.HEAPU8.buffer);

function cstr(s) {
  const b = Buffer.from(s + '\0', 'utf8');
  const p = M._malloc(b.length);
  M.HEAPU8.set(b, p);
  return p;
}
function takeStr(p) {
  if (!p) return '';
  const s = M.UTF8ToString(p);
  M._openmpt_free_string(p);
  return s;
}

// openmpt_module_ext_interface_interactive: 16 function pointers
const IF = {
  set_current_speed: 0, set_current_tempo: 1, set_tempo_factor: 2, get_tempo_factor: 3,
  set_pitch_factor: 4, get_pitch_factor: 5, set_global_volume: 6, get_global_volume: 7,
  set_channel_volume: 8, get_channel_volume: 9, set_channel_mute_status: 10, get_channel_mute_status: 11,
  set_instrument_mute_status: 12, get_instrument_mute_status: 13, play_note: 14, stop_note: 15,
};

export const CMD = { NOTE: 0, INSTRUMENT: 1, VOLUMEFFECT: 2, EFFECT: 3, VOLUME: 4, PARAMETER: 5 };
export const RENDER = { MASTERGAIN_MILLIBEL: 1, STEREOSEPARATION_PERCENT: 2, INTERPOLATIONFILTER_LENGTH: 3, VOLUMERAMPING_STRENGTH: 4 };

export class Module {
  constructor(buf) {
    this.dataPtr = M._malloc(buf.length);
    M.HEAPU8.set(buf, this.dataPtr);
    const errPtr = M._malloc(4);
    this.ext = M._openmpt_module_ext_create_from_memory(this.dataPtr, buf.length, 0, 0, 0, 0, errPtr, 0, 0);
    const err = dv().getInt32(errPtr, true);
    M._free(errPtr);
    if (!this.ext) throw new Error('openmpt_module_ext_create_from_memory failed, error ' + err);
    this.mod = M._openmpt_module_ext_get_module(this.ext);
    this.ifPtr = M._malloc(16 * 4);
    const id = cstr('interactive');
    const ok = M._openmpt_module_ext_get_interface(this.ext, id, this.ifPtr, 16 * 4);
    M._free(id);
    if (!ok) throw new Error('no interactive interface');
    this.fn = {};
    for (const [k, i] of Object.entries(IF)) this.fn[k] = table.get(dv().getUint32(this.ifPtr + i * 4, true));
  }
  destroy() {
    M._openmpt_module_ext_destroy(this.ext);
    M._free(this.ifPtr);
    M._free(this.dataPtr);
  }
  meta(key) { const k = cstr(key); const s = takeStr(M._openmpt_module_get_metadata(this.mod, k)); M._free(k); return s; }
  get numChannels() { return M._openmpt_module_get_num_channels(this.mod); }
  get numOrders() { return M._openmpt_module_get_num_orders(this.mod); }
  get numPatterns() { return M._openmpt_module_get_num_patterns(this.mod); }
  get numInstruments() { return M._openmpt_module_get_num_instruments(this.mod); }
  get numSamples() { return M._openmpt_module_get_num_samples(this.mod); }
  get numSubsongs() { return M._openmpt_module_get_num_subsongs(this.mod); }
  subsongName(i) { return takeStr(M._openmpt_module_get_subsong_name(this.mod, i)); }
  selectSubsong(i) { return M._openmpt_module_select_subsong(this.mod, i); }
  channelName(i) { return takeStr(M._openmpt_module_get_channel_name(this.mod, i)); }
  instrumentName(i) { return takeStr(M._openmpt_module_get_instrument_name(this.mod, i)); }
  sampleName(i) { return takeStr(M._openmpt_module_get_sample_name(this.mod, i)); }
  orderPattern(o) { return M._openmpt_module_get_order_pattern(this.mod, o); }
  patternRows(p) { return M._openmpt_module_get_pattern_num_rows(this.mod, p); }
  rowsPerBeat(p) { return M._openmpt_module_get_pattern_rows_per_beat(this.mod, p); }
  rowsPerMeasure(p) { return M._openmpt_module_get_pattern_rows_per_measure(this.mod, p); }
  cell(p, r, c, cmd) { return M._openmpt_module_get_pattern_row_channel_command(this.mod, p, r, c, cmd); }
  fmt(p, r, c) { return takeStr(M._openmpt_module_format_pattern_row_channel(this.mod, p, r, c, 0, 1)); }
  timeAt(order, row) { return M._openmpt_module_get_time_at_position(this.mod, order, row); }
  get duration() { return M._openmpt_module_get_duration_seconds(this.mod); }
  get position() { return M._openmpt_module_get_position_seconds(this.mod); }
  get order() { return M._openmpt_module_get_current_order(this.mod); }
  get row() { return M._openmpt_module_get_current_row(this.mod); }
  get speed() { return M._openmpt_module_get_current_speed(this.mod); }
  get tempo() { return M._openmpt_module_get_current_tempo2 ? M._openmpt_module_get_current_tempo2(this.mod) : M._openmpt_module_get_current_tempo(this.mod); }
  get playingChannels() { return M._openmpt_module_get_current_playing_channels(this.mod); }
  vu(ch) { return M._openmpt_module_get_current_channel_vu_mono(this.mod, ch); }
  setRepeat(n) { M._openmpt_module_set_repeat_count(this.mod, n); }
  setRenderParam(p, v) { M._openmpt_module_set_render_param(this.mod, p, v); }
  ctl(key, val) { const k = cstr(key), v = cstr(String(val)); const r = M._openmpt_module_ctl_set_text(this.mod, k, v); M._free(k); M._free(v); return r; }
  setPosition(order, row = 0) { return M._openmpt_module_set_position_order_row(this.mod, order, row); }
  setPositionSeconds(s) { return M._openmpt_module_set_position_seconds(this.mod, s); }
  mute(ch, on) { return this.fn.set_channel_mute_status(this.ext, ch, on ? 1 : 0); }
  muteInstrument(i, on) { return this.fn.set_instrument_mute_status(this.ext, i, on ? 1 : 0); }
  channelVolume(ch, v) { return this.fn.set_channel_volume(this.ext, ch, v); }

  // Render `frames` stereo frames; onBlock(order,row,frameOffset) is called before each block (for row timing).
  render(frames, sampleRate = 48000, onBlock = null, block = 256) {
    const L = new Float32Array(frames), R = new Float32Array(frames);
    const lp = M._malloc(block * 4), rp = M._malloc(block * 4);
    let done = 0;
    while (done < frames) {
      const n = Math.min(block, frames - done);
      if (onBlock) onBlock(this.order, this.row, done);
      const got = M._openmpt_module_read_float_stereo(this.mod, sampleRate, n, lp, rp);
      if (!got) break;
      L.set(M.HEAPF32.subarray(lp >> 2, (lp >> 2) + got), done);
      R.set(M.HEAPF32.subarray(rp >> 2, (rp >> 2) + got), done);
      done += got;
    }
    M._free(lp); M._free(rp);
    return { L, R, frames: done };
  }
}

export function writeWav(path, L, R, sampleRate, fs) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 8);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 8, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24); buf.writeUInt32LE(sampleRate * 8, 28); buf.writeUInt16LE(8, 32); buf.writeUInt16LE(32, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 8, 40);
  for (let i = 0; i < n; i++) { buf.writeFloatLE(L[i], 44 + i * 8); buf.writeFloatLE(R[i], 48 + i * 8); }
  fs.writeFileSync(path, buf);
}

export { M as libopenmpt };
