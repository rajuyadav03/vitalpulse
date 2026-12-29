/** Draws the person as one smooth body with soft light. The joints come from skeleton.js. */

const COMMON = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec3 uEye, uRight, uUp, uAhead;
uniform float uZoom;
uniform vec3 uAt[4]; uniform mat3 uTurn[4];     // pelvis, waist, chest, head
uniform vec3 uNeck[2];
uniform vec3 uArm[8];                            // left: shoulder, elbow, wrist, tip. Then the right arm
uniform vec3 uLeg[10];                           // left: hip, knee, ankle, heel, toe. Then the right leg
uniform vec2 uRange;                             // no part of the body is nearer or farther than this
uniform int uZero;                               // always 0. Loops that start here stay small programs, which are ready much faster

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float cone(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - mix(ra, rb, h); }
float egg(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / b; }

float torso(vec3 p) {
  float d = egg((p - uAt[0]) * uTurn[0] - vec3(0, -.005, 0), vec3(.142, .118, .100));
  d = smin(d, egg((p - uAt[1]) * uTurn[1], vec3(.116, .150, .082)), .09);
  vec3 q = (p - uAt[2]) * uTurn[2];
  d = smin(d, egg(q, vec3(.150, .172, .098)), .09);
  d = smin(d, egg(q - vec3(0, .050, .026), vec3(.128, .078, .078)), .07);
  d = smin(d, cone(p, uNeck[0] - vec3(0, .014, 0), uArm[0], .046, .044), .07);
  return smin(d, cone(p, uNeck[0] - vec3(0, .014, 0), uArm[4], .046, .044), .07);
}
float neck(vec3 p) { return cone(p, uNeck[0], uNeck[1] + (uAt[3] - uNeck[1]) * .3, .046, .043); }
const float HEAD = 1.13; // a little bigger than life, so the face is easy to see
vec3 inHead(vec3 p) { return (p - uAt[3]) * uTurn[3] / HEAD; }
float face(vec3 p) {
  vec3 q = inHead(p);
  float d = smin(egg(q - vec3(0, .012, 0), vec3(.076, .094, .088)), egg(q - vec3(0, -.046, .022), vec3(.057, .052, .060)), .05);
  d = smin(d, egg(q - vec3(0, -.020, .088), vec3(.0095, .013, .014)), .014);
  return min(d, egg(vec3(abs(q.x) - .078, q.y + .010, q.z + .006), vec3(.010, .021, .015))) * HEAD;
}
float hair(vec3 p) {
  vec3 q = inHead(p);
  float d = egg(q - vec3(0, .026, -.013), vec3(.084, .096, .092));
  d = max(d, q.z - .036 - max(q.y - .048, 0.) * 1.25 - .10 * abs(q.x)); d = max(d, -.046 - q.y + q.z * .5);
  return smin(d, length(q - vec3(0, .066, -.096)) - .033, .03) * HEAD;
}
float arm(vec3 p, int i) {
  float d = smin(cone(p, uArm[i], uArm[i + 1], .044, .034), cone(p, uArm[i + 1], uArm[i + 2], .034, .0225), .008);
  vec3 along = normalize(uArm[i + 3] - uArm[i + 2]);
  d = smin(d, cone(p, uArm[i + 2] + along * .022, uArm[i + 2] + along * .058, .0215, .0255), .016);
  return smin(d, cone(p, uArm[i + 2] + along * .050, uArm[i + 3], .021, .012), .012);
}
float leg(vec3 p, int i) {
  float d = smin(cone(p, uLeg[i], uLeg[i + 1], .079, .050), cone(p, uLeg[i + 1], uLeg[i + 2], .049, .033), .012);
  return smin(d, cone(p, mix(uLeg[i + 1], uLeg[i + 2], .22) - vec3(0, 0, .010), mix(uLeg[i + 1], uLeg[i + 2], .62) - vec3(0, 0, .004), .047, .035), .05);
}
float shoe(vec3 p, int i) { return smin(cone(p, uLeg[i + 3], uLeg[i + 4], .037, .031), cone(p, uLeg[i + 2] - vec3(0, .012, 0), uLeg[i + 3], .034, .034), .03); }

// x: how far away the body is, y: the nearest part
// 0 trunk, 1 neck, 2 face, 3 hair, 4 and 5 arms, 6 and 7 legs, 8 and 9 shoes
vec2 body(vec3 p) {
  float t = torso(p), k = neck(p), d = smin(t, k, .03), best = t, part = 0., h = distance(p, uAt[3]) - .16;
  if (k < best) { best = k; part = 1.; }
  if (h > .06) d = min(d, h); // far from the head a rough distance is enough
  else {
    float f = face(p), a = hair(p); d = min(d, min(f, a));
    if (f < best) { best = f; part = 2.; }
    if (a < best + .001) { best = min(best, a); part = 3.; }
  }
  for (int i = uZero; i < 2; i++) {
    float a = arm(p, i * 4), l = leg(p, i * 5), s = shoe(p, i * 5), side = float(i);
    if (a < best) { best = a; part = 4. + side; }
    if (l < best) { best = l; part = 6. + side; }
    if (s < best) { best = s; part = 8. + side; }
    // The arm grows out of the shoulder, but does not melt into the chest.
    d = smin(d, a, mix(.045, .006, smoothstep(.05, .16, distance(p, uArm[i * 4]))));
    d = min(smin(d, l, mix(.060, .008, smoothstep(.10, .24, distance(p, uLeg[i * 5])))), s);
  }
  return vec2(d, part);
}

const int BLOCK = 8;                             // pixels
vec3 rayAt(vec2 pixel) { vec2 q = (2. * pixel - uSize) / uSize.y; return normalize(uAhead * uZoom + uRight * q.x + uUp * q.y); }
`;

/** How far you can go before you come near the body, for each block of 8 by 8 pixels. It saves most of the work. */
export const FIRST = `${COMMON}
out vec4 first;
void main() {
  vec3 ray = rayAt(gl_FragCoord.xy * float(BLOCK));
  float t = uRange.x, wide = 14. / (uSize.y * uZoom), found = 0.;
  for (int i = uZero; i < 48; i++) { float d = body(uEye + ray * t).x - t * wide; if (d < .002) { found = 1.; break; } t += d * .93; if (t > uRange.y) break; }
  float v = clamp((t - uRange.x) / (uRange.y - uRange.x), 0., 1.) * 255.;
  first = vec4(floor(v) / 255., floor(fract(v) * 255.) / 255., 0., found);
}`;

/** The person, the light and the floor. */
export const PERSON = `${COMMON}
uniform float uTime, uDone, uRing, uClose;
uniform vec4 uFeel[4]; uniform float uFeelSize[4];
uniform sampler2D uFirst;
out vec4 color;

const vec3 SKIN = vec3(.88, .68, .53), HAIR = vec3(.085, .105, .12), SHIRT = vec3(.045, .52, .385), TROUSERS = vec3(.12, .215, .29), SHOE = vec3(.90, .92, .91);
vec3 paint(vec3 p, int part) {
  if (part < 2) {
    vec3 k = (p - uAt[2]) * uTurn[2]; float collar = smoothstep(.1485, .1515, k.y) * smoothstep(.0675, .0645, length(k.xz - vec2(0, .006)));
    return mix(mix(TROUSERS, SHIRT, smoothstep(.040, .046, dot(p - uAt[0], uTurn[0][1]))), SKIN, max(collar, smoothstep(-.0015, .0015, torso(p) - neck(p))));
  }
  if (part == 3) return HAIR;
  if (part == 2) {
    vec3 h = inHead(p); float x = abs(h.x);
    vec3 c = mix(SKIN, vec3(.93, .50, .42), .32 * exp(-dot(vec2(x - .043, h.y + .026), vec2(x - .043, h.y + .026)) * 5200.));   // cheeks
    if (h.z < .02) return c;
    c = mix(c, vec3(.11, .09, .09), smoothstep(1.15, .85, length(vec2((x - .029) / .0078, (h.y - .008) / .0108))));              // eyes
    c = mix(c, HAIR, .85 * smoothstep(.0035, .0018, abs(h.y - .034 + (x - .029) * (x - .029) * 9.)) * smoothstep(.017, .014, abs(x - .029))); // brows
    return mix(c, vec3(.62, .27, .25), smoothstep(.0032, .0014, abs(h.y + .049 - x * x * 9.)) * smoothstep(.0205, .017, x));       // a small smile
  }
  if (part < 6) {
    int i = (part - 4) * 4; vec3 a = uArm[i], b = uArm[i + 1], c = uArm[i + 2];
    if (min(cone(p, b, c, .034, .0225), cone(p, c, uArm[i + 3], .0225, .018)) < cone(p, a, b, .044, .034)) return SKIN; // below the elbow
    return mix(SHIRT, SKIN, smoothstep(.60, .63, dot(p - a, b - a) / dot(b - a, b - a)));
  }
  if (part < 8) { int i = (part - 6) * 5; vec3 a = uLeg[i + 1], b = uLeg[i + 2]; return mix(TROUSERS, SKIN, smoothstep(.70, .72, dot(p - a, b - a) / dot(b - a, b - a))); }
  int i = (part - 8) * 5; return mix(vec3(1., .52, .40), SHOE, smoothstep(-.016, -.012, p.y - min(uLeg[i + 3].y, uLeg[i + 4].y)));
}

const int FLOOR = 0, WAY = 1, SURFACE = 2, SHADOW = 3, CORNERS = 4, READY = 5;

void main() {
  vec3 ray = rayAt(gl_FragCoord.xy), light = normalize(uRight * -.55 + vec3(0, .85, 0) - uAhead * .62), ground = vec3(9);
  vec4 first = texelFetch(uFirst, ivec2(gl_FragCoord.xy) / BLOCK, 0), result = vec4(0);
  // The floor: a glowing ring that fills with time
  float ring = 0.;
  if (ray.y < 0.) {
    ground = uEye - ray * (uEye.y / ray.y); float r = length(ground.xz), w = min(fwidth(r), .02);
    float line = smoothstep(.0085 + w, .0085, abs(r - .43)) * step(r, .7), glow = exp(-pow((r - .43) / .055, 2.)) * .34, turn = fract(atan(ground.x, ground.z) / 6.2832 + 1.);
    float on = smoothstep(uDone + .004, uDone - .004, turn), full = step(.999, uDone), soft = max(full, smoothstep(uDone + .03, uDone - .03, turn) * smoothstep(0., .04, turn));
    ring = (line * mix(.20, 1., on) + glow * mix(.20, 1., soft)) * uRing;
  }

  // One loop does all the measuring. So body() is in the program only once, and the program is ready much sooner.
  int after = first.a > .5 ? WAY : READY, job = dot(ground.xz, ground.xz) < .384 ? FLOOR : after, turn = 0;
  float t = mix(uRange.x, uRange.y, first.r + first.g / 255.), nearest = t, edge = 1e3, pixel = 1.5 / (uSize.y * uZoom), dark = 0., cover = 0., sun = 1., walk = .02, corner = 0., k = 1.;
  vec3 q = job == FLOOR ? ground + vec3(0, .012, 0) : uEye + ray * t, p = q, n = vec3(0), e = vec3(-1, -1, 1); int part = 0;
  for (int i = uZero; i < 62; i++) {
    if (job == READY) break;
    vec2 found = body(q); float d = found.x; turn++;
    if (job == FLOOR) {
      dark = exp(-max(d, 0.) * 17.) * .62 + exp(-dot(ground.xz, ground.xz) * 13.) * .28;
      job = after; turn = 0; q = uEye + ray * t;
    } else if (job == WAY) {
      if (d < edge * t * pixel) { edge = d / (t * pixel); nearest = t; }
      bool hit = d < .0011;
      if (hit || t > uRange.y || turn > 42) {
        cover = hit ? 1. : clamp(1. - edge, 0., 1.); p = uEye + ray * nearest; part = int(found.y);
        job = cover > .02 ? SURFACE : READY; turn = 0; q = p + e * .0012;
      } else { t += d * .93; q = uEye + ray * t; }
    } else if (job == SURFACE) {
      n += e * d; e = turn == 1 ? vec3(-1, 1, -1) : turn == 2 ? vec3(1, -1, -1) : vec3(1); q = p + e * .0012; part = int(found.y);
      if (turn == 4) { n = normalize(n); turn = 0; job = dot(n, light) > 0. ? SHADOW : CORNERS; q = p + n * (job == SHADOW ? .004 : .034) + (job == SHADOW ? light * walk : vec3(0)); }
    } else if (job == SHADOW) {
      sun = min(sun, 9. * d / walk); walk += clamp(d, .032, .16); q = p + n * .004 + light * walk;
      if (turn == 7 || sun < .02 || walk > .9) { job = CORNERS; turn = 0; q = p + n * .034; }
    } else {
      corner += (.034 * float(turn) - d) * k; k *= .7; q = p + n * .034 * float(turn + 1);
      if (turn == 3) job = READY;
    }
  }

  result = vec4(vec3(.44, .95, .78) * ring, ring * .9); result += vec4(vec3(0), dark) * (1. - result.a);
  if (cover > .02) {
    vec3 c = paint(p, part);
    float key = max(dot(n, light), 0.) * clamp(sun, 0., 1.), sky = .5 + .5 * n.y, open = clamp(1. - 3.4 * corner, 0., 1.), rim = pow(clamp(1. + dot(n, ray), 0., 1.), 3.2);
    vec3 lit = c * (key * vec3(1.22, 1.12, 1.00) + (.34 + .30 * sky) * open * vec3(.72, .92, 1.05) + max(dot(n, -light), 0.) * .10 * vec3(.5, 1., .8));
    lit += pow(max(dot(reflect(ray, n), light), 0.), 26.) * .16 * key;
    for (int i = 0; i < 4; i++) { float reach = distance(p, uFeel[i].xyz) / uFeelSize[i]; float f = uFeel[i].w * exp(-reach * reach) * (.80 + .20 * sin(uTime * 3.2)); lit = mix(lit, vec3(1., .40, .26) * (.55 + .75 * dot(lit, vec3(.34))), clamp(f, 0., .88)); lit += vec3(.42, .11, .04) * f * .45; }
    lit += rim * open * vec3(.32, .85, .68) * .62;
    lit = pow(lit / (1. + lit * .16), vec3(.90));
    result = vec4(lit * cover, cover) + result * (1. - cover);
  }
  color = result * mix(1., smoothstep(0., .17, gl_FragCoord.y / uSize.y), uClose); // a close look ends softly
}`;
