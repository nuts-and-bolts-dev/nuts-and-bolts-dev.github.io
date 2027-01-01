// The rusty nut in the hero: one ray-marched fragment shader, no dependencies.
// It is drawn only when the nut moves. Scrolling threads it along the bolt.
// Without WebGL (or on a software renderer) the still image in the page stays.
(() => {
  const canvas = document.querySelector("[data-nut]");
  if (!canvas) return;
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return;

  const vertex = `
    attribute vec2 p;
    void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

  const fragment = `
    precision highp float;
    uniform vec2 size;
    uniform float travel;

    const float TAU = 6.2831853;
    const float PITCH = 0.27;    // the bolt's thread, and the nut's advance per turn
    const float BOLT = 0.62;     // bolt radius
    const float HALF = 0.5;      // half the nut's height
    const float TIP = -2.45;     // where the bolt ends

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }
    float noise(vec3 x) {
      vec3 i = floor(x), f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float fbm(vec3 p) {
      float a = 0.5, s = 0.0;
      for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
      return s;
    }
    float smax(float a, float b, float k) {
      float h = max(k - abs(a - b), 0.0) / k;
      return max(a, b) + h * h * k * 0.25;
    }
    mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

    // A point in the nut's own space: it turns once per pitch it travels.
    vec3 inNut(vec3 p) {
      p.y -= travel;
      p.xz = rot(-TAU * travel / PITCH) * p.xz;
      return p;
    }
    float nut(vec3 p) {
      vec3 q = inNut(p);
      vec2 h = abs(q.xz);
      float r = length(q.xz);
      float y = abs(q.y);
      float d = max(h.y, h.x * 0.8660254 + h.y * 0.5) - 1.0;
      d = smax(d, y - HALF, 0.05);
      d = smax(d, r * 0.5 + y * 0.8660254 - (0.51 + 0.8660254 * HALF), 0.03);
      d = smax(d, BOLT + 0.004 - r, 0.03);
      return smax(d, (BOLT + 0.07 - r + (y - HALF)) * 0.7071, 0.03);
    }
    float bolt(vec3 p) {
      float r = length(p.xz);
      float turn = fract(p.y / PITCH - atan(p.z, p.x) / TAU);
      float ridge = smoothstep(0.08, 0.92, abs(turn - 0.5) * 2.0);
      float d = r - BOLT + 0.1 * ridge;
      return smax(d, (r - p.y) * 0.7071 - (BOLT - 0.14 - TIP) * 0.7071, 0.03);
    }
    float scene(vec3 p) {
      float b = max(bolt(p), TIP - p.y);
      return min(b, nut(p));
    }
    vec3 normal(vec3 p) {
      vec2 e = vec2(0.0015, -0.0015);
      return normalize(e.xyy * scene(p + e.xyy) + e.yyx * scene(p + e.yyx) +
                       e.yxy * scene(p + e.yxy) + e.xxx * scene(p + e.xxx));
    }
    float shadow(vec3 p, vec3 l) {
      float s = 1.0, t = 0.04;
      for (int i = 0; i < 24; i++) {
        float d = scene(p + l * t);
        s = min(s, 9.0 * d / t);
        t += clamp(d, 0.03, 0.25);
        if (s < 0.01 || t > 3.0) break;
      }
      return clamp(s, 0.0, 1.0);
    }
    float occlusion(vec3 p, vec3 n) {
      float o = 0.0, w = 1.0;
      for (int i = 1; i < 5; i++) {
        float h = 0.07 * float(i);
        o += (h - scene(p + n * h)) * w;
        w *= 0.65;
      }
      return clamp(1.0 - 1.9 * o, 0.0, 1.0);
    }
    // A plain studio: bright above, a strip light to the left, a dark floor.
    vec3 studio(vec3 d) {
      float sky = smoothstep(-0.5, 0.9, d.y);
      float strip = smoothstep(0.55, 0.8, dot(d, normalize(vec3(-0.8, 0.25, 0.55))));
      return mix(vec3(0.1, 0.105, 0.11), vec3(0.78, 0.82, 0.85), sky) + strip * 0.9;
    }

    void main() {
      vec2 uv = (2.0 * gl_FragCoord.xy - size) / size.y;
      vec3 eye = vec3(0.0, 0.0, 9.5);
      vec3 ray = normalize(vec3(uv * 0.29, -1.0));
      vec3 light = normalize(vec3(-0.55, 0.75, 0.65));

      // Tilt the bolt by turning the camera and the lights round it.
      mat2 lean = rot(-0.5), nod = rot(-0.52);
      eye.xy = lean * eye.xy;   ray.xy = lean * ray.xy;   light.xy = lean * light.xy;
      eye.yz = nod * eye.yz;    ray.yz = nod * ray.yz;    light.yz = nod * light.yz;

      // Skip the rays that pass outside the nut's widest circle.
      float a = dot(ray.xz, ray.xz), b = dot(eye.xz, ray.xz), c = dot(eye.xz, eye.xz) - 1.5;
      float disc = b * b - a * c;
      if (disc < 0.0) { gl_FragColor = vec4(0.0); return; }
      float t = max((-b - sqrt(disc)) / a, 0.0), end = (-b + sqrt(disc)) / a;

      float pixel = 0.58 / size.y, near = 1e3;
      bool hit = false;
      for (int i = 0; i < 110; i++) {
        float d = scene(eye + ray * t);
        near = min(near, d / (pixel * t));
        if (d < 0.0008) { hit = true; break; }
        t += d * 0.72;
        if (t > end) break;
      }
      float alpha = hit ? 1.0 : clamp(1.0 - near, 0.0, 1.0);
      if (alpha <= 0.0) { gl_FragColor = vec4(0.0); return; }

      vec3 p = eye + ray * t, n = normal(p), color;
      float ao = occlusion(p, n);
      bool isNut = nut(p) < bolt(p);

      if (isNut) {
        vec3 q = inNut(p);
        float broad = fbm(q * 1.9 + 3.0), fine = fbm(q * 9.0), grit = noise(q * 46.0);
        float bump = 0.012;
        vec3 g = vec3(fbm((q + vec3(bump,0,0)) * 9.0), fbm((q + vec3(0,bump,0)) * 9.0),
                      fbm((q + vec3(0,0,bump)) * 9.0)) - fine;
        g.xz = rot(TAU * travel / PITCH) * g.xz;
        n = normalize(n - g * 1.5);

        float rust = smoothstep(0.31, 0.45, broad + (fine - 0.5) * 0.45);
        float fresh = smoothstep(0.51, 0.66, broad * 0.6 + fine * 0.5);
        vec3 iron = vec3(0.05, 0.043, 0.04);
        vec3 brown = mix(vec3(0.17, 0.05, 0.018), vec3(0.36, 0.1, 0.022), fine);
        vec3 base = mix(iron, brown, rust);
        base = mix(base, vec3(0.66, 0.095, 0.008), fresh * 0.9);
        base *= 0.72 + 0.5 * grit;

        float key = max(dot(n, light), 0.0) * shadow(p + n * 0.01, light);
        vec3 mirror = studio(reflect(ray, n));
        float gloss = mix(0.13, 0.02, max(rust, fresh));
        color = base * (key * 1.9 + studio(n) * 0.7 * ao) + mirror * gloss * ao;
      } else {
        float spangle = noise(p * 7.0) * 0.5 + noise(p * 19.0) * 0.5;
        float key = max(dot(n, light), 0.0) * shadow(p + n * 0.01, light);
        vec3 zinc = vec3(0.5, 0.53, 0.55) * (0.82 + 0.3 * spangle);
        color = zinc * (studio(reflect(ray, n)) * 0.75 + key * 0.75) * mix(0.25, 1.0, ao);
        // Rust bleeds from the nut onto the thread next to it.
        float bleed = smoothstep(0.75, 0.0, abs(p.y - travel) - HALF) * smoothstep(0.42, 0.62, fbm(p * 4.0));
        color = mix(color, color * vec3(0.95, 0.4, 0.16), bleed * 0.8);
      }
      color = color / (1.0 + color * 0.35);
      color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
      gl_FragColor = vec4(color * alpha, alpha);
    }`;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const size = gl.getUniformLocation(program, "size");
  const travel = gl.getUniformLocation(program, "travel");

  const START = 0.55; // where the nut rests at the top of the page; the still matches it
  const RUN = 1.7; // how far scrolling past the hero takes it
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const hero = canvas.closest("section");
  let at = still.matches || scrollY > 0 ? null : START + 1.0;
  let frame = 0;

  const goal = () =>
    still.matches ? START : START - RUN * Math.min(1, Math.max(0, scrollY / hero.offsetHeight));

  function draw() {
    frame = 0;
    const to = goal();
    at = at === null || Math.abs(to - at) < 0.0008 ? to : at + (to - at) * 0.075;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    gl.uniform1f(travel, at);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.parentElement.classList.add("is-live");
    if (at !== to) request();
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    request();
  }

  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    canvas.parentElement.classList.remove("is-live");
  });
  new ResizeObserver(resize).observe(canvas);
  addEventListener("scroll", request, { passive: true });
  still.addEventListener("change", request);
})();
