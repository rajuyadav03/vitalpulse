/** The living scenery: a painted mountain lake with a moving sky, water, mist and trees. */

const COMMON = `#version 300 es
precision highp float;
uniform vec2 uSize;                 // canvas in pixels
uniform float uTime, uWind;
uniform vec3 uLow, uGlow;
uniform float uSunX;
const float SHORE = .622;           // where the water begins, from the top of the picture
const float AIR = .66;              // the small picture of the air ends here

float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 x) {
  vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
`;

/** The air: sky, clouds, northern lights and mist. They are soft, so a small picture of them is enough. */
export const AIR = `${COMMON}
uniform float uAurora, uClouds;
uniform vec3 uTop, uMid, uCloud;
out vec4 air;

float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }

// x: across the picture (0 to 1), y: 0 at the horizon, 1 at the top
vec3 sky(vec2 p) {
  float t = uTime, x = p.x * 1.78, y = clamp(p.y, 0., 1.);
  vec3 c = mix(uLow, uMid, smoothstep(0., .42, y)); c = mix(c, uTop, smoothstep(.28, 1., y));
  vec2 d = vec2((p.x - uSunX) * 1.1, y * 1.5); c += uGlow * exp(-dot(d, d) * 3.2);
  if (uAurora > 0.) {
    for (int i = 0; i < 3; i++) {
      float n = float(i), wave = fbm(vec2(x * .9 + n * 5.3 + t * .018, t * .025 + n * 3.));
      float base = .20 + n * .10 + .30 * (wave - .45) + .05 * sin(x * 2.1 + t * .05 + n * 2.), up = y - base;
      float rays = .35 + .65 * noise(vec2(x * 15. + wave * 13. + t * .10, t * .22 + n * 9.)) * (.6 + .4 * noise(vec2(x * 47. + wave * 20., t * .5)));
      float curtain = smoothstep(0., .035, up) * exp(-max(up, 0.) * (5.2 - n * .9)) * rays * smoothstep(.18, .60, fbm(vec2(x * .7 - t * .02 + n * 11., n + t * .012)) * 1.25);
      c += uAurora * curtain * mix(vec3(.10, .95, .62), mix(vec3(.10, .60, .85), vec3(.55, .28, .85), n * .5), smoothstep(.03, .42, up)) * (1.05 - n * .22);
    }
  }
  if (uClouds > 0.) {
    vec2 q = vec2(x * 1.05 + t * .0075 * (1. + uWind * 3.), y * 4.6 + 2.); float n = fbm(q + .9 * fbm(q * 1.4 + vec2(t * .006, 0.)));
    float m = smoothstep(.60, 1.02, n + .10 * sin(x * 1.7 + 1.)) * smoothstep(.02, .22, y) * smoothstep(1.05, .45, y);
    c = mix(c, mix(uCloud * .72 + uMid * .18, uCloud, smoothstep(.62, 1.1, n)), m * uClouds);
  }
  return c;
}

float mist(vec2 p) {
  float band = smoothstep(.505, .60, p.y) * smoothstep(.645, .612, p.y);
  if (band <= 0.) return 0.;
  float t = uTime * (1. + uWind * 4.);
  return band * smoothstep(.28, .86, fbm(vec2(p.x * 5.5 - t * .013, p.y * 21. + t * .004))) * .62;
}

void main() {
  vec2 p = gl_FragCoord.xy / uSize * vec2(1., AIR);
  air = vec4(sky(vec2(p.x, (SHORE - p.y) / SHORE)), mist(p));
}`;

/** The mountains, the water, the stars and the trees in front, with every pixel sharp. */
export const PLACE = `${COMMON}
uniform vec4 uView;                 // the part of the picture to show: left, top, width, height
uniform vec2 uMouse;                // -1 to 1, for depth
uniform float uFade, uStars, uRain, uWaves, uFront, uDim;
uniform vec3 uMist, uTrees;
uniform sampler2D uPicture, uBefore, uNear, uAir;
out vec4 color;

vec3 stars(vec2 p) {
  float t = uTime, x = p.x * 1.78, y = clamp(p.y, 0., 1.); vec3 c = vec3(0);
  vec2 g = vec2(x, y) * vec2(52., 34.), i = floor(g); float h = h21(i);
  if (h > .86) {
    vec2 f = fract(g) - .5 - (vec2(h21(i + 7.), h21(i + 13.)) - .5) * .7; f.y *= 1.05;
    float size = .035 + .05 * pow(fract(h * 71.), 6.), blink = .6 + .4 * sin(t * (.6 + 2.4 * fract(h * 91.)) + h * 600.);
    c += blink * (.35 + .65 * fract(h * 37.)) * smoothstep(size, size * .25, length(f)) * smoothstep(.06, .4, y) * vec3(.85, .95, 1.);
  }
  float k = floor(t / 17.), q = fract(t / 17.) * 17.; // a shooting star now and then
  if (q < 1.1) { vec2 a = vec2(.35 + 1.0 * h21(vec2(k, 3.)), .78 + .18 * h21(vec2(k, 5.))), dir = normalize(vec2(h21(vec2(k, 9.)) > .5 ? 1. : -1., -.42)), e = vec2(x, y) - a - dir * q * .55; float along = dot(e, -dir), off = abs(dot(e, vec2(-dir.y, dir.x))); c += step(0., along) * smoothstep(.16, 0., along) * smoothstep(.0035, 0., off) * smoothstep(1.1, .5, q); }
  return c * uStars;
}

vec4 air(vec2 p) { return textureLod(uAir, vec2(p.x, p.y / AIR), 0.); }
vec4 picture(vec2 p, float lod) { vec4 a = textureLod(uPicture, p, lod); return uFade < 1. ? mix(textureLod(uBefore, p, lod), a, uFade) : a; }

void main() {
  vec2 at = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uSize;
  vec2 p = uView.xy + at * uView.zw;
  float px = uView.z / uSize.x, lod = max(0., log2(px * 2560.) - .35);
  vec2 far = p + uMouse * vec2(.0030, .0018);
  vec3 c; float mist = 0.;
  if (far.y < SHORE + .02) {
    vec4 m = picture(clamp(far, vec2(.001), vec2(.999)), lod), a = air(far);
    c = m.rgb; mist = a.a;
    if (m.a < .996) { vec3 above = a.rgb; if (uStars > 0.) above += stars(vec2(far.x, (SHORE - far.y) / SHORE)); c += above * (1. - m.a); }
  } else {
    float deep = clamp((far.y - SHORE) / (1. - SHORE), 0., 1.6), t = uTime;
    vec2 w = vec2(far.x * 30., 62. * log(1. + deep * 7.)); // waves look smaller far away
    float r1 = noise(vec2(w.x * .55 + t * .22, w.y - t * .75)) - .5, r2 = noise(vec2(w.x * 1.4 - t * .30, w.y * 2.1 - t * 1.25)) - .5;
    float power = smoothstep(.0, .22, deep) * (.6 + deep) * (1. + uWaves * 2.4);
    vec2 bend = vec2((r1 + .5 * r2) * .0042, (r1 - .4 * r2) * .0028) * power;
    vec2 s = clamp(far + bend, vec2(.001, SHORE + .012), vec2(.999, .998));
    vec4 m = picture(s, lod);
    c = m.rgb; if (m.a < .996) c += air(vec2(far.x + bend.x * 4., SHORE * (1. - clamp(deep * .80 + bend.y * 9., 0., 1.)))).rgb * (1. - m.a);
    float shine = smoothstep(.30, .47, r1 * .8 + r2 * .55) * exp(-pow((far.x - uSunX * .55 - .22) * 3.2, 2.)) * smoothstep(.02, .2, deep) * smoothstep(1.2, .3, deep);
    c += (uGlow + uLow * .25) * shine * .55;
    c *= mix(1., .30, smoothstep(.75, 1.5, deep));
    if (far.y < AIR) mist = air(far).a;
  }
  c = mix(c, uMist, mist);
  if (uRain > 0.) {
    for (int i = 0; i < 2; i++) {
      float n = float(i), scale = 26. + n * 22.; vec2 q = vec2(at.x * uSize.x / uSize.y + at.y * .07, at.y) * vec2(scale * 1.9, scale * .11); float col = floor(q.x), v = h21(vec2(col, n));
      q.y -= uTime * (1.5 + v) * (1.5 - n * .4) + v * 9.; float drop = h21(vec2(col, floor(q.y))), f = fract(q.y);
      c += uRain * step(.66, drop) * smoothstep(.22, 0., abs(fract(q.x) - .5)) * smoothstep(0., .5, f) * smoothstep(1., .72, f) * (.13 - n * .05) * (uLow * .4 + .6);
    }
  }
  if (uFront > 0.) {
    vec2 near = (p - .5) * mix(1., .94, uFront) + .5 + uMouse * vec2(.0105, .0050); near.x += (.0011 + .003 * uWind) * sin(uTime * .7 + near.y * 5.) * smoothstep(.95, .1, near.y);
    float a = textureLod(uNear, clamp(near, vec2(.0005), vec2(.9995)), lod).a;
    c = mix(c, uTrees * mix(1.25, .42, smoothstep(.2, 1., near.y)), a * uFront);
  }
  c *= 1. - uDim;
  color = vec4(c + (h21(gl_FragCoord.xy + fract(uTime)) - .5) / 200., 1.);
}`;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Colours of the sky for each time of day. The mountains are painted in the same light. */
export const TIMES = {
    dawn: { uTop: rgb('#1d3a61'), uMid: rgb('#6b86a3'), uLow: rgb('#f3bd9c'), uCloud: rgb('#ffd8c2'), uGlow: [0.42, 0.21, 0.08], uMist: rgb('#dcc3c0'), uTrees: rgb('#0d1a20'), uSunX: 0.95, uStars: 0, uAurora: 0, uClouds: 0.8 },
    day: { uTop: rgb('#17648a'), uMid: rgb('#54a9bb'), uLow: rgb('#c3e8e2'), uCloud: rgb('#ffffff'), uGlow: [0.10, 0.10, 0.06], uMist: rgb('#d5ebe8'), uTrees: rgb('#0c231f'), uSunX: 0.1, uStars: 0, uAurora: 0, uClouds: 0.9 },
    dusk: { uTop: rgb('#241f52'), uMid: rgb('#7a4a80'), uLow: rgb('#f29470'), uCloud: rgb('#f3a08a'), uGlow: [0.34, 0.13, 0.02], uMist: rgb('#a9788f'), uTrees: rgb('#130f22'), uSunX: 0.02, uStars: 0.25, uAurora: 0, uClouds: 0.75 },
    night: { uTop: rgb('#040a14'), uMid: rgb('#07202b'), uLow: rgb('#0f4540'), uCloud: rgb('#12333a'), uGlow: [0, 0, 0], uMist: rgb('#1b4a4a'), uTrees: rgb('#02090a'), uSunX: 0.6, uStars: 1, uAurora: 0.9, uClouds: 0 },
};
