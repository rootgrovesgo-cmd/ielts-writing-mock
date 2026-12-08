/*! Dinggao stage — Earth backdrop + liquid-glass refraction (WebGL2).
 * Optical approach inspired by bilalgursen/liquid-glass (clear lens, radial bend,
 * specular rim, pointer swell). Vanilla port for the speaking page only.
 * Earth: NASA Apollo 17 Blue Marble (public domain) — static/images/earth-globe.webp
 */
(function (global) {
  "use strict";

  var IDLE_MS = 5000;
  var PTR_DAMP = 0.12;
  var SWELL_DAMP = 0.16;
  var MAX_GLASS = 28;
  var GLASS_SELECTOR =
    ".liquid-glass, .speaking-rail, .panel-card, .practice-shell, .side-card, " +
    ".mode-chip, .timer-wrap, .scenario-scene-card, .cue-card, " +
    ".btn-start, .btn.ok, .mode-pills label, .rail-link";
  var SWELL_SELECTOR = ".btn-start, .btn.ok, .mode-pills label, .scenario-scene-card, .rail-link";
  var NESTED_KEEP = ".btn-start, .btn.ok, .mode-pills label, .rail-link, .side-card, " +
    ".scenario-scene-card, .mode-chip, .timer-wrap";

  var VERT = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main(){
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  // Fullscreen Earth (cover) + optional soft pointer sheen
  var FRAG_EARTH = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_earth;
uniform vec2 u_res;
uniform vec4 u_cover; // xy scale, zw offset into earth UV
uniform vec2 u_ptr;
uniform float u_idle;
uniform float u_time;

void main(){
  // Flip to CSS top-left origin so cover math matches glass sampling
  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 euv = uv * u_cover.xy + u_cover.zw;
  vec3 earth = texture(u_earth, euv).rgb;

  // Grade: keep oceans readable under glass; darken for type contrast
  earth *= 0.52;
  float luma = dot(earth, vec3(0.299, 0.587, 0.114));
  earth = mix(earth, earth * vec3(0.85, 0.92, 1.08), 0.18);
  earth += vec3(0.01, 0.02, 0.04) * smoothstep(0.05, 0.35, luma);

  // Soft ice/cobalt focus near pointer (scarce accent, not neon)
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 ptr = mix(u_ptr, vec2(0.62, 0.42), u_idle);
  vec2 ptrP = (ptr - 0.5) * vec2(aspect, 1.0);
  float d = length(p - ptrP * 0.9);
  float focus = exp(-d * d * 6.0);
  earth += vec3(0.55, 0.78, 0.95) * focus * 0.045;
  earth += vec3(0.22, 0.42, 0.78) * focus * 0.025;

  // Vignette / deep space falloff at edges
  float vig = smoothstep(1.35, 0.2, length(p * vec2(0.95, 1.05)));
  earth *= mix(0.55, 1.0, vig);

  // Micro grain
  float g = fract(sin(dot(uv * u_res, vec2(12.9898, 78.233)) + u_time) * 43758.5453);
  earth += (g - 0.5) * 0.01;

  outColor = vec4(earth, 1.0);
}`;

  // One glass lens quad in clip space; samples Earth with radial bend + rim
  var VERT_GLASS = `#version 300 es
in vec2 a_pos;
out vec2 v_local;
uniform vec4 u_rect; // clip-space center.xy, half.zw
void main(){
  v_local = a_pos; // -1..1 across the padded quad
  vec2 pos = u_rect.xy + a_pos * u_rect.zw;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

  var FRAG_GLASS = `#version 300 es
precision highp float;
in vec2 v_local;
out vec4 outColor;
uniform sampler2D u_earth;
uniform vec2 u_res;
uniform vec4 u_cover;
uniform vec4 u_box; // centerPx.xy, halfPx.zw (content half, not including pad)
uniform float u_radius;
uniform float u_refract; // bend strength in px
uniform float u_bendCurve;
uniform float u_swell;
uniform vec4 u_tint; // rgb + amount
uniform float u_rim;
uniform float u_pad; // padding in px around content
uniform float u_rimOnly; // 1 = refractive rim only, interior lets the backdrop show through

float sdRoundBox(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec2 earthUV(vec2 screenUv){
  return screenUv * u_cover.xy + u_cover.zw;
}

vec3 sampleEarth(vec2 screenUv, float lodBias){
  return texture(u_earth, earthUV(clamp(screenUv, 0.0, 1.0))).rgb * 0.52;
}

void main(){
  // Map local -1..1 across padded quad to pixel offset from element center
  vec2 halfPad = u_box.zw + vec2(u_pad);
  vec2 localPx = v_local * halfPad;
  float dist = sdRoundBox(localPx, u_box.zw, u_radius);

  // Soft drop shadow outside
  float shadow = (1.0 - smoothstep(0.0, u_pad * 0.95, dist)) * 0.55;
  shadow *= smoothstep(u_pad, 2.0, dist);

  if (dist > u_pad * 0.98) {
    outColor = vec4(0.0);
    return;
  }

  float inside = smoothstep(1.2, -1.0, dist);
  float face = smoothstep(0.8, -2.0, dist);

  // Height / bevel along rim (liquid-glass height-from-SDF feel)
  float bevel = max(min(u_box.z, u_box.w) * 0.28, 6.0);
  float h = pow(clamp(-dist / bevel, 0.0, 1.0), 1.0 / 1.4);
  h = sqrt(max(1.0 - (1.0 - h) * (1.0 - h), 0.0));

  // Radial bend: pull toward center, strongest near rim (ratio^curve)
  float minHalf = min(u_box.z, u_box.w);
  float ratio = clamp(1.0 - abs(dist) / max(minHalf, 1.0), 0.0, 1.0);
  float k = u_refract * (1.0 + u_swell * 0.65) * pow(ratio, u_bendCurve)
          * smoothstep(1.5, -0.5, dist);
  // Magnify center slightly on compact controls. On large panels, keep zoom
  // tiny so the interior doesn't read as a second typographic slab over text.
  float sizeFade = smoothstep(150.0, 56.0, minHalf);
  float zoom = 1.0 - (0.045 + u_swell * 0.04) * face * h * mix(0.16, 1.0, sizeFade);
  vec2 dir = localPx / max(length(localPx), 1e-3);
  vec2 bend = -dir * k;

  // Screen UV of this fragment
  vec2 screenPx = u_box.xy + localPx;
  vec2 baseUv = screenPx / u_res;
  vec2 centerUv = u_box.xy / u_res;
  vec2 zoomed = centerUv + (baseUv - centerUv) * zoom;
  vec2 sampleUv = zoomed + bend / u_res;

  // Chromatic aberration at rim
  float ab = (0.55 + u_swell * 0.35) * (1.0 - h) * face * 1.8;
  vec2 abd = dir * ab / u_res;
  float r = sampleEarth(sampleUv + abd, 0.0).r;
  float g = sampleEarth(sampleUv, 0.0).g;
  float b = sampleEarth(sampleUv - abd, 0.0).b;
  vec3 col = vec3(r, g, b);

  // Slight lift so clear glass reads as thick slab, not empty hole
  col = mix(col, col * 1.08 + 0.03, 0.22 * face * mix(0.2, 1.0, sizeFade));

  // Tint (clear ≈ cool translucent; tinted buttons pass cobalt)
  col = mix(col, col * u_tint.rgb + u_tint.rgb * 0.15, u_tint.a * face);

  // Specular rim — bright upper-left, soft echo lower-right
  vec2 n = vec2(0.0);
  if (abs(dist) < bevel * 1.2) {
    float e = 1.25;
    float dx = sdRoundBox(localPx + vec2(e, 0.0), u_box.zw, u_radius)
             - sdRoundBox(localPx - vec2(e, 0.0), u_box.zw, u_radius);
    float dy = sdRoundBox(localPx + vec2(0.0, e), u_box.zw, u_radius)
             - sdRoundBox(localPx - vec2(0.0, e), u_box.zw, u_radius);
    n = normalize(vec2(dx, dy) + 1e-5);
  }
  vec2 light = normalize(vec2(-0.55, 0.75));
  float rimLite = pow(clamp(dot(n, light), 0.0, 1.0), 1.8);
  float rimBand = exp(-pow(abs(dist + 0.6), 2.0) * 2.8) * face;
  float rim = rimBand * (0.55 + 0.9 * rimLite) * u_rim * (1.0 + u_swell * 0.25);
  float rimEcho = rimBand * pow(clamp(dot(n, -light), 0.0, 1.0), 2.2) * 0.25 * u_rim;
  col += vec3(0.95, 0.98, 1.0) * rim;
  col += vec3(0.55, 0.72, 0.95) * rimEcho;

  // Inner top sheen
  float sheen = smoothstep(u_box.w * 0.15, -u_box.w * 0.9, localPx.y)
              * smoothstep(1.0, -4.0, dist) * 0.12 * (1.0 + u_swell * 0.2);
  col += vec3(0.75, 0.88, 1.0) * sheen;

  // Outside: only soft shadow
  float alpha = max(inside, shadow * 0.35);
  if (dist > 0.0) {
    col = vec3(0.0);
    alpha = shadow * 0.4;
  }

  // Large content panels: keep a thin refractive rim, but clear the interior
  // so Earth doesn't punch a second typographic window through the text.
  // smoothstep(edge0, edge1, x) needs edge0 < edge1. dist is 0 at the rim
  // and more negative toward the center, so fade from -rimBandPx (inside) to -4 (rim).
  float rimBandPx = min(28.0, max(bevel, 10.0));
  float innerClear = 1.0 - smoothstep(-rimBandPx, -4.0, dist);
  alpha *= 1.0 - innerClear * u_rimOnly;

  outColor = vec4(col, alpha);
}`;

  function prefersReducedMotion() {
    return global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function coverUniforms(imgW, imgH, viewW, viewH, zoom) {
    // object-fit: cover with extra zoom so Earth feels cinematic
    zoom = zoom || 1.12;
    var s = Math.max(viewW / imgW, viewH / imgH) * zoom;
    var drawW = imgW * s;
    var drawH = imgH * s;
    // Center slightly lower so continent mass sits under UI
    var offX = (viewW - drawW) * 0.5;
    var offY = (viewH - drawH) * 0.42;
    // Map screen UV -> earth UV: euv = screenPx / s / img + ...
    // screenPx = uv * view; earthPx = (screenPx - off) / s; euv = earthPx / img
    var scaleX = (viewW / s) / imgW;
    var scaleY = (viewH / s) / imgH;
    var originX = -offX / s / imgW;
    var originY = -offY / s / imgH;
    return [scaleX, scaleY, originX, originY];
  }

  function createFallback(host, earthUrl) {
    var el = document.createElement("div");
    el.className = "dinggao-stage-fallback";
    el.setAttribute("aria-hidden", "true");
    if (earthUrl) {
      el.style.backgroundImage =
        "linear-gradient(180deg, rgba(5,6,8,0.55), rgba(5,6,8,0.72)), url('" + earthUrl + "')";
      el.style.backgroundSize = "cover";
      el.style.backgroundPosition = "center 42%";
      el.style.backgroundRepeat = "no-repeat";
      el.style.backgroundColor = "#050608";
    }
    host.appendChild(el);
    host.classList.add("is-earth-fallback");
    document.documentElement.classList.add("speaking-glass-fallback");
    return {
      canvas: null,
      resize: function () {},
      destroy: function () {
        host.classList.remove("is-earth-fallback");
        document.documentElement.classList.remove("speaking-glass-fallback");
        if (el.parentNode) el.parentNode.removeChild(el);
      },
    };
  }

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn("[dinggao]", gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function link(gl, vsSrc, fsSrc) {
    var vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
    var fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("[dinggao]", gl.getProgramInfoLog(prog));
      return null;
    }
    return prog;
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    if (el.classList && el.classList.contains("hidden")) return false;
    if (el.closest && el.closest(".hidden")) return false;
    var st = global.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
    var r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4 && r.bottom > 0 && r.right > 0 &&
      r.top < (global.innerHeight || 0) && r.left < (global.innerWidth || 0);
  }

  function radiusOf(el, r) {
    var st = global.getComputedStyle(el);
    var raw = st.borderTopLeftRadius || st.borderRadius || "0";
    var m = String(raw).match(/([\d.]+)/);
    var px = m ? parseFloat(m[1], 10) : 0;
    if (!isFinite(px) || px <= 0) {
      if (el.matches && el.matches(".btn, .mode-chip, .timer-wrap, .mode-pills label")) px = Math.min(r.width, r.height) * 0.5;
      else px = 18;
    }
    return Math.min(px, Math.min(r.width, r.height) * 0.5);
  }

  function tintOf(el) {
    if (el.classList && (el.classList.contains("btn-start") || el.classList.contains("ok"))) {
      return [0.45, 0.7, 0.95, 0.42]; // ice/cobalt tinted CTA
    }
    if (el.matches && el.matches(".mode-pills label.active, .rail-link.is-active, .scenario-scene-card.is-selected")) {
      return [0.55, 0.78, 0.95, 0.22];
    }
    // clear glass — slight cool veil so Earth reads through
    return [0.7, 0.82, 0.95, 0.1];
  }

  function mountDinggaoStage(host, opts) {
    opts = opts || {};
    if (!host) return null;
    if (host.querySelector(".dinggao-stage-canvas, .dinggao-stage-fallback")) {
      return null;
    }

    var earthUrl =
      opts.earthUrl ||
      host.getAttribute("data-earth") ||
      "/static/images/earth-globe.webp";

    if (prefersReducedMotion() || !global.WebGL2RenderingContext) {
      return createFallback(host, earthUrl);
    }

    var canvas = document.createElement("canvas");
    canvas.className = "dinggao-stage-canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);

    var gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
    });
    if (!gl) {
      host.removeChild(canvas);
      return createFallback(host, earthUrl);
    }

    var earthProg = link(gl, VERT, FRAG_EARTH);
    var glassProg = link(gl, VERT_GLASS, FRAG_GLASS);
    if (!earthProg || !glassProg) {
      host.removeChild(canvas);
      return createFallback(host, earthUrl);
    }

    var quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    function bindPos(prog) {
      var loc = gl.getAttribLocation(prog, "a_pos");
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }

    var earthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, earthTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // placeholder until image loads
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([5, 6, 8, 255]));

    var earthImg = new Image();
    earthImg.decoding = "async";
    var earthReady = false;
    var earthW = 1;
    var earthH = 1;
    earthImg.onload = function () {
      earthW = earthImg.naturalWidth || 1;
      earthH = earthImg.naturalHeight || 1;
      gl.bindTexture(gl.TEXTURE_2D, earthTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, earthImg);
      earthReady = true;
      host.classList.add("is-earth-ready");
    };
    earthImg.onerror = function () {
      console.warn("[dinggao] earth image failed", earthUrl);
    };
    earthImg.src = earthUrl;

    var uEarth = {
      res: gl.getUniformLocation(earthProg, "u_res"),
      cover: gl.getUniformLocation(earthProg, "u_cover"),
      ptr: gl.getUniformLocation(earthProg, "u_ptr"),
      idle: gl.getUniformLocation(earthProg, "u_idle"),
      time: gl.getUniformLocation(earthProg, "u_time"),
      earth: gl.getUniformLocation(earthProg, "u_earth"),
    };
    var uGlass = {
      rect: gl.getUniformLocation(glassProg, "u_rect"),
      res: gl.getUniformLocation(glassProg, "u_res"),
      cover: gl.getUniformLocation(glassProg, "u_cover"),
      box: gl.getUniformLocation(glassProg, "u_box"),
      radius: gl.getUniformLocation(glassProg, "u_radius"),
      refract: gl.getUniformLocation(glassProg, "u_refract"),
      bendCurve: gl.getUniformLocation(glassProg, "u_bendCurve"),
      swell: gl.getUniformLocation(glassProg, "u_swell"),
      tint: gl.getUniformLocation(glassProg, "u_tint"),
      rim: gl.getUniformLocation(glassProg, "u_rim"),
      pad: gl.getUniformLocation(glassProg, "u_pad"),
      rimOnly: gl.getUniformLocation(glassProg, "u_rimOnly"),
      earth: gl.getUniformLocation(glassProg, "u_earth"),
    };

    var dpr = Math.min(global.devicePixelRatio || 1, 1.75);
    var targetPtr = { x: 0.62, y: 0.4 };
    var curPtr = { x: 0.62, y: 0.4 };
    var idleAmount = 0;
    var idleTarget = 0;
    var lastMove = performance.now();
    var start = performance.now();
    var raf = 0;
    var alive = true;
    var swellMap = new WeakMap();
    var cssSwell = !prefersReducedMotion();

    document.documentElement.classList.add("speaking-liquid-glass");
    host.classList.add("has-liquid-glass");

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
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function onPointer(e) {
      var w = global.innerWidth || 1;
      var h = global.innerHeight || 1;
      targetPtr.x = e.clientX / w;
      targetPtr.y = e.clientY / h;
      lastMove = performance.now();
      idleTarget = 0;

      if (!cssSwell) return;
      var nodes = document.querySelectorAll(SWELL_SELECTOR);
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!isVisible(el)) continue;
        var r = el.getBoundingClientRect();
        var cx = r.left + r.width * 0.5;
        var cy = r.top + r.height * 0.5;
        var dx = e.clientX - cx;
        var dy = e.clientY - cy;
        var reach = Math.max(r.width, r.height) * 0.65 + 28;
        var dist = Math.hypot(dx, dy);
        var state = swellMap.get(el) || { cur: 0, target: 0 };
        state.target = dist < reach ? Math.max(0, 1 - dist / reach) : 0;
        swellMap.set(el, state);
      }
    }

    function railIsStacked(rail) {
      if (!rail) return false;
      if (global.matchMedia && global.matchMedia("(max-width: 900px)").matches) return true;
      var st = global.getComputedStyle(rail);
      if (st.position === "relative") return true;
      var foot = rail.querySelector(".rail-foot");
      var links = rail.querySelectorAll(".rail-link");
      var last = links.length ? links[links.length - 1] : null;
      if (foot && last) {
        var gap = foot.getBoundingClientRect().top - last.getBoundingClientRect().bottom;
        if (gap < 96) return true;
      }
      var rr = rail.getBoundingClientRect();
      return rr.width > 320 && rr.height < 520;
    }

    function collectGlass() {
      var list = [];
      var nodes = document.querySelectorAll(GLASS_SELECTOR);
      for (var i = 0; i < nodes.length && list.length < MAX_GLASS; i++) {
        var el = nodes[i];
        if (!isVisible(el)) continue;
        // A full-rail lens magnifies a thick slab through the mid-rail.
        // On stacked layouts that slab sits on the nav/footer, so skip it and
        // glass the individual links instead. Detect from layout, not innerWidth,
        // so device-emulation screenshots match a real phone.
        if (el.classList && el.classList.contains("speaking-rail") && railIsStacked(el)) continue;
        if (el.matches && el.matches(".rail-link")) {
          var parentRail = el.closest ? el.closest(".speaking-rail") : null;
          if (parentRail && !railIsStacked(parentRail)) continue;
        }
        // Large form/practice shells: CSS rim + Earth backdrop only.
        // A full-body (or failed rim-only) WebGL lens punches a typographic
        // Earth window through the text.
        if (el.matches && el.matches(".panel-card, .practice-shell")) continue;
        var skipped = false;
        for (var j = 0; j < list.length; j++) {
          if (list[j].el !== el && list[j].el.contains && list[j].el.contains(el) &&
              !(el.matches && el.matches(NESTED_KEEP))) {
            skipped = true;
            break;
          }
        }
        if (skipped) continue;
        var r = el.getBoundingClientRect();
        var swellState = swellMap.get(el);
        var swell = swellState ? swellState.cur : 0;
        if (cssSwell && swellState) {
          var scale = 1 + swell * 0.055;
          if (el.matches && el.matches(SWELL_SELECTOR)) {
            el.style.transform = swell > 0.01 ? "scale(" + scale.toFixed(4) + ")" : "";
            el.classList.toggle("is-glass-hot", swell > 0.08);
          }
        }
        var tint = tintOf(el);
        var isBtn = el.matches && el.matches(".btn-start, .btn.ok, .mode-pills label");
        var isLarge = Math.min(r.width, r.height) > 140;
        // Full-body lens on large form/practice shells punches a typographic
        // Earth window through the text. Rim-only keeps the edge refraction.
        var rimOnly = !!(el.matches && el.matches(".panel-card, .practice-shell"));
        list.push({
          el: el,
          x: r.left + r.width * 0.5,
          y: r.top + r.height * 0.5,
          w: r.width,
          h: r.height,
          radius: radiusOf(el, r),
          swell: swell,
          tint: tint,
          refract: isBtn ? 28 : (isLarge ? 16 : 36),
          bendCurve: isBtn ? 6.5 : (isLarge ? 7.2 : 5.2),
          rim: isBtn ? 1.15 : 0.95,
          pad: isBtn ? 14 : (isLarge ? 16 : 22),
          rimOnly: rimOnly,
        });
      }
      return list;
    }

    function viewRect() {
      var cr = canvas.getBoundingClientRect();
      return {
        left: cr.left,
        top: cr.top,
        w: Math.max(1, cr.width),
        h: Math.max(1, cr.height)
      };
    }

    function drawGlass(item, cover, vp) {
      gl.useProgram(glassProg);
      bindPos(glassProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, earthTex);
      gl.uniform1i(uGlass.earth, 0);
      gl.uniform2f(uGlass.res, vp.w, vp.h);
      gl.uniform4fv(uGlass.cover, cover);

      var pad = item.pad;
      var x = item.x - vp.left;
      var y = item.y - vp.top;
      var halfW = (item.w * 0.5 + pad) / vp.w;
      var halfH = (item.h * 0.5 + pad) / vp.h;
      // clip space Y is up; CSS Y is down
      var cx = (x / vp.w) * 2 - 1;
      var cy = 1 - (y / vp.h) * 2;
      gl.uniform4f(uGlass.rect, cx, cy, halfW, halfH);

      gl.uniform4f(uGlass.box, x, y, item.w * 0.5, item.h * 0.5);
      gl.uniform1f(uGlass.radius, item.radius);
      gl.uniform1f(uGlass.refract, item.refract);
      gl.uniform1f(uGlass.bendCurve, item.bendCurve);
      gl.uniform1f(uGlass.swell, item.swell);
      gl.uniform4f(uGlass.tint, item.tint[0], item.tint[1], item.tint[2], item.tint[3]);
      gl.uniform1f(uGlass.rim, item.rim);
      gl.uniform1f(uGlass.pad, pad);
      gl.uniform1f(uGlass.rimOnly, item.rimOnly ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    function frame(now) {
      if (!alive) return;
      resize();
      var vp = viewRect();
      var cssW = vp.w;
      var cssH = vp.h;
      var t = (now - start) / 1000;

      if (now - lastMove > IDLE_MS) idleTarget = 1;
      idleAmount += (idleTarget - idleAmount) * 0.04;
      curPtr.x += (targetPtr.x - curPtr.x) * PTR_DAMP;
      curPtr.y += (targetPtr.y - curPtr.y) * PTR_DAMP;

      // Spring swell toward targets
      document.querySelectorAll(SWELL_SELECTOR).forEach(function (el) {
        var st = swellMap.get(el);
        if (!st) return;
        st.cur += (st.target - st.cur) * SWELL_DAMP;
        if (st.target < 0.01 && st.cur < 0.01) {
          st.cur = 0;
          if (cssSwell) {
            el.style.transform = "";
            el.classList.remove("is-glass-hot");
          }
        }
      });

      var cover = coverUniforms(earthW, earthH, cssW, cssH, 1.14);

      gl.disable(gl.BLEND);
      gl.useProgram(earthProg);
      bindPos(earthProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, earthTex);
      gl.uniform1i(uEarth.earth, 0);
      gl.uniform2f(uEarth.res, canvas.width, canvas.height);
      // cover is in CSS pixels space for glass; for earth pass use same UV mapping
      gl.uniform4fv(uEarth.cover, cover);
      gl.uniform2f(uEarth.ptr, curPtr.x, 1.0 - curPtr.y);
      gl.uniform1f(uEarth.idle, idleAmount);
      gl.uniform1f(uEarth.time, t);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (earthReady) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        var glasses = collectGlass();
        for (var i = 0; i < glasses.length; i++) {
          drawGlass(glasses[i], cover, vp);
        }
      }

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
        document.documentElement.classList.remove("speaking-liquid-glass");
        host.classList.remove("has-liquid-glass", "is-earth-ready");
        document.querySelectorAll(SWELL_SELECTOR).forEach(function (el) {
          el.style.transform = "";
          el.classList.remove("is-glass-hot");
        });
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      },
    };
  }

  global.mountDinggaoStage = mountDinggaoStage;
})(typeof window !== "undefined" ? window : globalThis);
