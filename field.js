// 畫面。影片照原樣播放；游標附近、換場前緣和影片外圍，用著色器取每格的平均色，依亮度挑字畫出來。
const Field = (canvas, fontReady) => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const RAMP = " .`:-~+=*cvoxVXO&%W@#", TW = 32, TH = 48;
  const VERT = `#version 300 es
  void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0, 1); }`;
  const FRAG = `#version 300 es
  precision highp float; precision highp sampler2DArray;
  uniform sampler2D A, B; uniform sampler2DArray G;
  uniform vec2 R, cell; uniform vec4 S; uniform vec3 P; uniform float K, spill;
  out vec4 o;
  float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float front(vec2 c){ return K * 1.5 - .25 - (1. - (c.y - S.y) / S.w); }          // 換場：由下往上長
  bool isB(vec2 c){ return front(c) + (hash(floor(c / cell)) - .5) * .16 > 0.; }
  vec3 film(vec2 c, vec2 uv, float cells){                                         // cells < 0：原影片；否則取一格字元的平均色
    vec2 q = clamp(uv, vec2(.002), vec2(.998)); bool b = isB(c);
    float w = float(b ? textureSize(B, 0).x : textureSize(A, 0).x), lod = cells < 0. ? max(0., log2(w / S.z) - .5) : log2(w / 180. * cells);
    return b ? textureLod(B, q, lod).rgb : textureLod(A, q, lod).rgb;
  }
  void main(){
    vec2 px = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y), at = (px - S.xy) / S.zw, bg = vec2(0);
    vec3 night = vec3(.016, .021, .038);
    bool inside = all(greaterThan(at, bg)) && all(lessThan(at, vec2(1)));
    float z = inside ? 0. : 2.;                                                    // 0：原影片；靠近游標或換場前緣時換成放大的字
    for (int i = 2; i > 0; i--) {
      float s = exp2(float(i)); vec2 c = (floor((px - S.xy) / (cell * s)) + .5) * cell * s + S.xy;
      float near = P.z * (i == 2 ? .55 : 1.) - distance(c, P.xy), f = abs(front(c) + (hash(floor(c / cell)) - .5) * .1);
      if (near > 0. || (K > 0. && K < 1. && f < (i == 2 ? .022 : .06))) { z = max(z, s); break; }
    }
    if (z == 0.) { o = vec4(film(px, at, -1.), 1); return; }
    vec2 g = cell * z, id = floor((px - S.xy) / g), c = (id + .5) * g + S.xy, uv = (c - S.xy) / S.zw;
    vec2 e = max(abs(uv - .5) - .5, 0.); float far = max(e.x * S.z, e.y * S.w) / S.z / spill;
    uv = .5 + sign(uv - .5) * (min(abs(uv - .5), .5) - .08 * (1. - exp(-e * 12.)));  // 影片外：邊緣的倒影，越遠越疏
    vec3 m = film(c, uv, z * (1. + far * 4.));
    if (spill < .4 && c.y > S.y + S.w) m *= 0.;                                    // 播放列後面留乾淨
    if (far > 0.) m *= step(far, hash(id + 7.)) * (1. - far) * .75;
    float L = max(m.r, max(m.g, m.b)), v = min(1., sqrt(L) * 1.12);
    float n = floor(clamp(v + (hash(id) - .5) * .07, 0., .999) * ${RAMP.length}.);
    float k = textureLod(G, vec3(fract((px - S.xy) / g), n), max(0., log2(${TW}. / g.x))).r;
    o = vec4(night + m / max(L, .001) * v * (.14 + k * 1.05) * step(.02, L), 1);
  }`;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  const U = n => gl.getUniformLocation(prog, n), u = Object.fromEntries(['R', 'cell', 'S', 'P', 'K', 'spill', 'A', 'B', 'G'].map(n => [n, U(n)]));
  const tex = (unit, target) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(target, w, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  const pics = [tex(0, gl.TEXTURE_2D), tex(1, gl.TEXTURE_2D)];
  for (const i of [0, 1]) { gl.activeTexture(gl.TEXTURE0 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([5, 7, 14, 255])); gl.generateMipmap(gl.TEXTURE_2D); }
  tex(2, gl.TEXTURE_2D_ARRAY); gl.uniform1i(u.G, 2);
  const glyphs = () => {
    const chars = RAMP, c = document.createElement('canvas'); c.width = TW; c.height = TH * chars.length;
    const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${TW * 1.62}px Films, monospace`;
    [...chars].forEach((ch, i) => { g.save(); g.beginPath(); g.rect(0, i * TH, TW, TH); g.clip(); g.fillText(ch, TW / 2, (i + .54) * TH); g.restore(); });
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, TW, TH, chars.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, g.getImageData(0, 0, c.width, c.height).data.map((v, i, a) => i % 4 === 3 ? 255 : a[i - i % 4 + 3]));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  };
  glyphs(); fontReady.then(glyphs);
  let a = 0; // 哪一張圖是「目前的作品」
  return {
    swap() { a = 1 - a; },
    load(video, next) { // 影片或圖片；next：寫進換場後的那張圖
      gl.activeTexture(gl.TEXTURE0 + (next ? 1 - a : a));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); gl.generateMipmap(gl.TEXTURE_2D);
    },
    // box：場景位置 [x, y, 寬, 高]；loupe：[x, y, 半徑]；k：換場進度 0 到 1
    draw(w, h, box, { cell = box[2] / 180, loupe = [0, 0, 0], k = 0, spill = .3 } = {}) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); gl.uniform1i(u.A, a); gl.uniform1i(u.B, 1 - a);
      gl.uniform2f(u.R, w, h); gl.uniform2f(u.cell, cell, cell * 1.5); gl.uniform4f(u.S, ...box); gl.uniform3f(u.P, ...loupe);
      gl.uniform1f(u.K, k); gl.uniform1f(u.spill, spill); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
};
