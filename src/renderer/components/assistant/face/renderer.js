/**
 * The agent's 3D colored abstract face, drawn live in WebGL2 as a raymarched
 * signed distance field with linear-space studio PBR lighting, procedural
 * softbox reflections, subsurface warmth, ACES filmic tone mapping, and
 * smoothly morphing inlaid expressions (blinks, winks, happy arcs, curious
 * tilts, and subtle smiles).
 *
 * One shared WebGL2 context serves every mark on screen: live marks copy each
 * frame out into a 2D canvas, while static marks cache a single supersampled
 * PNG data URL per look and size.
 */

export const SHAPE_IDS = [
    'squircle',
    'orb',
    'triangle',
    'pebble',
    'arch',
    'hex',
    'diamond',
    'clover',
    'spark',
    'halo',
];

export const FINISH_IDS = ['satin', 'gloss', 'glass'];

const SHAPE_INDEX = Object.fromEntries(SHAPE_IDS.map((id, i) => [id, i]));
const FINISH_INDEX = Object.fromEntries(FINISH_IDS.map((id, i) => [id, i]));

/** Gentle resting pose: subtle three-quarter turn so 3D bevels and studio reflections read immediately. */
export const REST = { yaw: 14, pitch: 5, roll: 0 };

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
    vUv = aPos;
    gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform int uShape;
uniform int uFinish;
uniform float uYaw;
uniform float uPitch;
uniform float uRoll;
uniform vec2 uGaze;
uniform vec2 uBlink;      // (left, right) 0..1 independent blink/wink
uniform float uHappy;     // 0..1 morph eyes into soft upward joy arcs
uniform float uCuriosity; // -1..1 asymmetric curious eye sizing & lift
uniform float uSmile;     // 0..1 subtle minimal smile curve
uniform float uSquish;    // -0.15..0.15 gentle spring squash/stretch on click
uniform float uSmall;     // 0..1 small-icon legibility boost
uniform float uMono;      // 1.0 for monochrome UI chrome marks
uniform vec3 uColorFrom;
uniform vec3 uColorTo;
uniform vec3 uColorDeep;
uniform vec3 uEyeColor;
uniform vec3 uMonoColor;

const float PI = 3.14159265359;

float smin(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
}

float smax(float a, float b, float k) {
    return -smin(-a, -b, k);
}

mat2 rot2(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
}

float sdRoundBox(vec3 p, vec3 b, float r) {
    vec3 q = abs(p) - b;
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdEllipsoid(vec3 p, vec3 r) {
    float k0 = length(p / r);
    float k1 = length(p / (r * r));
    return k0 * (k0 - 1.0) / max(k1, 1e-4);
}

float sdTorus(vec3 p, vec2 t) {
    vec2 q = vec2(length(p.xz) - t.x, p.y);
    return length(q) - t.y;
}

// 2D exact regular hexagon (flat top/bottom)
float sdHex2D(vec2 p, float r) {
    const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
    p = abs(p);
    p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
    p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
    return length(p) * sign(p.y);
}

// 2D exact equilateral triangle pointing upward, centered optically
float sdEquilateralTri2D(vec2 p, float r) {
    const float k = 1.73205080757; // sqrt(3)
    p.x = abs(p.x) - r;
    p.y = p.y + r / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) * 0.5;
    p.x -= clamp(p.x, -2.0 * r, 0.0);
    return -length(p) * sign(p.y);
}

// 2D rounded extrusion with soft pillowed front/back bevel
float sdExtrudePillow(float d2d, float z, float halfDepth, float bevel) {
    vec2 w = vec2(d2d, abs(z) - halfDepth);
    return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - bevel;
}

float sdSeg2D(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    return length(pa - ba * h);
}

float sdArc2D(vec2 p, vec2 sc, float ra, float rb) {
    p.x = abs(p.x);
    return ((sc.y * p.x > sc.x * p.y) ? length(p - sc * ra) : abs(length(p) - ra)) - rb;
}

// Core sculptural 3D body SDF (10 refined industrial-design silhouettes)
float sdCoreBody(vec3 p) {
    // Subtle spring squash & stretch during interactive click reactions
    float sx = 1.0 + uSquish;
    float sy = 1.0 - uSquish * 0.85;
    vec3 sp = vec3(p.x / sx, p.y / sy, p.z / (1.0 + uSquish * 0.35));

    if (uShape == 0) {
        // Squircle: continuous superellipsoid cushion (Apple / studio hardware feel)
        vec3 q = abs(sp) / vec3(0.75, 0.75, 0.56);
        float k = 3.2;
        float r = pow(pow(q.x, k) + pow(q.y, k) + pow(q.z, k), 1.0 / k);
        // Scale gradient back cleanly for exact raymarch steps
        return (r - 1.0) * 0.56;
    }
    if (uShape == 1) {
        // Orb: pure sculpted sphere
        return length(sp) - 0.75;
    }
    if (uShape == 2) {
        // Triangle: precision-rounded sculptural 3D equilateral triangle prism with smooth pillowed dome
        vec3 q = sp - vec3(0.0, -0.07, 0.0);
        float d2 = sdEquilateralTri2D(q.xy, 0.64) - 0.14;
        float tri = sdExtrudePillow(d2, q.z, 0.25, 0.17);
        float puff = sdEllipsoid(q - vec3(0.0, 0.06, 0.0), vec3(0.84, 0.78, 0.56));
        return mix(tri, puff, 0.24);
    }
    if (uShape == 3) {
        // Pebble: sleek organic wide ceramic stone
        vec3 q = abs(sp) / vec3(0.84, 0.62, 0.52);
        float k = 2.6;
        float r = pow(pow(q.x, k) + pow(q.y, k) + pow(q.z, k), 1.0 / k);
        return (r - 1.0) * 0.50;
    }
    if (uShape == 4) {
        // Arch: pure architectural dome seamlessly meeting a grounded beveled base
        vec3 q = sp - vec3(0.0, -0.02, 0.0);
        vec2 top = vec2(q.x, max(q.y - 0.06, 0.0));
        float dArch2D = length(top) - 0.58;
        float dBottom = -q.y - 0.56;
        float d2D = smax(dArch2D, dBottom, 0.20);
        float extrude = sdExtrudePillow(d2D, q.z, 0.28, 0.16);
        float puff = sdEllipsoid(q, vec3(0.76, 0.76, 0.54));
        return mix(extrude, puff, 0.18);
    }
    if (uShape == 5) {
        // Hex: precision-chamfered 3D rounded hexagon puck
        float d2 = sdHex2D(sp.xy, 0.60) - 0.05;
        float hex = sdExtrudePillow(d2, sp.z, 0.27, 0.15);
        float puff = sdEllipsoid(sp, vec3(0.80, 0.80, 0.54));
        return mix(hex, puff, 0.14);
    }
    if (uShape == 6) {
        // Diamond: precision beveled 3D rounded gem lozenge
        vec3 q = sp;
        q.xy = rot2(PI * 0.25) * q.xy;
        vec3 a = abs(q) / vec3(0.72, 0.72, 0.50);
        float k = 3.2;
        float r = pow(pow(a.x, k) + pow(a.y, k) + pow(a.z, k), 1.0 / k);
        return (r - 1.0) * 0.48;
    }
    if (uShape == 7) {
        // Clover: architectural 4-lobe sculpted quatrefoil
        vec3 q = sp;
        q.xy = abs(q.xy);
        float lobe = sdEllipsoid(q - vec3(0.27, 0.27, 0.0), vec3(0.41, 0.41, 0.42));
        float core = sdEllipsoid(sp, vec3(0.56, 0.56, 0.50));
        return smin(lobe, core, 0.20);
    }
    if (uShape == 8) {
        // Spark: refined sculpted 4-point star cushion
        float hBar = sdEllipsoid(sp, vec3(0.84, 0.40, 0.46));
        float vBar = sdEllipsoid(sp, vec3(0.40, 0.84, 0.46));
        float core = sdEllipsoid(sp, vec3(0.55, 0.55, 0.52));
        return smin(smin(hBar, vBar, 0.20), core, 0.16);
    }
    // 9: Halo core sphere (compact to frame the sleek tilted Saturn ring)
    return length(sp) - 0.54;
}

float sdHaloRing(vec3 p) {
    if (uShape != 9) return 1e5;
    vec3 q = p;
    q.xy = rot2(-0.30) * q.xy;
    q.yz = rot2(0.36) * q.yz;
    // Sleek flattened elliptic cross-section ring
    vec2 t = vec2(length(q.xz) - 0.84, q.y * 1.45);
    return (length(t) - 0.062) / 1.45;
}

// Parametric 2D SDF for one minimal expressive eye (smoothly morphs pill <-> blink <-> happy arc)
float sdSingleEye(vec2 p, float blink, float happy, float sizeMul) {
    vec2 q = p / sizeMul;

    // 1. Sleek rounded vertical pill eye -> smoothly compresses to a clean horizontal line on blink
    float h = mix(0.088, 0.002, blink);
    float w = mix(0.0, 0.042, blink);
    float r = mix(0.056, 0.020, blink);
    float pill = sdSeg2D(q, vec2(-w, -h), vec2(w, h)) - r;

    if (happy < 0.01) return pill * sizeMul;

    // 2. Soft joyful upward crescent arc (^), morphing smoothly via happy factor
    vec2 aq = q - vec2(0.0, -0.025);
    float arc = sdArc2D(aq, vec2(sin(1.06), cos(1.06)), 0.095, 0.028);
    // Blend cleanly so intermediate frames stay organic
    return mix(pill, arc, smoothstep(0.0, 1.0, happy)) * sizeMul;
}

// Complete parametric facial SDF on the front face (normalized local coordinates)
float evalFaceSDF(vec3 pL) {
    if (pL.z < 0.04) return 1e5;

    float eyeScale = mix(1.0, 1.16, uSmall);
    vec2 offset = vec2(0.0, 0.01);
    if (uShape == 2) {
        // Triangle: optically centered inside the wide lower body
        eyeScale *= 0.94;
        offset = vec2(0.0, -0.09);
    } else if (uShape == 3) {
        eyeScale *= 0.94;
        offset = vec2(0.0, 0.01);
    } else if (uShape == 4) {
        offset = vec2(0.0, 0.05);
    } else if (uShape == 9) {
        eyeScale *= 0.77;
    }

    vec2 q = (pL.xy - offset - uGaze * (uShape == 9 ? 0.72 : 1.0)) / eyeScale;

    float cur = clamp(uCuriosity, -1.0, 1.0);
    float lScale = 1.0 + max(cur, 0.0) * 0.22 - max(-cur, 0.0) * 0.16;
    float rScale = 1.0 + max(-cur, 0.0) * 0.22 - max(cur, 0.0) * 0.16;
    float lLift = max(cur, 0.0) * 0.026;
    float rLift = max(-cur, 0.0) * 0.026;

    // When winking one eye, morph that eye cleanly into a playful joyful arc
    float winkL = clamp(uBlink.x - uBlink.y, 0.0, 1.0);
    float winkR = clamp(uBlink.y - uBlink.x, 0.0, 1.0);
    float pureBlinkL = max(0.0, uBlink.x - winkL);
    float pureBlinkR = max(0.0, uBlink.y - winkR);

    float dL = sdSingleEye(q - vec2(-0.195, 0.02 + lLift), pureBlinkL, max(uHappy, winkL), lScale);
    float dR = sdSingleEye(q - vec2(0.195, 0.02 + rLift), pureBlinkR, max(uHappy, winkR), rScale);
    float d = min(dL, dR);

    // Subtle minimal smile arc fades in smoothly during joyful / wink reactions
    if (uSmile > 0.01) {
        vec2 sm = q - vec2(0.0, -0.075);
        sm.y = -sm.y;
        float rad = mix(0.06, 0.125, uSmile);
        float thick = mix(0.004, 0.023, uSmile);
        float dSmile = sdArc2D(sm, vec2(sin(0.88), cos(0.88)), rad, thick);
        d = min(d, dSmile);
    }

    return d * eyeScale;
}

// Scene map: core body with whisper-subtle recessed eye dimple + halo ring
vec2 mapScene(vec3 p) {
    float core = sdCoreBody(p);
    // Whisper-subtle 0.006 inlaid dimple where the eyes sit so studio light softly catches the edge
    if (p.z > 0.08 && core < 0.06) {
        float f = evalFaceSDF(p);
        float dimple = smoothstep(0.025, -0.015, f) * 0.0065;
        core += dimple;
    }
    vec2 res = vec2(core, 1.0);
    if (uShape == 9) {
        float ring = sdHaloRing(p);
        if (ring < res.x) res = vec2(ring, 2.0);
    }
    return res;
}

vec3 calcNormal(vec3 p) {
    vec2 e = vec2(0.0015, -0.0015);
    return normalize(
        e.xyy * mapScene(p + e.xyy).x +
        e.yyx * mapScene(p + e.yyx).x +
        e.yxy * mapScene(p + e.yxy).x +
        e.xxx * mapScene(p + e.xxx).x
    );
}

float calcAO(vec3 p, vec3 n) {
    float occ = 0.0;
    float sca = 1.0;
    for (int i = 0; i < 3; i++) {
        float h = 0.028 + 0.08 * float(i);
        float d = mapScene(p + h * n).x;
        occ += max(h - d, 0.0) * sca;
        sca *= 0.65;
    }
    return clamp(1.0 - 2.6 * occ, 0.40, 1.0);
}

// Procedural studio softbox HDRI environment (in linear light!)
vec3 sampleStudioEnv(vec3 R, float rough) {
    // Base studio cyclorama: soft cool ceiling -> gentle horizon -> grounded studio floor
    float up = smoothstep(-0.35, 0.85, R.y);
    vec3 sky = mix(vec3(0.08, 0.09, 0.12), vec3(0.32, 0.36, 0.44), up);

    // Primary overhead-left curved studio softbox (rectangular area reflection, not a Phong dot)
    vec3 sbDir = normalize(vec3(-0.48, 0.68, 0.62));
    vec3 sbRight = normalize(cross(vec3(0.0, 1.0, 0.0), sbDir));
    vec3 sbUp = cross(sbDir, sbRight);
    float dFront = dot(R, sbDir);
    vec2 sbUV = vec2(dot(R, sbRight), dot(R, sbUp)) / max(dFront, 0.15);
    vec2 sbBox = abs(sbUV) - vec2(0.42, 0.24);
    float sbDist = length(max(sbBox, 0.0));
    float sbSoft = mix(0.04, 0.45, rough);
    float softbox1 = step(0.0, dFront) * smoothstep(sbSoft, -0.02, sbDist) * mix(1.85, 0.68, rough);

    // Secondary right rim strip softbox (tall sleek studio accent strip)
    vec3 r2Dir = normalize(vec3(0.76, 0.28, 0.42));
    float d2 = max(dot(R, r2Dir), 0.0);
    float strip = pow(d2, mix(24.0, 4.0, rough)) * mix(0.75, 0.30, rough);

    // Subtle lower-front warm studio bounce card
    float bounce = smoothstep(0.1, -0.7, R.y) * max(R.z * 0.5 + 0.5, 0.0) * 0.18;

    return sky + vec3(1.0, 0.99, 0.97) * softbox1 + vec3(0.82, 0.90, 1.0) * strip + vec3(0.28, 0.26, 0.30) * bounce;
}

// ACES Filmic tone mapping (keeps highlights creamy and colors rich)
vec3 acesFilm(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

mat3 headRotation(float yawDeg, float pitchDeg, float rollDeg) {
    float a = radians(yawDeg);
    float b = radians(pitchDeg);
    float g = radians(rollDeg);
    float ca = cos(a), sa = sin(a);
    float cb = cos(b), sb = sin(b);
    float cg = cos(g), sg = sin(g);
    mat3 ry = mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca);
    mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cb, sb, 0.0, -sb, cb);
    mat3 rz = mat3(cg, sg, 0.0, -sg, cg, 0.0, 0.0, 0.0, 1.0);
    return rz * rx * ry;
}

void main() {
    vec2 uv = vUv;
    vec3 ro = vec3(0.0, 0.0, 3.85);
    vec3 rd = normalize(vec3(uv * 0.95, -3.55));

    mat3 rot = headRotation(uYaw, uPitch, uRoll);
    mat3 invRot = transpose(rot);

    vec3 roL = invRot * ro;
    vec3 rdL = invRot * rd;

    // Bounding sphere quick reject
    float bDot = dot(roL, rdL);
    float cDot = dot(roL, roL) - 1.16 * 1.16;
    float disc = bDot * bDot - cDot;
    if (disc < 0.0) {
        fragColor = vec4(0.0);
        return;
    }

    float tMin = max(0.0, -bDot - sqrt(disc));
    float tMax = -bDot + sqrt(disc);
    float t = tMin;
    float mat = 0.0;
    bool hit = false;

    for (int i = 0; i < 44; i++) {
        vec3 p = roL + rdL * t;
        vec2 h = mapScene(p);
        if (h.x < 0.0012) {
            mat = h.y;
            hit = true;
            break;
        }
        t += h.x;
        if (t > tMax) break;
    }

    if (!hit) {
        fragColor = vec4(0.0);
        return;
    }

    vec3 pL = roL + rdL * t;
    vec3 nL = calcNormal(pL);
    vec3 N = normalize(rot * nL);
    vec3 V = -rd;
    vec3 R = reflect(-V, N);
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    float ao = calcAO(pL, nL);

    // Evaluate crisp flush inlaid facial mask on the core body (never on halo ring)
    float faceD = (mat < 1.5) ? evalFaceSDF(pL) : 1e5;
    float aa = max(0.005, fwidth(uv.x) * 1.6);
    float eyeMask = 1.0 - smoothstep(-aa, aa, faceD);
    // Subtle soft ambient occlusion ring immediately surrounding the inlaid eyes
    float eyeRimAO = (1.0 - smoothstep(-0.005, 0.032, faceD)) * (1.0 - eyeMask) * 0.14;

    // Convert palette to linear space for physically accurate shading
    vec3 linFrom = pow(max(uColorFrom, vec3(0.001)), vec3(2.2));
    vec3 linTo = pow(max(uColorTo, vec3(0.001)), vec3(2.2));
    vec3 linDeep = pow(max(uColorDeep, vec3(0.001)), vec3(2.2));
    vec3 linEye = pow(max(uEyeColor, vec3(0.001)), vec3(2.2));

    float baseLum = dot(uColorFrom, vec3(0.2126, 0.7152, 0.0722));
    bool isLightBody = baseLum > 0.66;
    bool isDarkBody = baseLum < 0.06;

    vec3 keyDir = normalize(vec3(-0.46, 0.72, 0.78));
    vec3 fillDir = normalize(vec3(0.72, -0.22, 0.54));
    vec3 backDir = normalize(vec3(0.25, 0.58, -0.78));

    float NdotL = max(dot(N, keyDir), 0.0);
    float wrap = clamp(dot(N, keyDir) * 0.5 + 0.5, 0.0, 1.0);
    float fill = max(dot(N, fillDir), 0.0);
    float fresnel5 = pow(1.0 - NdotV, 5.0);
    float fresnel3 = pow(1.0 - NdotV, 3.0);

    // Directional color depth across the 3D form (linear space gradient)
    float gradT = clamp(N.y * 0.44 - N.x * 0.24 + 0.50, 0.0, 1.0);
    vec3 albedo = mix(linFrom, linTo, smoothstep(0.12, 0.90, gradT));
    if (mat > 1.5) {
        // Halo ring: slightly brighter anodized metallic-pearl version of the palette
        albedo = mix(linTo, vec3(0.95), 0.22);
    }

    vec3 col = vec3(0.0);
    float alpha = 1.0;

    if (uMono > 0.5) {
        // Monochrome UI chrome icon: crisp silhouette with subtle 3D tonal shading and cutout eyes
        float tone = mix(0.76, 1.06, wrap) * mix(0.80, 1.0, ao);
        col = uMonoColor * tone;
        alpha = 1.0 - eyeMask;
    } else {
        // Physically-inspired studio shading by material finish
        if (uFinish == 0) {
            // SATIN: luxury soft-touch ceramic / tactile anodized clay with velvety subsurface warmth
            vec3 diffuse = mix(linDeep * 0.85, albedo * 1.12, smoothstep(0.04, 0.94, wrap));
            // Subtle subsurface color scatter through curved shadow edges
            float sss = pow(clamp(dot(-V, keyDir + N * 0.55), 0.0, 1.0), 2.5) * 0.22;
            diffuse += albedo * (fill * 0.16 + sss);
            // Soft wide studio reflection (rough satin clearcoat)
            vec3 envSoft = sampleStudioEnv(R, 0.62);
            float F = 0.035 + 0.28 * fresnel5;
            col = diffuse * mix(0.68, 1.0, ao) + envSoft * mix(albedo, vec3(1.0), 0.72) * F;

            // Gentle sculptural edge framing on bright pearl white so it stands cleanly on white pages
            if (isLightBody) {
                col = mix(col, linDeep * 0.82, fresnel3 * 0.36);
            } else {
                // Delicate luminous rim on colored/obsidian bodies
                col += mix(linTo, vec3(1.0), 0.45) * fresnel3 * (0.14 + 0.12 * max(dot(N, backDir), 0.0));
            }
        } else if (uFinish == 1) {
            // GLOSS: studio lacquered porcelain / polished acrylic with sharp curved softbox reflections
            vec3 diffuse = mix(linDeep * 0.62, albedo * 1.08, smoothstep(0.03, 0.92, wrap));
            diffuse += albedo * fill * 0.14;
            vec3 envSharp = sampleStudioEnv(R, 0.11);
            float sweep = smoothstep(0.18, 0.78, R.y * 0.85 - R.x * 0.50) * 0.24;
            float F = 0.06 + 0.72 * fresnel5;
            col = mix(diffuse, envSharp * 1.18, F * 0.64) * mix(0.64, 1.0, ao);
            // Crisp specular clearcoat pass + sweeping diagonal studio reflection
            col += envSharp * (0.18 + 0.48 * fresnel5) + vec3(0.96, 0.98, 1.0) * sweep * (0.28 + 0.72 * fresnel3);
            if (isLightBody) {
                col = mix(col, linDeep * 0.78, fresnel3 * 0.40);
            } else if (isDarkBody) {
                col += vec3(0.48, 0.54, 0.68) * fresnel3 * 0.34;
            }
        } else {
            // GLASS: vibrant luminous liquid crystal / frosted VisionOS-style colored glass
            vec3 envCrystal = sampleStudioEnv(R, 0.14);
            float glassRim = pow(1.0 - NdotV, 2.1);
            // Rich luminous refracted color core + soft internal translucent glow
            vec3 coreTint = mix(linFrom * 1.22, linTo * 1.38, smoothstep(0.12, 0.90, gradT + 0.16));
            vec3 refracted = coreTint * (0.62 + 0.62 * wrap + 0.22 * fill) + linTo * (0.14 + 0.24 * glassRim);
            vec3 rimCol = mix(linTo * 1.6, vec3(1.0), 0.48);
            col = mix(refracted, rimCol, glassRim * 0.68) + envCrystal * (0.26 + 0.72 * fresnel5);
            if (isLightBody) {
                col = mix(col, linDeep * 0.72, glassRim * 0.36);
            }
            col *= mix(0.84, 1.0, ao);
            alpha = (mat > 1.5)
                ? clamp(0.80 + glassRim * 0.20, 0.0, 1.0)
                : clamp(0.62 + glassRim * 0.38 + length(envCrystal) * 0.12, 0.0, 1.0);
        }

        // Subtle contact AO right around the flush inlaid eye border
        col *= (1.0 - eyeRimAO);

        // Seamless flush inlaid eye shading:
        // Softly luminous pearl-white on colored/dark bodies, or sleek liquid obsidian on white porcelain,
        // with the studio clearcoat gliding right across them so they feel integrated into the 3D object.
        if (eyeMask > 0.001) {
            vec3 eyeBase;
            if (isLightBody) {
                // Sleek glossy obsidian inlaid eyes on white porcelain
                vec3 eyeEnv = sampleStudioEnv(R, 0.12);
                eyeBase = linEye * (0.55 + 0.45 * wrap) + eyeEnv * 0.26;
            } else {
                // Softly luminous OLED-under-ceramic eyes with subtle 3D shading + crisp studio sheen
                vec3 eyeEnv = sampleStudioEnv(R, 0.24);
                eyeBase = linEye * mix(0.84, 1.18, wrap) + eyeEnv * 0.12;
            }
            col = mix(col, eyeBase, eyeMask);
            alpha = mix(alpha, 1.0, eyeMask);
        }

        // ACES Filmic tone mapping + linear -> sRGB gamma
        col = acesFilm(col * 1.12);
        col = pow(col, vec3(1.0 / 2.2));
    }

    // Razor-smooth outer silhouette edge AA
    float edgeMask = smoothstep(0.0, fwidth(uv.x) * 0.9, NdotV);
    alpha *= mix(0.86, 1.0, edgeMask);

    // Premultiplied alpha output
    fragColor = vec4(col * alpha, alpha);
}`;

function compile(gl, vs, fs) {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    return prog;
}

const rgbCache = new Map();

function parseRgb(colour) {
    if (!colour) return [0.188, 0.478, 0.941];
    const cached = rgbCache.get(colour);
    if (cached) return cached;
    let parsed;
    if (colour[0] === '#') {
        const hex = colour.length === 4
            ? `#${colour[1]}${colour[1]}${colour[2]}${colour[2]}${colour[3]}${colour[3]}`
            : colour;
        const v = parseInt(hex.slice(1, 7), 16);
        parsed = [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
    } else {
        const [r = 48, g = 122, b = 240] = (colour.match(/[\d.]+/g) || []).map(Number);
        parsed = [r / 255, g / 255, b / 255];
    }
    if (rgbCache.size >= 64) rgbCache.delete(rgbCache.keys().next().value);
    rgbCache.set(colour, parsed);
    return parsed;
}

function rgbLuminance([r, g, b]) {
    const lin = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function mixRgb(a, b, t) {
    return [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    ];
}

function resolvePalette({ from, to, deep, eye } = {}) {
    const cFrom = parseRgb(from || '#307AF0');
    const cTo = to ? parseRgb(to) : mixRgb(cFrom, [1, 1, 1], 0.34);
    const lum = rgbLuminance(cFrom);
    const isPearl = lum > 0.62;
    const cDeep = deep
        ? parseRgb(deep)
        : (isPearl ? mixRgb(cFrom, [0.52, 0.58, 0.70], 0.48) : mixRgb(cFrom, [0.03, 0.04, 0.10], 0.52));
    const cEye = eye
        ? parseRgb(eye)
        : (isPearl ? [0.07, 0.075, 0.10] : [0.99, 0.995, 1.0]);
    return { cFrom, cTo, cDeep, cEye };
}

function createContext() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const gl = canvas.getContext('webgl2', {
        antialias: false,
        alpha: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        depth: false,
    });
    if (!gl || gl.isContextLost()) return null;

    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        if (shared && shared.canvas === canvas) {
            shared = undefined;
        }
    });

    const prog = compile(gl, VERT_SRC, FRAG_SRC);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);

    const names = [
        'uShape', 'uFinish', 'uYaw', 'uPitch', 'uRoll', 'uGaze',
        'uBlink', 'uHappy', 'uCuriosity', 'uSmile', 'uSquish',
        'uSmall', 'uMono', 'uColorFrom', 'uColorTo', 'uColorDeep',
        'uEyeColor', 'uMonoColor',
    ];
    const u = Object.fromEntries(names.map(n => [n, gl.getUniformLocation(prog, n)]));
    return { canvas, gl, prog, vao, u };
}

let shared;
let releaseTimer = 0;
let createFailedAt = 0;
const RELEASE_IDLE_MS = 10_000;
const RETRY_FAILED_MS = 15_000;
const LEGACY_STORAGE_KEY = 'face.snapshots.v1';
const STORAGE_KEY = 'face.snapshots.v2';
const MAX_STORED_SNAPSHOTS = 24;

function canUseWebgl2() {
    if (shared === null && Date.now() - createFailedAt < RETRY_FAILED_MS) return false;
    return typeof WebGL2RenderingContext !== 'undefined';
}

export function releaseFaceContext() {
    if (releaseTimer) {
        clearTimeout(releaseTimer);
        releaseTimer = 0;
    }
    // Shrink the offscreen WebGL2 and scratch buffers down to 1x1 while
    // keeping the compiled shader program alive: losing the context forces
    // Windows ANGLE/FXC to recompile the 500-line raymarching shader
    // synchronously for 1-3 seconds on the next tab open or hover.
    if (shared) {
        try {
            shared.canvas.width = 1;
            shared.canvas.height = 1;
        } catch {
            // Ignore detached canvas cleanup.
        }
    }
    if (scratch) {
        scratch.width = 0;
        scratch.height = 0;
        scratch = null;
    }
}

function touchContext() {
    if (releaseTimer) clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => {
        releaseTimer = 0;
        releaseFaceContext();
    }, RELEASE_IDLE_MS);
}

function dropShared() {
    if (releaseTimer) {
        clearTimeout(releaseTimer);
        releaseTimer = 0;
    }
    shared = undefined;
}

function getShared() {
    if (shared && shared.gl.isContextLost()) {
        dropShared();
    }
    if (shared === null && Date.now() - createFailedAt >= RETRY_FAILED_MS) {
        shared = undefined;
    }
    if (shared === undefined) {
        try {
            shared = createContext();
            if (!shared) createFailedAt = Date.now();
        } catch (error) {
            console.warn('3D face renderer unavailable:', error);
            shared = null;
            createFailedAt = Date.now();
        }
    }
    if (shared) touchContext();
    return shared;
}

function hasVisiblePixels(canvas) {
    try {
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) return false;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return false;
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 16) return true;
        }
        return false;
    } catch {
        return false;
    }
}

export function whenFaceReady() {
    return Promise.resolve(canUseWebgl2());
}

export function isFaceReady() {
    return canUseWebgl2();
}

/**
 * Draw one 3D colored abstract face into `out`, a 2D canvas, filling it.
 * Supersampled 2x on the shared WebGL2 context and downsampled cleanly.
 */
export function drawFace(out, {
    shape = 'squircle',
    finish = 'satin',
    yaw = REST.yaw,
    pitch = REST.pitch,
    roll = REST.roll,
    gazeX = 0,
    gazeY = 0,
    blinkL = 0,
    blinkR = 0,
    happy = 0,
    curiosity = 0,
    smile = 0,
    squish = 0,
    from = '#307AF0',
    to = '#38D2F2',
    deep = null,
    eye = null,
    mono = false,
    line = '#111111',
    size = 64,
    supersample = null,
} = {}) {
    const s = getShared();
    if (!s || s.gl.isContextLost() || !out || out.width <= 0 || out.height <= 0) return false;
    const { gl, prog, vao, u } = s;

    const scale = supersample ?? (out.width >= 64 ? 1.25 : 1.5);
    const px = Math.min(512, Math.max(24, Math.round(out.width * scale)));
    if (s.canvas.width < px || s.canvas.height < px) {
        const dim = Math.max(256, Math.ceil(px / 64) * 64);
        s.canvas.width = s.canvas.height = dim;
    }

    const H = s.canvas.height;
    gl.enable(gl.SCISSOR_TEST);
    gl.viewport(0, H - px, px, px);
    gl.scissor(0, H - px, px, px);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const pal = resolvePalette({ from, to, deep, eye });
    const monoCol = parseRgb(line);
    const small = Math.max(0, Math.min(1, (28 - size) / 14));

    gl.useProgram(prog);
    gl.uniform1i(u.uShape, SHAPE_INDEX[shape] ?? 0);
    gl.uniform1i(u.uFinish, FINISH_INDEX[finish] ?? 0);
    gl.uniform1f(u.uYaw, yaw);
    gl.uniform1f(u.uPitch, pitch);
    gl.uniform1f(u.uRoll, roll);
    gl.uniform2f(u.uGaze, gazeX, gazeY);
    gl.uniform2f(u.uBlink, blinkL, blinkR);
    gl.uniform1f(u.uHappy, happy);
    gl.uniform1f(u.uCuriosity, curiosity);
    gl.uniform1f(u.uSmile, smile);
    gl.uniform1f(u.uSquish, squish);
    gl.uniform1f(u.uSmall, small);
    gl.uniform1f(u.uMono, mono ? 1.0 : 0.0);
    gl.uniform3fv(u.uColorFrom, pal.cFrom);
    gl.uniform3fv(u.uColorTo, pal.cTo);
    gl.uniform3fv(u.uColorDeep, pal.cDeep);
    gl.uniform3fv(u.uEyeColor, pal.cEye);
    gl.uniform3fv(u.uMonoColor, monoCol);

    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
    if (gl.isContextLost()) {
        dropShared();
        return false;
    }

    const ctx = out.getContext('2d');
    if (!ctx) return false;
    ctx.clearRect(0, 0, out.width, out.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(s.canvas, 0, 0, px, px, 0, 0, out.width, out.height);
    return true;
}

const snapshots = new Map();
const MAX_CACHE = 320;
let scratch = null;
let storageLoaded = false;
let persistTimer = 0;

function isValidSnapshotUrl(value) {
    return typeof value === 'string' && value.startsWith('data:image/png;base64,') && value.length > 100;
}

function loadStoredSnapshots() {
    if (storageLoaded) return;
    storageLoaded = true;
    try {
        // Purge legacy v1 cache that could hold blank transparent PNGs captured
        // while the shared WebGL2 context was lost or evicted.
        localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
        // Ignore storage errors.
    }
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const entries = JSON.parse(raw);
        if (!Array.isArray(entries)) return;
        for (const entry of entries) {
            if (Array.isArray(entry) && typeof entry[0] === 'string' && isValidSnapshotUrl(entry[1])) {
                snapshots.set(entry[0], entry[1]);
            }
        }
    } catch {
        // Storage unavailable or corrupt; fresh snapshots will regenerate.
    }
}

function schedulePersistSnapshots() {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
        persistTimer = 0;
        try {
            const entries = [...snapshots.entries()].slice(-MAX_STORED_SNAPSHOTS);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
        } catch {
            // Quota exceeded or private mode; in-memory cache still works.
        }
    }, 500);
}

function snapshotKey({
    shape = 'squircle',
    finish = 'satin',
    from = '#307AF0',
    to = '#38D2F2',
    deep = null,
    eye = null,
    mono = false,
    size = 18,
    pixels = 36,
} = {}) {
    const px = Math.max(12, Math.round(pixels));
    return mono
        ? `mono|${shape}|${size}|${px}`
        : `${shape}|${finish}|${from}|${to}|${deep || ''}|${eye || ''}|${size}|${px}`;
}

/** Return an already-cached resting PNG without touching WebGL2, or null on a miss. */
export function cachedFaceSnapshot(options = {}) {
    loadStoredSnapshots();
    return snapshots.get(snapshotKey(options)) || null;
}

/**
 * Cached PNG data URL of a still 3D face at rest (colored, or monochrome mask when `mono` is true).
 */
export function faceSnapshot({
    shape = 'squircle',
    finish = 'satin',
    from = '#307AF0',
    to = '#38D2F2',
    deep = null,
    eye = null,
    mono = false,
    size = 18,
    pixels = 36,
} = {}) {
    loadStoredSnapshots();
    const px = Math.max(12, Math.round(pixels));
    const key = snapshotKey({ shape, finish, from, to, deep, eye, mono, size, pixels: px });
    let url = snapshots.get(key);
    if (url) return url;
    if (!getShared()) return null;
    if (!scratch) {
        scratch = document.createElement('canvas');
        scratch.getContext('2d', { willReadFrequently: true });
    }
    scratch.width = scratch.height = px;
    const drawOpts = {
        shape,
        finish,
        from,
        to,
        deep,
        eye,
        mono,
        line: '#ffffff',
        size,
        supersample: 2,
    };
    let ok = drawFace(scratch, drawOpts) && hasVisiblePixels(scratch);
    if (!ok) {
        // Recover once from a silently wedged or evicted WebGL2 context.
        dropShared();
        if (getShared()) {
            ok = drawFace(scratch, drawOpts) && hasVisiblePixels(scratch);
        }
    }
    if (!ok) return null;
    url = scratch.toDataURL('image/png');
    if (!isValidSnapshotUrl(url)) return null;
    if (snapshots.size >= MAX_CACHE) {
        const oldest = snapshots.keys().next().value;
        snapshots.delete(oldest);
    }
    snapshots.set(key, url);
    schedulePersistSnapshots();
    return url;
}
