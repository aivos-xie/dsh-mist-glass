// Compatibility for WebWallGL 3.5.1's isolated Worker only. Leave the upstream
// file untouched. A new version must be reviewed before these edits can apply.
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

export function buildSceneEngine(bytes) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    '9b963ef6d0bc8e53d6335c9f651cd4194d415bc50ddc64a22b62b320851284bf',
    'Review isolated SceneScript compatibility before updating WebWallGL')
  let source=bytes.toString('utf8')
  function replaceOnce(from,to){
    const at=source.indexOf(from)
    assert(at>=0 && at===source.lastIndexOf(from),'Unexpected WebWallGL worker source: '+from)
    source=source.slice(0,at)+to+source.slice(at+from.length)
  }
  // The host has resolved property bindings, but leaves their {user,value}
  // envelope in place. Passing that object to arithmetic produces NaN.
  replaceOnce('const vals = Object.assign({}, initialProps || {});',`
    const vals = Object.create(null);
    for (const [key, v] of Object.entries(initialProps || {})) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      vals[key] = v && typeof v === "object" && Object.hasOwn(v, "value") ? v.value : v;
    }`)
  // Both spellings occur in existing WE projects. Reuse the worker-local
  // vector implementation so structured clones never carry functions.
  replaceOnce('"scriptProperties", "vec2", "vec3",',
              '"scriptProperties", "vec2", "vec3", "Vec2", "Vec3", "WEMath", "WEColor", "MediaPlaybackEvent",')
  replaceOnce('propInfo.vals, wrapVec2, wrapVec3,',
              'propInfo.vals, wrapVec2, wrapVec3, wrapVec2, wrapVec3, mathAPI, colorAPI, playbackEvent,')
  // Pure helpers used in layer scales, clock fades and RGB cycling. Keep
  // them in the restricted worker; no bridge to the media session or DOM.
  replaceOnce('const layerProxy = {};',`
      const clamp = (value, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, value));
      const mix = (a, b, t) => a + (b - a) * t;
      const mathAPI = Object.freeze({
        mix, lerp: mix, clamp, saturate: x => clamp(x),
        deg2rad: Math.PI / 180, rad2deg: 180 / Math.PI,
        radians: degrees => degrees * Math.PI / 180,
        degrees: radians => radians * 180 / Math.PI,
        smoothstep(lo, hi, x) {
          const t = clamp((x - lo) / (hi - lo));
          return t * t * (3 - 2 * t);
        },
      });
      const colorAPI = Object.freeze({
        hsv2rgb(hsv) {
          const {x, y, z} = wrapVec3(hsv);
          const hue = 6 * (x - Math.floor(x)), saturation = clamp(y), value = clamp(z);
          const channel = phase => {
            const k = (phase + hue) % 6;
            return value * (1 - saturation * clamp(Math.min(k, 4 - k)));
          };
          return wrapVec3(channel(5), channel(3), channel(1));
        },
      });
      const playbackEvent = Object.freeze({PLAYBACK_STOPPED:0, PLAYBACK_PLAYING:1, PLAYBACK_PAUSED:2});
      engine.registerAudioBuffers = (size = 64) => {
        const n = Math.max(1, Math.min(128, size | 0));
        return {average: new Float32Array(n), left: new Float32Array(n), right: new Float32Array(n)};
      };
      const layerProxy = {};`)
  // The isolated API cannot allocate GPU layers. A null result lets effects
  // which treat extra layers as optional continue updating the original ones.
  replaceOnce('enumerateLayers: () => [],','enumerateLayers: () => [], createLayer: () => null,')
  return source
}
