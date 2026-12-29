#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uAA;
uniform vec3 uSun, uSunCol, uSky, uFog, uFogSun, uWater, uUp;
uniform float uSnow, uFogK, uSeed;
out vec4 outColor;

float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

// value noise and its slope
vec3 vn(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f*f*f*(f*(f*6. - 15.) + 10.), du = 30.*f*f*(f*(f - 2.) + 1.);
  float a = h21(i), b = h21(i + vec2(1, 0)), c = h21(i + vec2(0, 1)), d = h21(i + vec2(1, 1));
  return vec3(a + (b - a)*u.x + (c - a)*u.y + (a - b - c + d)*u.x*u.y, du*(vec2(b - a, c - a) + (a - b - c + d)*u.yx));
}
const mat2 R = mat2(.80, .60, -.60, .80);

// steep parts get less small detail, like rock worn by water
float worn(vec2 p, int n) {
  float s = 0., a = .5; vec2 g = vec2(0);
  for (int i = 0; i < n; i++) { vec3 v = vn(p); g += (v.yz)*.9; s += a*v.x/(1. + dot(g, g)*.85); p = R*p*2.03 + vec2(7.7, 3.1); a *= .5; }
  return s;
}

// a mountain: steep near the top, wide at the foot, with long ridges running down
float mount(vec2 p, vec2 c, vec2 r, float seed) {
  vec2 d = (p - c)/r; float a = atan(d.y, d.x), l = length(d);
  float ridge = (abs(sin(a*2.5 + seed + 1.1*sin(l*3. + seed)))*.25 + abs(sin(a*4.7 - seed*2.))*.09)*smoothstep(.02, .42, l);
  return pow(max(0., 1. - l*(1.04 - ridge)), 1.22);
}

float trees(vec2 p, float size, float seed) {
  vec2 g = p/size, c = floor(g), f = fract(g) - .5; float k = h21(c + seed), k2 = h21(c*1.7 + seed + 9.);
  vec2 o = (vec2(k, k2) - .5)*.44; float r = .27 + .07*k2;
  return k > .22 ? max(0., 1. - length(f - o)/r)*(.55 + .65*k2) : 0.;
}

float land(vec2 p, int n) {
  float shore = 4.6 + .50*sin(p.x*.8 + 1.2) + .28*sin(p.x*2.3) + .12*sin(p.x*5.1 + .7);
  float e = smoothstep(-.1, 8.5, p.y - shore);
  float left = smoothstep(1.5, 5.6, -p.x - p.y*.16), right = smoothstep(2.6, 6.6, p.x - p.y*.20);
  float frame = max(left, right*.8)*smoothstep(1.4, 5.5, p.y);
  vec2 wq = p + .55*(vec2(vn(p*.55 + 3. + uSeed).x, vn(p*.55 + 21. - uSeed).x) - .5);
  float w = worn(p*.62 + vec2(11.3 + uSeed*3.1, 4.2 + uSeed*1.7), n);
  float big = 7.0*mount(wq, vec2(1.9, 15.4), vec2(5.6, 6.2), .4) + 3.7*mount(wq, vec2(-3.9, 16.6), vec2(4.4, 5.4), 2.1)
            + 3.1*mount(wq, vec2(7.2, 18.4), vec2(5., 6.), 4.4) + 2.7*mount(wq, vec2(-8.4, 18.), vec2(5., 6.), 1.2) + 2.2*mount(wq, vec2(-.9, 21.5), vec2(4.6, 5.), 3.3);
  float h = big*(.84 + .40*(w - .34)) + e*(w - .22)*1.25 + frame*(w*2.4 - .12);
  h -= .20*(1. - smoothstep(-.25, .9, p.y - shore + frame*3.));
  if (n > 7) {
    float low = smoothstep(.015, .06, h)*smoothstep(1.15, .55, h + (w - .35)*1.2);
    if (low > .01) h += low*max(.105*trees(p, .10, 1.), .080*trees(R*p, .073, 5.));
  }
  return h;
}

float shadow(vec3 p, vec3 l) {
  float s = 1., t = .05;
  for (int i = 0; i < 48; i++) { vec3 q = p + l*t; float d = q.y - land(q.xz, 7); s = min(s, 14.*d/t); t += clamp(d*.6, .04, .6); if (s < .01 || q.y > 6.) break; }
  return smoothstep(0., 1., s);
}

float march(vec3 ro, vec3 rd, float far, int n, float k) {
  float t = .15;
  for (int i = 0; i < 420; i++) {
    vec3 p = ro + rd*t; float d = p.y - land(p.xz, n);
    if (d < .0007*t) return t;
    t += max(d*k, .0012*t);
    if (t > far || (p.y > 6.5 && rd.y > 0.)) break;
  }
  return -1.;
}

vec3 haze(vec3 col, vec3 ro, vec3 rd, float t) {
  float y = ro.y + rd.y*t; float f = 1. - exp(-uFogK*(t*t*.0011 + .055*t*exp(-max(y, 0.)*2.1)));
  float s = pow(max(dot(rd, uSun), 0.), 6.);
  return mix(col, mix(uFog, uFogSun, s), clamp(f, 0., 1.));
}

vec3 shade(vec3 ro, vec3 rd, float t, bool fine) {
  vec3 p = ro + rd*t; int n = fine ? 13 : 9; float e = .0009*t;
  float h = land(p.xz, n);
  vec3 N = normalize(vec3(land(p.xz - vec2(e, 0), n) - land(p.xz + vec2(e, 0), n), 2.*e, land(p.xz - vec2(0, e), n) - land(p.xz + vec2(0, e), n)));
  float grain = worn(p.xz*9., 5), wide = vn(p.xz*1.3).x; float bark = max(trees(p.xz, .10, 1.), trees(R*p.xz, .073, 5.));
  vec3 rock = mix(vec3(.10, .095, .09), vec3(.24, .215, .19), grain*1.5);
  vec3 wood = mix(vec3(.018, .034, .022), vec3(.055, .085, .04), vn(p.xz*26.).x*grain*2.);
  vec3 mat = mix(rock, wood*(.45 + .9*bark), smoothstep(1.25 + .45*wide, .70, p.y));
  float snow = smoothstep(uSnow, uSnow + .75, p.y + (wide - .5)*.7)*smoothstep(.36, .60, N.y + grain*.26);
  mat = mix(mat, vec3(.78, .82, .88), snow);
  float dif = max(dot(N, uSun), 0.); if (dif > .001) dif *= shadow(p + N*.01, uSun);
  float up = .5 + .5*N.y, back = max(dot(N, normalize(vec3(-uSun.x, .15, -uSun.z))), 0.);
  vec3 light = uSunCol*dif + uSky*up*(.45 + .55*smoothstep(-.1, 1.2, p.y)) + uSunCol*.07*back + uUp*N.y;
  return haze(mat*light*1.6, ro, rd, t);
}

vec3 tone(vec3 c) { c = c*(2.51*c + .03)/(c*(2.43*c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1./2.2)); }

vec4 view(vec2 frag) {
  vec2 q = (2.*frag - uRes)/uRes.y;
  vec3 ro = vec3(0., .20, -.6), f = normalize(vec3(.05, .105, 1.)), r = normalize(cross(vec3(0, 1, 0), f)), u = cross(f, r);
  vec3 rd = normalize(q.x*r + q.y*u + 1.75*f);
  float t = march(ro, rd, 32., 10, .34);
  float tw = rd.y < 0. ? -ro.y/rd.y : -1.;
  if (tw > 0. && (t < 0. || tw < t)) {
    vec3 p = ro + rd*tw; float far = 1./(1. + tw*.5);
    vec3 w = vn(vec2(p.x*7., p.z*26.)) + .5*vn(vec2(p.x*17. + 3., p.z*60.));
    vec3 N = normalize(vec3(w.y*.006*far, 1., w.z*.010*far)); vec3 rr = reflect(rd, N); rr.y = abs(rr.y) + .001;
    float tr = march(p + vec3(0, .003, 0), rr, 26., 8, .55);
    float fres = .10 + .82*pow(1. - max(dot(N, -rd), 0.), 3.5);
    if (tr > 0.) { vec3 c = shade(p, rr, tr, false); c = mix(uWater, c*.82, fres); return vec4(tone(c), 1.); }
    // open sky in the water: leave a hole, so the living sky of the app can shine through
    return vec4(tone(uWater), 1. - fres*.72);
  }
  if (t > 0.) return vec4(tone(shade(ro, rd, t, true)), 1.);
  return vec4(0.);
}

void main() {
  vec4 s = vec4(0.); float n = uAA;
  for (float y = 0.; y < n; y++) for (float x = 0.; x < n; x++) { vec4 c = view(gl_FragCoord.xy + (vec2(x, y) + .5)/n - .5); s += vec4(c.rgb*c.a, c.a); }
  outColor = s/(n*n);
}
