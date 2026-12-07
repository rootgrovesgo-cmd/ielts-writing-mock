/*! Dinggao stage — WebGL2 soft refraction field for speaking practice.
 * Pointer follow with exponential damping; idle seamless loop after ~5s.
 * Graceful CSS fallback when WebGL2 is unavailable.
 */
(function (global) {
  "use strict";

  var IDLE_MS = 5000;
  var DAMP = 0.085;
  var IDLE_BLEND_DAMP = 0.045;

  var VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main(){
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  var FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_ptr;
uniform float u_idle;

float hash(vec2 p){
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p){
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}

void main(){
  vec2 uv = v_uv;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Idle orbit softly wanders; interactive pointer damps in.
  float t = u_time * 0.22;
  vec2 idlePtr = vec2(
    0.52 + 0.18 * sin(t * 0.71) + 0.08 * sin(t * 1.37 + 1.2),
    0.42 + 0.16 * cos(t * 0.63) + 0.07 * sin(t * 1.11 + 0.4)
  );
  vec2 ptr = mix(u_ptr, idlePtr, u_idle);
  vec2 ptrP = (ptr - 0.5) * vec2(aspect, 1.0);

  // Soft refractive warp field
  float n1 = fbm(p * 1.7 + vec2(t * 0.15, -t * 0.11));
  float n2 = fbm(p * 2.4 - vec2(t * 0.09, t * 0.13) + 3.1);
  vec2 warp = vec2(n1 - 0.5, n2 - 0.5) * 0.045;

  // Glass slab caustics — scarce ice-blue / cobalt focus near pointer
  float dPtr = length(p + warp - ptrP * 0.85);
  float focus = exp(-dPtr * dPtr * 7.5);
  float rim = exp(-pow(abs(dPtr - 0.22), 2.0) * 80.0);

  float slabA = exp(-length(p + warp * 1.4 + vec2(-0.35, 0.18)) * 3.2);
  float slabB = exp(-length(p - warp * 1.1 + vec2(0.42, -0.28)) * 2.6);
  float glass = clamp(slabA * 0.55 + slabB * 0.4 + focus * 0.9, 0.0, 1.0);

  // Slight chromatic aberration on glass edges
  float ab = (focus * 0.35 + rim * 0.55) * 0.012;
  vec2 dir = normalize(p + vec2(0.001));
  float nR = fbm(p + warp + dir * ab + 1.7);
  float nG = fbm(p + warp + 2.3);
  float nB = fbm(p + warp - dir * ab + 4.1);

  vec3 stage = vec3(0.0196, 0.0235, 0.0314); // #050608-ish
  vec3 ice = vec3(0.55, 0.78, 0.95);
  vec3 cobalt = vec3(0.22, 0.42, 0.78);

  float sheen = pow(clamp(glass, 0.0, 1.0), 1.35);
  vec3 tint = mix(ice, cobalt, clamp(nG * 0.55 + focus * 0.45, 0.0, 1.0));

  vec3 col = stage;
  col += tint * sheen * 0.085;
  col += ice * focus * 0.07;
  col += cobalt * rim * 0.045;
  // micro grain / optical noise
  float grain = (hash(uv * u_res * 0.35 + u_time) - 0.5) * 0.012;
  col += vec3(nR, nG, nB) * 0.012 + grain;

  // vignette keeps edges quiet
  float vig = smoothstep(1.25, 0.15, length(p * vec2(0.92, 1.05)));
  col *= mix(0.82, 1.0, vig);

  outColor = vec4(col, 1.0);
}`;

  function prefersReducedMotion() {
    return global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function createFallback(host) {
    var el = document.createElement("div");
    el.className = "dinggao-stage-fallback";
    el.setAttribute("aria-hidden", "true");
    host.appendChild(el);
    return {
      canvas: null,
      resize: function () {},
      destroy: function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      },
    };
  }

  function mountDinggaoStage(host, opts) {
    opts = opts || {};
    if (!host) return null;
    if (host.querySelector(".dinggao-stage-canvas, .dinggao-stage-fallback")) {
      return null;
    }

    if (prefersReducedMotion() || !global.WebGL2RenderingContext) {
      return createFallback(host);
    }

    var canvas = document.createElement("canvas");
    canvas.className = "dinggao-stage-canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);

    var gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl) {
      host.removeChild(canvas);
      return createFallback(host);
    }

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    var vs = compile(gl.VERTEX_SHADER, VERT);
    var fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) {
      host.removeChild(canvas);
      return createFallback(host);
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      host.removeChild(canvas);
      return createFallback(host);
    }
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 1, -1, -1, 1,
      -1, 1, 1, -1, 1, 1,
    ]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var uRes = gl.getUniformLocation(prog, "u_res");
    var uTime = gl.getUniformLocation(prog, "u_time");
    var uPtr = gl.getUniformLocation(prog, "u_ptr");
    var uIdle = gl.getUniformLocation(prog, "u_idle");

    var dpr = Math.min(global.devicePixelRatio || 1, 1.75);
    var targetPtr = { x: 0.72, y: 0.38 };
    var curPtr = { x: 0.72, y: 0.38 };
    var idleAmount = 0;
    var idleTarget = 0;
    var lastMove = performance.now();
    var start = performance.now();
    var raf = 0;
    var alive = true;

    function resize() {
      var w = Math.max(1, host.clientWidth || global.innerWidth || 1);
      var h = Math.max(1, host.clientHeight || global.innerHeight || 1);
      var pw = Math.round(w * dpr);
      var ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
        canvas.style.width = w + "px";
        canvas.style.height = h + "px";
        gl.viewport(0, 0, pw, ph);
      }
    }

    function onPointer(e) {
      var w = global.innerWidth || 1;
      var h = global.innerHeight || 1;
      targetPtr.x = e.clientX / w;
      targetPtr.y = e.clientY / h;
      lastMove = performance.now();
      idleTarget = 0;
    }

    function frame(now) {
      if (!alive) return;
      resize();
      var dt = Math.min(0.05, (now - start) / 1000);
      // keep absolute time for shader
      var t = (now - start) / 1000;

      if (now - lastMove > IDLE_MS) idleTarget = 1;
      idleAmount += (idleTarget - idleAmount) * IDLE_BLEND_DAMP;
      curPtr.x += (targetPtr.x - curPtr.x) * DAMP;
      curPtr.y += (targetPtr.y - curPtr.y) * DAMP;

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uPtr, curPtr.x, 1.0 - curPtr.y);
      gl.uniform1f(uIdle, idleAmount);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      raf = global.requestAnimationFrame(frame);
    }

    resize();
    global.addEventListener("pointermove", onPointer, { passive: true });
    global.addEventListener("resize", resize, { passive: true });
    raf = global.requestAnimationFrame(frame);

    return {
      canvas: canvas,
      resize: resize,
      destroy: function () {
        alive = false;
        if (raf) global.cancelAnimationFrame(raf);
        global.removeEventListener("pointermove", onPointer);
        global.removeEventListener("resize", resize);
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      },
    };
  }

  global.mountDinggaoStage = mountDinggaoStage;
})(typeof window !== "undefined" ? window : globalThis);
