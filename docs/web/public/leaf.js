// Draws leaf.bin (docs/leaf.py) over the flat leaf of the home page. Without WebGL the flat one stays.
const VERTEX = `
attribute vec3 p, n; attribute float flow, kind, vein, t;
uniform float turn, tilt, wind, time;
varying vec3 vn; varying float vflow, vkind, vvein, vt;
void main() {
  float a = turn + wind * 0.09 * sin(time * 1.1 + p.y * 1.7) * (p.y + 0.86);
  mat3 r = mat3(1., 0., 0., 0., cos(tilt), sin(tilt), 0., -sin(tilt), cos(tilt)) * mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a));
  vec3 q = r * p;
  vn = r * n; vflow = flow * 1.6; vkind = kind; vvein = vein * 32.; vt = t;
  // Veins are straighter than the blade they lie on, so they are drawn forward, the thickest the most.
  float lift = kind * 0.012;
  gl_Position = vec4(q.x * 1.52, q.y * 0.98, -q.z * 0.2 - lift, 1. - q.z / 4.);
}`;
const PIXEL = `
precision highp float;
uniform vec3 tone; uniform float chosen, start, beat, grown, time;
varying vec3 vn; varying float vflow, vkind, vvein, vt;
float bump(float x) { return exp(-x * x); }
void main() {
  if (vflow > grown) discard;
  vec3 n = normalize(vn);
  if (n.z < 0.) n = -n;
  float light = max(dot(n, normalize(vec3(-0.5, 0.65, 0.6))), 0.);
  float shine = pow(max(dot(n, normalize(vec3(-0.28, 0.36, 0.9))), 0.), 40.);
  bool blade = vkind < 0.5, twig = vkind > 1.5 && vkind < 2.5, rib = vkind > 2.5;
  vec3 pale = mix(tone, vec3(1.), 0.82);
  vec3 c = blade ? pow(tone, vec3(1.6)) * (0.42 + 0.62 * light) : twig || rib ? mix(tone, vec3(1.), 0.36) * (0.55 + 0.55 * light) : mix(tone, vec3(1.), 0.12) * 0.92;
  // The chosen side vein, the rib below it, and the blade around it.
  float near = abs(vvein - chosen);
  float lit = twig ? 1. - smoothstep(0.05, 0.1, near) : rib ? 1. - smoothstep(start, start + 0.02, vflow) : 0.55 * bump(near * 1.5);
  float pulse = bump((vflow - beat) * 9.);
  c = mix(c, pale, lit * (blade || vkind < 1.5 ? 0.25 + 0.75 * pulse : 0.9));
  // Sap that always rises, and the bright edge of a leaf that still grows.
  c = mix(c, pale, (blade ? 0.06 : 0.3) * pow(0.5 + 0.5 * sin(vflow * 9. - time * 2.), 6.));
  c = mix(c, pale, bump((vflow - grown) * 14.));
  gl_FragColor = vec4(c + shine * 0.16, 1.);
}`;

export default async function leaf(plant) {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { antialias: true, alpha: true });
  if (!gl) return;
  const file = await fetch("/leaf.bin");
  if (!file.ok) return;
  const data = await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const [vertices, count] = new Uint32Array(data, 0, 2), tips = new Float32Array(data, 8, 54);

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, PIXEL]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, 224, vertices * 16), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(data, 224 + vertices * 16, count * 2), gl.STATIC_DRAW);
  for (const [name, size, type, normal, at] of [["p", 3, gl.SHORT, true, 0], ["flow", 1, gl.UNSIGNED_SHORT, true, 6], ["n", 3, gl.BYTE, true, 8], ["kind", 1, gl.UNSIGNED_BYTE, false, 11], ["vein", 1, gl.SHORT, true, 12], ["t", 1, gl.UNSIGNED_SHORT, true, 14]]) {
    const slot = gl.getAttribLocation(program, name);
    if (slot < 0) continue; // the compiler drops what no shader uses
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, type, normal, 16, at);
  }
  gl.enable(gl.DEPTH_TEST);
  const set = (name, ...v) => gl["uniform" + v.length + "f"](gl.getUniformLocation(program, name), ...v);

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const labels = [...plant.querySelectorAll("[data-vein]")];
  let clock = 0, pace = 1, before = 0, drag = 0, held = null, chosen = "", beat = 9, grown = still.matches ? 9 : 0, seen = true, frame = 0;

  const draw = (now) => {
    frame = 0;
    if (!canvas.isConnected) { for (const o of [observer, watcher, sizes]) o.disconnect(); still.removeEventListener("change", ask); gl.getExtension("WEBGL_lose_context")?.loseContext(); return; }
    const step = Math.min((now - before) / 1000, 0.05);
    before = now;
    // It stops swaying under the pointer, so that the labels can be clicked.
    pace += ((plant.matches(":hover, :focus-within") ? 0 : 1) - pace) * Math.min(step * 5, 1);
    if (still.matches) { pace = 0; grown = 9; beat = 9; }
    clock += step * pace;
    grown += step * 1.1;
    beat += step * 1.3;
    if (held === null) drag *= Math.exp(-step * 2.5);

    const active = labels.find((l) => l.getAttribute("aria-selected") === "true");
    const vein = Number(active.dataset.vein), i = Math.abs(vein) - 3;
    if (active.id !== chosen) { if (chosen && !still.matches) beat = 0; chosen = active.id; }
    const wide = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)), high = Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2));
    if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
    gl.viewport(0, 0, wide, high);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const turn = 0.32 * Math.sin(clock * 0.55 - 0.9) + drag, tilt = 0.1, wind = still.matches ? 0 : 1;
    const hex = parseInt(getComputedStyle(plant).getPropertyValue("--vein").trim().slice(1), 16);
    set("tone", (hex >> 16) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255);
    set("turn", turn); set("tilt", tilt); set("wind", wind); set("time", clock);
    set("chosen", vein); set("start", 0.01 + i / 9 * (1.08 - 0.2 * i / 9)); set("beat", beat); set("grown", grown);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);

    // The labels follow the tips: the same turn as in the vertex shader.
    for (const label of labels) {
      const v = Number(label.dataset.vein), at = ((Math.abs(v) - 3) * 2 + (v > 0 ? 1 : 0)) * 3;
      const [x, y, z] = tips.subarray(at, at + 3);
      const a = turn + wind * 0.09 * Math.sin(clock * 1.1 + y * 1.7) * (y + 0.86);
      const x1 = x * Math.cos(a) + z * Math.sin(a), z1 = z * Math.cos(a) - x * Math.sin(a);
      const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt), w = 1 - (y * Math.sin(tilt) + z1 * Math.cos(tilt)) / 4;
      label.style.left = 50 + 50 * x1 * 1.52 / w + "%";
      label.style.top = 50 - 50 * y2 * 0.98 / w + "%";
    }
    if (seen && !still.matches) ask();
  };
  const ask = () => { frame ||= requestAnimationFrame(draw); };

  // Drag to turn it. It comes back when let go.
  canvas.addEventListener("pointerdown", (e) => { held = e.clientX - drag * 160; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (held !== null) { drag = Math.max(-1.1, Math.min(1.1, (e.clientX - held) / 160)); ask(); } });
  for (const end of ["pointerup", "pointercancel"]) canvas.addEventListener(end, () => { held = null; if (still.matches) drag = 0; ask(); });
  const watcher = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) ask(); });
  watcher.observe(plant);
  // For those who asked for less motion there is no loop: draw when something changed.
  const observer = new MutationObserver(ask);
  observer.observe(plant, { subtree: true, attributeFilter: ["aria-selected"] });
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  // This also fires when a navigation takes the leaf away, so that `draw` cleans up even without a loop.
  const sizes = new ResizeObserver(ask);
  sizes.observe(canvas);
  still.addEventListener("change", ask);

  canvas.setAttribute("aria-hidden", "true");
  plant.prepend(canvas);
  plant.dataset.live = "on";
  ask();
}
