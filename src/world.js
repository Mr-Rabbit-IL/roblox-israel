// The 3D lobby: an island of bricks with baked light, the avatar that hops between the stations, and the things that follow the data.
import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, LinearFilter,
  LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace, Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, Raycaster, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace,
  TextureLoader, Vector2, Vector3, Timer, Vector4, WebGLRenderer, BackSide,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const RING = 26;
const ANGLE = { missions: -63, shop: -21, raffle: 21, top: 63 };
const SUN = new Vector3(-0.11, 0.72, 0.68).normalize();
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const along = (deg, r, y) => new Vector3(r * Math.sin((deg * Math.PI) / 180), y, -r * Math.cos((deg * Math.PI) / 180));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// eye, target, and how much must fit on the screen (width, height, at which distance)
const VIEWS = { home: { eye: new Vector3(0, 6.6, 17.5), look: new Vector3(0, 4.7, -6), fit: [15, 9.4, 17.8] } };
const WIDE = { missions: 18.6, shop: 18.6, raffle: 20.6, top: 21 };
for (const [name, a] of Object.entries(ANGLE)) VIEWS[name] = { eye: along(a, 4.5, 7.4), look: along(a, RING + 1, 5.6), fit: [WIDE[name], 12.8, 22] };

const worldShader = {
  vertexShader: `
    varying vec4 vC; varying vec2 vU; varying vec3 vN, vP;
    void main() {
      vC = color; vU = uv; vN = normalize(mat3(modelMatrix) * normal);
      vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz;
      gl_Position = projectionMatrix * viewMatrix * p;
    }`,
  fragmentShader: `
    uniform sampler2D light; uniform vec3 sun; uniform vec4 men[5];
    varying vec4 vC; varying vec2 vU; varying vec3 vN, vP;
    float shade(vec4 m) {                        // the shadow of a standing figure, straight from its position
      if (m.w <= 0.) return 0.;
      vec3 w = vP - m.xyz; float b = sun.y, D = dot(sun, w), E = w.y;
      float s = clamp((E - b * D) / (1. - b * b), .5, m.w);
      vec3 q = m.xyz + vec3(0., s, 0.); float t = max(0., dot(q - vP, sun));
      return smoothstep(1.35, .75, length(vP + sun * t - q)) * smoothstep(-.6, .1, m.y + 1. - vP.y + 6.);
    }
    void main() {
      vec3 base = pow(vC.rgb, vec3(2.2)), N = normalize(vN), V = normalize(cameraPosition - vP);
      vec3 L = 2. * pow(texture2D(light, vU).rgb, vec3(2.2));
      float dark = 0.; for (int i = 0; i < 5; i++) dark = max(dark, shade(men[i]));
      L *= mix(vec3(1.), vec3(.42, .48, .62), dark * step(.0, dot(N, sun)));
      vec3 c = vC.a > .5 ? base * L * 1.04 : base * 1.25;
      float lit = smoothstep(.55, 1.2, L.g) * vC.a;
      c += pow(max(dot(N, normalize(V + sun)), 0.), 42.) * .24 * lit * vec3(1., .94, .82);
      c += pow(1. - max(dot(N, V), 0.), 4.) * .045 * vec3(.6, .8, 1.);
      float grey = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), mix(vec3(grey), c, 1.08));
      c = mix(c, vec3(.46, .72, .95), smoothstep(48., 120., distance(cameraPosition, vP)) * .55);
      c = mix(c, .82 + .18 * (1. - exp(-(c - .82) / .18)), step(.82, c));
      gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.);
    }`,
};

function picture(url) {
  return new Promise((done) => {
    if (!url) return done(null);
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => done(i);
    i.onerror = () => done(null);
    i.src = url;
  });
}

function painted(size, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export async function createWorld(canvas, { small, onStation, onReady }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  let ratio = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
  renderer.setPixelRatio(ratio);
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.5, 400);
  const clock = new Timer();

  // sky
  scene.add(new Mesh(new SphereGeometry(300, 32, 20), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { sun: { value: new Vector3(-0.35, 0.34, -0.87).normalize() } },
    vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform vec3 sun; varying vec3 d;
      void main() { vec3 n = normalize(d); float h = n.y;
        vec3 c = mix(vec3(1., .93, .8), vec3(.6, .85, 1.), smoothstep(-.02, .16, h));
        c = mix(c, vec3(.16, .55, .96), smoothstep(.1, .62, h));
        c = mix(c, vec3(.42, .74, .98), smoothstep(.0, -.3, h));
        c += pow(max(dot(n, sun), 0.), 14.) * .22 * vec3(1., .85, .55);
        gl_FragColor = vec4(c, 1.); }`,
  })));
  scene.add(new HemisphereLight(0xcfe6ff, 0x7fae6a, 2.1), new AmbientLight(0xffffff, 0.35));
  const lamp = new DirectionalLight(0xfff0d6, 2.5);
  lamp.position.copy(SUN).multiplyScalar(30);
  scene.add(lamp);

  // clouds of bricks
  const puffs = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < 17; k++) {
    const a = rnd() * Math.PI * 2, r = 75 + rnd() * 85, y = k % 3 ? 16 + rnd() * 34 : -26 - rnd() * 18, s = 2.6 + rnd() * 2.8;
    for (const [x, h, w, t] of [[0, 0, 3.6, 1.3], [-1.1, 0.9, 1.7, 1.2], [0.7, 1, 2, 1.5], [1.9, -0.1, 1.5, 0.9]]) puffs.push({ a, r, y: y + h * s, x: x * s, w: w * s, t: t * s });
  }
  const clouds = new InstancedMesh(new BoxGeometry(1, 1, 1), new ShaderMaterial({
    vertexShader: "varying vec3 n; void main() { n = normal; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec3 n; void main() { float u = n.y * .5 + .5; vec3 c = mix(vec3(.74, .85, .97), vec3(1., .995, .97), u); c -= abs(n.x) * .035; gl_FragColor = vec4(c, 1.); }",
  }), puffs.length);
  scene.add(clouds);
  const dummy = new Object3D();
  function drift(t) {
    puffs.forEach((p, i) => {
      const a = p.a + t * 0.0035;
      dummy.position.set(Math.cos(a) * p.r, p.y, Math.sin(a) * p.r);
      dummy.rotation.set(0, -a + Math.PI / 2, 0);
      dummy.translateX(p.x);
      dummy.scale.set(p.w, p.t, p.w * 0.62);
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    });
    clouds.instanceMatrix.needsUpdate = true;
  }
  drift(0);

  // the island and the avatar
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const big = !small && renderer.capabilities.maxTextureSize >= 4096;
  const [world, hero, light] = await Promise.all([loader.loadAsync("world.glb?v=%V%"), loader.loadAsync("avatar.glb"), new TextureLoader().loadAsync((big ? "light.webp" : "light-s.webp") + "?v=%V%")]);
  light.flipY = false;
  light.colorSpace = NoColorSpace;
  light.minFilter = LinearMipmapLinearFilter;
  light.magFilter = LinearFilter;
  light.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const men = Array.from({ length: 5 }, () => new Vector4(0, 0, 0, 0));
  const plastic = new ShaderMaterial({ ...worldShader, vertexColors: true, uniforms: { light: { value: light }, sun: { value: SUN }, men: { value: men } } });
  const spots = {};
  world.scene.updateMatrixWorld(true);
  world.scene.traverse((o) => {
    if (o.isMesh) o.material = plastic;
    const at = o.name.match(/^a_(.+)$/);
    if (at) spots[at[1]] = { at: o.getWorldPosition(new Vector3()), turn: o.getWorldQuaternion(new Quaternion()), size: o.getWorldScale(new Vector3()).x };
  });
  scene.add(world.scene);

  const figure = new Group();
  hero.scene.traverse((o) => {
    if (o.isMesh) o.material = new MeshStandardMaterial({ map: o.material.map, roughness: 0.62, metalness: 0 });
  });
  figure.add(hero.scene);
  scene.add(figure);
  const joint = Object.fromEntries(["body", "l", "r", "ll", "rl", "head"].map((k) => [k, hero.scene.getObjectByName("j_" + k)]));

  // a flat figure that always turns to the camera: the member's own Roblox character
  const flat = (size) => {
    const m = new Mesh(new PlaneGeometry(size, size).translate(0, size / 2, 0), new MeshBasicMaterial({ transparent: true, alphaTest: 0.35 }));
    m.visible = false;
    scene.add(m);
    return m;
  };
  const friend = flat(6);
  const winners = [1, 2, 3].map((n) => Object.assign(flat(1), { spot: spots["podium" + n], from: n }));

  // glass and tickets
  const glassAt = spots.dome.at, R = 2.35;
  const glass = new Mesh(new SphereGeometry(R, 40, 26), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { sun: { value: SUN } },
    vertexShader: "varying vec3 n, p; void main() { n = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform vec3 sun; varying vec3 n, p;
      void main() { vec3 V = normalize(cameraPosition - p), N = normalize(n); float f = pow(1. - max(dot(N, V), 0.), 2.4);
        float s = pow(max(dot(N, normalize(V + sun)), 0.), 90.) + .35 * smoothstep(.962, .97, dot(N, normalize(V + vec3(-.7, .5, .2))));
        gl_FragColor = vec4(mix(vec3(.75, .9, 1.), vec3(1.), f + s), .07 + f * .62 + s * .9); }`,
  }));
  glass.position.copy(glassAt);
  glass.renderOrder = 5;
  scene.add(glass);
  const MOST = 90;
  const tickets = new InstancedMesh(new BoxGeometry(0.62, 0.36, 0.05), new MeshStandardMaterial({ roughness: 0.5 }), MOST);
  tickets.count = 0;
  scene.add(tickets);
  const paths = Array.from({ length: MOST }, () => ({ r: 0.55 + rnd() * 1.4, a: rnd() * 6.3, b: rnd() * 6.3, s: 0.5 + rnd() * 0.9, u: 0.4 + rnd() * 0.8 }));
  const tone = new Color();

  // coins that fly out when something is earned
  const coins = new InstancedMesh(new CylinderGeometry(0.34, 0.34, 0.1, 18), new MeshStandardMaterial({ color: 0xffbe2a, roughness: 0.3, metalness: 0.15 }), 60);
  coins.count = 0;
  coins.frustumCulled = tickets.frustumCulled = clouds.frustumCulled = false;
  scene.add(coins);
  let flying = [];

  // empty frames get the badges
  const frames = [1, 2, 3, 4].map((n) => {
    const m = new Mesh(new PlaneGeometry(2.7, 2.7), new MeshBasicMaterial({ transparent: true }));
    const s = spots["frame" + n];
    m.position.copy(s.at);
    m.quaternion.copy(s.turn);
    m.visible = false;
    scene.add(m);
    return m;
  });

  // big invisible boxes, so a click on a station opens it
  const boxes = Object.keys(ANGLE).map((name) => {
    const b = new Mesh(new BoxGeometry(16, 12, 10), new MeshBasicMaterial({ visible: false }));
    b.position.copy(along(ANGLE[name], RING, 6));
    b.rotation.y = (-ANGLE[name] * Math.PI) / 180;
    b.name = name;
    scene.add(b);
    return b;
  });
  const body = new Mesh(new BoxGeometry(3.4, 6.4, 2), new MeshBasicMaterial({ visible: false }));
  body.position.y = 3.2;
  figure.add(body);

  // ───────────── camera ─────────────
  let station = "home", frame = { w: 1, h: 1, right: 0 }, trip = null;
  const eye = new Vector3(), look = new Vector3(), pointer = new Vector2(), soft = new Vector2();
  let zoom = 35, wanted = 35;
  eye.copy(calm ? VIEWS.home.eye : new Vector3(26, 44, 74));
  look.copy(VIEWS.home.look);

  function size(w, h, right) {
    frame = { w, h, right };
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.setViewOffset(w, h, right / 2, 0, w, h);
    fit();
    zoom = wanted;
  }
  function fit() {
    const [fw, fh, d] = VIEWS[station].fit;
    const unit = Math.min((frame.w - frame.right) / fw, frame.h / fh);
    wanted = Math.min(62, Math.max(16, (2 * Math.atan(frame.h / (2 * unit * d)) * 180) / Math.PI));
  }
  const mid = spots.spawn.at, beside = [mid.clone().setX(mid.x - 2), mid.clone().setX(mid.x + 2.1)];
  const padOf = (name) => (name === "home" ? (friend.visible ? beside[0] : mid) : spots["pad_" + name].at);
  const mateOf = (name) => (name === "home" ? beside[1] : spots["mate_" + name].at);
  function go(name, quick) {
    if (!VIEWS[name]) return;
    const from = station;
    station = name;
    fit();
    const v = VIEWS[name];
    if (quick || calm) {
      eye.copy(v.eye); look.copy(v.look); zoom = wanted; trip = null; hop = null;
      place(padOf(name), name);
      friend.position.copy(mateOf(name));
      return;
    }
    trip = { t: 0, time: quick === false ? 2.6 : 1.25, eye: eye.clone(), look: look.clone(), zoom, lift: from !== name && from !== "home" && name !== "home" ? 0 : 1.2 };
    mate = { from: friend.position.clone(), to: mateOf(name) };
    if (from !== name) hop = { t: 0, from: figure.position.clone(), to: padOf(name).clone(), name, hops: Math.max(2, Math.round(figure.position.distanceTo(padOf(name)) / 6)) };
  }

  // ───────────── the avatar ─────────────
  let hop = null, mate = null, joy = 0, jump = 0, facing = 0;
  const homeTurn = (name) => (name === "home" ? 0 : (-ANGLE[name] * Math.PI) / 180);
  function place(at, name) {
    figure.position.copy(at);
    facing = homeTurn(name);
  }
  place(spots.spawn.at, "home");

  function live(dt, t, raw) {
    let run = 0;
    if (hop) {
      hop.t = Math.min(1, hop.t + Math.min(raw, 0.3) / (0.34 * hop.hops));
      const k = hop.t, step = (k * hop.hops) % 1;
      figure.position.lerpVectors(hop.from, hop.to, k);
      figure.position.y += Math.sin(Math.PI * step) * 1.25;
      facing = Math.atan2(hop.to.x - hop.from.x, hop.to.z - hop.from.z);
      run = 1;
      if (k === 1) {
        facing = homeTurn(hop.name);
        hop = null;
        joy = Math.max(joy, 0.5);
      }
    }
    joy = Math.max(0, joy - dt);
    jump = Math.max(0, jump - dt * 1.9);
    if (!hop) figure.position.y = padOf(station).y + Math.sin(Math.PI * jump) * 2.1;
    let d = facing - figure.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    figure.rotation.y += d * Math.min(1, dt * 12) + (jump > 0 && !hop ? dt * 1.9 * Math.PI * 2 : 0);
    const up = joy > 0 || jump > 0 ? 1 : 0, swing = Math.sin(t * 13) * run, to = (o, x, z) => {
      o.rotation.x += (x - o.rotation.x) * Math.min(1, dt * 11);
      o.rotation.z += (z - o.rotation.z) * Math.min(1, dt * 11);
    };
    const wave = !run && !up && t % 9 < 2.1 && t > 1.5;
    to(joint.l, up ? -2.9 : -swing * 1.1, up ? -0.3 : 0.06);
    to(joint.r, up ? -2.9 : wave ? -2.75 : swing * 1.1, up ? 0.3 : wave ? 0.35 + Math.sin(t * 9) * 0.28 : -0.06);
    to(joint.ll, swing * 0.9, 0);
    to(joint.rl, -swing * 0.9, 0);
    const breathe = calm ? 0 : Math.sin(t * 2.1) * 0.02;
    joint.head.rotation.x += (-soft.y * 0.22 + breathe - joint.head.rotation.x) * Math.min(1, dt * 8);
    joint.head.rotation.y += (soft.x * 0.5 - joint.head.rotation.y) * Math.min(1, dt * 8);
    men[0].set(figure.position.x, figure.position.y, figure.position.z, 5.2);

    if (friend.visible) {
      if (hop && mate) friend.position.lerpVectors(mate.from, mate.to, hop.t);
      else friend.position.copy(mateOf(station));
      friend.position.y = mateOf(station).y + (hop ? Math.abs(Math.sin(Math.PI * ((hop.t * hop.hops + 0.4) % 1))) * 1.1 : Math.sin(Math.PI * Math.max(0, jump - 0.1)) * 1.4);
      friend.rotation.y = Math.atan2(camera.position.x - friend.position.x, camera.position.z - friend.position.z);
      men[1].set(friend.position.x, friend.position.y, friend.position.z, 4.8);
    } else men[1].w = 0;
    winners.forEach((w, i) => {
      if (w.visible) w.rotation.y = Math.atan2(camera.position.x - w.position.x, camera.position.z - w.position.z);
      men[2 + i].set(w.position.x, w.position.y, w.position.z, w.visible && w.person ? 4.2 : 0);
    });
  }

  function particles(dt, t) {
    for (let i = 0; i < tickets.count; i++) {
      const p = paths[i], q = calm ? 1 : t;
      dummy.position.set(Math.cos(q * p.s + p.a) * p.r, Math.sin(q * p.u * 1.3 + p.b) * Math.sqrt(R * R * 0.72 - p.r * p.r * 0.9), Math.sin(q * p.s + p.a) * p.r).add(glassAt);
      dummy.rotation.set(q * p.u + p.a, q * p.s * 1.4 + p.b, q * 0.6 + p.a);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      tickets.setMatrixAt(i, dummy.matrix);
    }
    if (tickets.count) tickets.instanceMatrix.needsUpdate = true;
    flying = flying.filter((c) => (c.life -= dt) > 0);
    coins.count = flying.length;
    flying.forEach((c, i) => {
      c.v.y -= 20 * dt;
      c.p.addScaledVector(c.v, dt);
      if (c.p.y < 0.5 && c.v.y < 0) (c.p.y = 0.5), (c.v.y *= -0.42), (c.v.x *= 0.7), (c.v.z *= 0.7);
      dummy.position.copy(c.p);
      dummy.rotation.set(c.a + t * 7, c.a * 3, t * 5 + c.a);
      dummy.scale.setScalar(Math.min(1, c.life * 2.4));
      dummy.updateMatrix();
      coins.setMatrixAt(i, dummy.matrix);
    });
    if (flying.length) coins.instanceMatrix.needsUpdate = true;
  }

  // ───────────── every frame ─────────────
  let running = false, slow = 0, seen = true, time = 0;
  function tick() {
    if (!running) return;
    requestAnimationFrame(tick);
    clock.update();
    const raw = clock.getDelta(), dt = Math.min(raw, 0.05), t = (time += dt);
    if (trip) {
      trip.t = Math.min(1, trip.t + Math.min(raw, 0.3) / trip.time); // also on time when the browser slows the page down
      const k = ease(trip.t), v = VIEWS[station];
      eye.lerpVectors(trip.eye, v.eye, k);
      eye.y += Math.sin(Math.PI * k) * trip.lift;
      look.lerpVectors(trip.look, v.look, k);
      zoom = trip.zoom + (wanted - trip.zoom) * k;
      if (trip.t === 1) trip = null;
    }
    soft.lerp(pointer, Math.min(1, dt * 4));
    camera.position.copy(eye);
    if (!calm) {
      const side = new Vector3().subVectors(look, eye).cross(camera.up).normalize();
      camera.position.addScaledVector(side, soft.x * 0.9);
      camera.position.y += soft.y * 0.5 + Math.sin(t * 0.5) * 0.09;
    }
    camera.fov = zoom;
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    live(dt, t, raw);
    particles(dt, t);
    if (!calm) drift(t);
    renderer.render(scene, camera);
    // a weak computer gets fewer pixels instead of fewer frames
    slow = raw > 0.03 && raw < 0.4 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 50 && ratio > 1) {
      ratio = Math.max(1, ratio - 0.35);
      slow = 0;
      renderer.setPixelRatio(ratio);
      renderer.setSize(frame.w, frame.h, false);
    }
  }
  function wake() {
    const on = seen && !document.hidden;
    if (on && !running) {
      running = true;
      clock.update();
      requestAnimationFrame(tick);
    }
    running = on;
  }
  document.addEventListener("visibilitychange", wake);
  new IntersectionObserver(([e]) => ((seen = e.isIntersecting), wake())).observe(canvas);

  // ───────────── mouse and touch ─────────────
  const ray = new Raycaster();
  const hit = (e) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), camera);
    return ray.intersectObjects([body, ...boxes])[0]?.object;
  };
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    if (e.target === canvas) canvas.style.cursor = hit(e) ? "pointer" : "";
  });
  canvas.addEventListener("click", (e) => {
    const o = hit(e);
    if (o === body) jump = jump || 1;
    else if (o && o.name !== station) onStation(o.name);
  });

  // ───────────── what the data changes ─────────────
  const shown = {};
  async function badges(list) {
    const key = JSON.stringify(list.map((m) => [m.id, m.done, !!m.icon]));
    if (shown.badges === key) return;
    shown.badges = key;
    frames.forEach(async (f, i) => {
      const m = list[i];
      if (!m) return (f.visible = false);
      const img = await picture(m.icon);
      f.material.map?.dispose();
      f.material.map = painted(256, (c, s) => {
        const g = c.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s * 0.7);
        g.addColorStop(0, m.done ? "#2fbf6b" : "#4b3aa8");
        g.addColorStop(1, m.done ? "#0f6d3a" : "#1c1438");
        c.fillStyle = g;
        c.fillRect(0, 0, s, s);
        if (img) c.drawImage(img, s * 0.13, s * 0.13, s * 0.74, s * 0.74);
        if (m.done) {
          c.lineCap = c.lineJoin = "round";
          for (const [w, col] of [[40, "#1b1233"], [24, "#ffffff"]]) {
            c.lineWidth = w;
            c.strokeStyle = col;
            c.beginPath();
            c.moveTo(s * 0.6, s * 0.79);
            c.lineTo(s * 0.7, s * 0.88);
            c.lineTo(s * 0.88, s * 0.65);
            c.stroke();
          }
        }
      });
      f.material.needsUpdate = true;
      f.visible = true;
    });
  }
  async function podium(list) {
    const key = JSON.stringify(list);
    if (shown.podium === key) return;
    shown.podium = key;
    winners.forEach(async (w, i) => {
      const p = list[i], img = p && ((await picture(p.look)) || (await picture(p.avatar)));
      const person = !!(p && p.look && img), s = person ? 5.2 : 2.7;
      w.person = person;
      w.material.map?.dispose();
      w.material.map = painted(person ? 420 : 256, (c, n) => {
        if (person) return c.drawImage(img, 0, 0, n, n);
        const ring = (r, col) => (c.beginPath(), c.arc(n / 2, n / 2, r, 0, 7), (c.fillStyle = col), c.fill());
        ring(n * 0.49, "#1b1233");
        ring(n * 0.46, ["#ffc52e", "#dfe7f2", "#e79a5c"][i]);
        ring(n * 0.38, "#4b3aa8");
        c.save();
        c.clip();
        if (img) c.drawImage(img, n * 0.12, n * 0.12, n * 0.76, n * 0.76);
        c.restore();
        if (!img) {
          c.fillStyle = "#fff";
          c.font = `700 ${n * 0.46}px Fredoka, sans-serif`;
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(p ? p.name.slice(0, 1) : "?", n / 2, n * 0.53);
        }
      });
      w.scale.setScalar(s);
      w.position.copy(w.spot.at);
      if (!person) w.position.y += 0.35;
      w.material.needsUpdate = true;
      w.visible = true;
    });
  }
  async function member(url) {
    if (shown.member === url) return;
    shown.member = url;
    const img = await picture(url);
    friend.visible = !!img;
    friend.position.copy(mateOf(station));
    if (!hop) place(padOf(station), station);
    if (!img) return;
    friend.material.map?.dispose();
    friend.material.map = painted(420, (c, n) => c.drawImage(img, 0, 0, n, n));
    friend.material.needsUpdate = true;
  }
  function drum(total, mine) {
    tickets.count = Math.min(MOST, total);
    const own = total > MOST ? Math.max(mine ? 1 : 0, Math.round((mine / total) * MOST)) : mine;
    for (let i = 0; i < tickets.count; i++) tickets.setColorAt(i, tone.set(i < own ? 0xffc52e : [0xff6b8f, 0x6fc3ff, 0xfff0d2, 0x9a7bff][i % 4]));
    if (tickets.instanceColor) tickets.instanceColor.needsUpdate = true;
  }
  function pay(n) {
    joy = 1.6;
    jump = jump || 1;
    if (calm) return;
    const at = figure.position.clone().add(new Vector3(0, 5, 0));
    for (let i = 0; i < Math.min(46, 10 + n / 25); i++) {
      const a = Math.random() * 6.3, r = 2 + Math.random() * 4.5;
      flying.push({ p: at.clone(), v: new Vector3(Math.cos(a) * r, 7 + Math.random() * 7, Math.sin(a) * r), a: Math.random() * 6, life: 1.8 + Math.random() * 0.8 });
    }
    flying = flying.slice(-60);
  }

  wake();
  onReady?.();
  return { go, size, badges, podium, member, drum, pay, cheer: () => (joy = 1.4), get station() { return station; } };
}
