const INVITE = "nDcxdFtFM3";
const GIVEAWAY_END = 1798985350 * 1000;
const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* how many people are in the server right now */
async function count() {
  try {
    const r = await fetch(`https://discord.com/api/v10/invites/${INVITE}?with_counts=true`);
    if (!r.ok) return;
    const d = await r.json();
    if (!d.approximate_member_count) return;
    $("online").textContent = d.approximate_presence_count.toLocaleString("he");
    $("members").textContent = d.approximate_member_count.toLocaleString("he");
    $("live").hidden = false;
  } catch { /* the page works without the numbers */ }
}
count();
setInterval(() => document.hidden || count(), 60000);

/* try /play */
const GAMES = ["🍎 Blox Fruits", "🏡 Brookhaven", "🐶 Adopt Me", "🔪 Murder Mystery 2", "🧠 Steal a Brainrot", "🥚 Steal An Egg", "🌸 Anime Pixel Legends", "🔦 99 Nights", "🎯 RIVALS", "🎣 Fisch", "🐝 Bee Swarm", "👊 Strongest Battlegrounds"];
let coming = false;
function showJoined() {
  $("joined").innerHTML = `<b>באים (${coming ? 2 : 1})</b><br><span class="at">@נועה</span>${coming ? ' <span class="at">@אתם</span>' : ""}`;
  $("join").textContent = coming ? "✅ אתם באים" : "🙋 אני בא/ה";
  $("join").setAttribute("aria-pressed", coming);
}
$("join").onclick = () => { coming = !coming; showJoined(); };
for (const game of GAMES) {
  const b = document.createElement("button");
  b.type = "button";
  const at = game.indexOf(" ");
  b.innerHTML = `${game.slice(0, at)} <bdi dir="ltr">${game.slice(at + 1)}</bdi>`;
  b.setAttribute("aria-pressed", game.includes("Mystery"));
  b.onclick = () => {
    for (const o of $("chips").children) o.setAttribute("aria-pressed", o === b);
    $("ping").textContent = "@" + game;
    $("demo-game").textContent = game.slice(at + 1);
    coming = false;
    showJoined();
  };
  $("chips").append(b);
}

/* the rooms, like the list in Discord */
const ROOMS = [
  ["🔥", "משחקים-חמים", "hot", "עשרת המשחקים הכי משוחקים ברובלוקס ברגע זה, מתעדכן לבד כל 15 דקות. בוחרים משחק ורואים דירוג, קישור וכפתור לחיפוש שותפים."],
  ["🎯", "משימות-וחנות", "quests", "כל יום 4 משימות חדשות. משלימים אותן, מרוויחים מטבעות וקונים איתם תפקידים צבעוניים."],
  ["🔁", "טריידים", "trade", "מציעים פריטים מתוך המשחק, עם כללים פשוטים שמגינים מעוקץ. בלי כסף אמיתי ובלי חשבונות."],
  ["💼", "עבודות-רובלוקס", "jobs", "פורום ליוצרי משחקים: מחפשים מתכנת או בונה, מציעים את עצמכם, או מפרסמים משחק שיצרתם."],
  ["🔊", "שיחות קול", "voice", "3 שיחות פתוחות לכולם, 12 שיחות ל-2 עד 5 אנשים, וחדר משלכם שאפשר לנעול ולנהל בכפתורים."],
  ["🎉", "הגרלות-ואירועים", "giveaway", "נכנסים להגרלה בלחיצה אחת, והבוט בוחר זוכה ומכריז עליו."],
  ["🎭", "בחירת-תפקידים", "roles", "בוחרים את המשחקים שלכם, ומקבלים תיוג כשמישהו מחפש שותפים בדיוק אליהם."],
];
const tabs = ROOMS.map(([icon, name, img, text], i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.role = "tab";
  b.id = "tab-" + img;
  b.setAttribute("aria-controls", "view");
  b.innerHTML = `<span aria-hidden="true">${icon}</span>${name}`;
  b.onclick = () => open(i);
  b.onkeydown = (e) => {
    const step = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 }[e.key];
    if (step) { e.preventDefault(); const n = (i + step + ROOMS.length) % ROOMS.length; open(n); tabs[n].focus(); }
  };
  $("channels").append(b);
  return b;
});
function open(i) {
  const [, name, img, text] = ROOMS[i];
  tabs.forEach((t, n) => { t.setAttribute("aria-selected", n === i); t.tabIndex = n === i ? 0 : -1; });
  $("room-img").src = img + ".webp";
  $("room-name").textContent = name;
  $("room-text").textContent = text;
  $("view").setAttribute("aria-labelledby", "tab-" + img);
}
open(0);

/* the giveaway clock */
function tick() {
  const left = GIVEAWAY_END - Date.now();
  if (left <= 0) {
    $("clock").remove();
    $("give-title").textContent = "ההגרלה הסתיימה";
    $("give-text").textContent = "הזוכה הוכרז בשרת. ההגרלה הבאה תתפרסם בחדר ההגרלות.";
    $("give-btn").textContent = "להצטרף לשרת";
    return clearInterval(timer);
  }
  const s = Math.floor(left / 1000);
  $("d").textContent = Math.floor(s / 86400);
  $("h").textContent = Math.floor(s / 3600) % 24;
  $("m").textContent = Math.floor(s / 60) % 60;
  $("s").textContent = s % 60;
}
const timer = setInterval(tick, 1000);
tick();

/* the avatar in 3D; the picture stays when the browser cannot show it */
async function avatar() {
  const box = $("stage");
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { RoundedBoxGeometry } = await import("three/addons/geometries/RoundedBoxGeometry.js");
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  const model = (await new GLTFLoader().loadAsync("avatar.glb")).scene;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 80), turn = new THREE.Group();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe4e0dc, 1.9), turn);
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.3);
  sun.position.set(-5, 9, 9);
  scene.add(sun);
  const max = gl.capabilities.getMaxAnisotropy(), part = {};
  model.traverse((o) => { if (o.isMesh) { part[o.name.replace("j_", "")] = o; if (o.material.map) o.material.map.anisotropy = max; } });
  turn.add(model);

  // the avatar stands on bricks
  const brick = (x, y, z, w, color) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: .45 }), g = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(w, 1.1, 2.7, 3, .07), m);
    body.position.y = .55;
    g.add(body);
    for (let i = 0; i < Math.round(w / 1.35); i++) for (const d of [-.68, .68]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(.38, .38, .24, 24), m);
      s.position.set(-w / 2 + .68 + i * 1.35, 1.2, d);
      g.add(s);
    }
    g.position.set(x, y, z);
    turn.add(g);
  };
  brick(0, -1.22, 0, 4.05, 0xe2352b);
  brick(-1.35, -2.36, .2, 2.7, 0xffc02e);
  brick(1.6, -2.36, -.2, 2.7, 0x1f7fe0);

  box.append(gl.domElement);
  gl.domElement.setAttribute("aria-hidden", "true");
  box.querySelector("img").style.visibility = "hidden";
  $("hint").hidden = false;
  const size = () => {
    const w = box.clientWidth, h = box.clientHeight;
    gl.setSize(w, h, false);
    cam.aspect = w / h;
    const dist = Math.max(20.6, 15 / Math.min(1, cam.aspect));
    cam.position.set(0, 3.7, dist);
    cam.lookAt(0, 1.95, 0);
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(box);
  size();

  let yaw = .3, aim = .3, drag = null, moved = 0, jump = -9, look = [0, 0], shown = true;
  const c = gl.domElement;
  c.onpointerdown = (e) => { drag = e.clientX; moved = 0; c.setPointerCapture(e.pointerId); };
  c.onpointermove = (e) => { if (drag !== null) { aim += (e.clientX - drag) * .011; moved += Math.abs(e.clientX - drag); drag = e.clientX; } };
  c.onpointerup = () => { if (moved < 6) jump = clock.getElapsedTime(); drag = null; };
  c.onpointercancel = () => { drag = null; };
  addEventListener("pointermove", (e) => {
    const r = c.getBoundingClientRect();
    look = [Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 600)), Math.max(-1, Math.min(1, (e.clientY - r.top - r.height * .35) / 500))];
  }, { passive: true });
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; }).observe(box);

  const clock = new THREE.Clock(), near = (a, b, k) => a + (b - a) * k;
  const pose = (t) => {
    const hello = t < 3.4 ? Math.min(1, t * 3, (3.4 - t) * 3) : 0, j = t - jump, air = j < .75 ? Math.sin((j / .75) * Math.PI) : 0;
    const up = Math.max(hello, air), sway = Math.sin(t * 1.7);
    model.position.y = air * 1.5 + .04 * sway;
    part.l.rotation.set(-up * Math.PI + .05 * sway, 0, up * (.4 + .3 * Math.sin(t * 11) * hello) + (1 - up) * -.07);
    part.r.rotation.set(-air * Math.PI - .05 * sway, 0, -air * .5 + (1 - air) * .07);
    part.ll.rotation.x = air * .5;
    part.rl.rotation.x = -air * .5;
    part.head.rotation.y = near(part.head.rotation.y, look[0] * .7 - yaw * .35, .09);
    part.head.rotation.x = near(part.head.rotation.x, look[1] * .3, .09);
  };
  const draw = () => { yaw = near(yaw, aim, .13); turn.rotation.y = yaw; gl.render(scene, cam); };
  if (calm) { pose(9); draw(); new ResizeObserver(() => { size(); draw(); }).observe(box); c.addEventListener("pointermove", () => { yaw = aim; draw(); }); return; }
  gl.setAnimationLoop(() => { if (shown) { pose(clock.getElapsedTime()); draw(); } });
}
avatar().catch((e) => console.info("3D is not available, showing the picture instead.", e));
