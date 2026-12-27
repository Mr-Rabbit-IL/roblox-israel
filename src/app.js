// The lobby of the members: who is signed in, what the bot says, and the five windows.
import { createWorld } from "./world.js";

const API = "%API%/api";
const DISCORD_APP = "1584644088311844926";
const INVITE = "https://discord.gg/nDcxdFtFM3";
const SITE = "https://mr-rabbit-il.github.io/roblox-israel/";
const HOME = location.origin + location.pathname;
const VIEWS = { home: "הלובי", missions: "משימות badge", raffle: "הגרלה", shop: "חנות התפקידים", top: "אלופי השרת" };
const $ = (id) => document.getElementById(id);
const num = (n) => n.toLocaleString("en-US");
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* private window */ } } };

let session = store.get("lobby_session");
let state = null, view = "home", world = null, link = null, board = "xp", amount = 1, problem = null, sure = null, hidden = null, typed = "";

// Builds elements; text always goes in as text, so a name can never become code.
function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split(".");
  const e = document.createElement(name || "div");
  if (classes.length) e.className = classes.join(" ");
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style") for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const en = (t) => h("bdi.en", { dir: "ltr" }, t);
const mate = () => { const look = state?.me?.roblox?.look; return look && !look.endsWith("/owner.webp") ? look : null; }; // the owner already stands in the lobby
const local = (url) => (url?.startsWith(SITE) ? url.slice(SITE.length) : url);
const words = (t) => t.split(/(\/\w+)/).map((p, i) => (i % 2 ? en(p) : p)); // commands such as /daily keep their direction
const coin = () => h("img", { src: "i-coin.webp", alt: "מטבעות", width: 30, height: 30 });
const reward = (n) => h("span.reward", null, num(n), coin());
const outside = { target: "_blank", rel: "noopener noreferrer" };
const meter = (part, props) => h("div.meter", props, h("i", { style: { transform: `scaleX(${Math.max(0, Math.min(1, part))})` } }));

// ───────────── the bot ─────────────
async function ask(op, data) {
  let out;
  try {
    const r = await fetch(API, { method: "POST", body: JSON.stringify({ op, session, data }) });
    out = await r.json();
  } catch {
    out = { ok: false, code: "asleep", text: "אין חיבור לבוט. נסו שוב בעוד רגע." };
  }
  if (!out.ok && ["login", "not_member", "not_verified"].includes(out.code) && session) signOut();
  return out;
}

const best = () => (state?.top?.[board] ?? []).slice(0, 3).map((p) => ({ name: p.name, avatar: p.avatar, look: local(p.look) }));
function signOut() {
  session = null;
  link = null;
  store.set("lobby_session", null);
}

function take(next) {
  const before = state?.me?.coins;
  state = next;
  problem = null;
  world?.badges(state.missions);
  world?.podium(best());
  world?.member(mate());
  const r = state.raffles[0];
  world?.drum(r?.tickets ?? 0, r?.mine ?? 0);
  purse(before);
  draw();
}

async function refresh() {
  const out = await ask(session ? "me" : "public");
  if (out.ok) return take(out.state);
  if (!session && out.code !== "asleep" && out.code !== "slow") {
    toast(out.text, true);
    const open = await ask("public");
    if (open.ok) return take(open.state);
  }
  problem = out.text;
  if (!state) draw();
}

async function act(button, op, data) {
  if (button?.classList.contains("busy")) return null;
  button?.classList.add("busy");
  const out = await ask(op, data);
  button?.classList.remove("busy");
  if (!out.ok) {
    if (out.code === "private") return out;
    toast(out.text, true);
    if (!session) refresh();
    return out;
  }
  if (out.text) toast(out.text, false, out.gain);
  if (out.gain > 0) world?.pay(out.gain);
  else if (out.text) world?.cheer();
  if (out.link) link = out.link;
  if (out.state) take(out.state);
  return out;
}

// ───────────── signing in with Discord ─────────────
function signIn() {
  const key = crypto.randomUUID();
  sessionStorage.setItem("lobby_state", JSON.stringify([key, view]));
  location.href = "https://discord.com/oauth2/authorize?" + new URLSearchParams({ client_id: DISCORD_APP, response_type: "token", redirect_uri: HOME, scope: "identify", state: key });
}

async function comeBack() {
  const got = new URLSearchParams(location.hash.slice(1));
  if (!got.has("access_token") && !got.has("error")) return;
  let key, last = "home";
  try { [key, last] = JSON.parse(sessionStorage.getItem("lobby_state")) ?? []; } catch { /* opened in another tab */ }
  sessionStorage.removeItem("lobby_state");
  history.replaceState(null, "", HOME + "#" + (VIEWS[last] ? last : "home")); // the token does not stay in the address
  if (got.has("error")) return;
  if (!key || got.get("state") !== key) return toast("ההתחברות לא הצליחה. נסו שוב.", true);
  const out = await ask("login", { token: got.get("access_token") });
  if (!out.ok) return void (problemCard = out);
  session = out.session;
  store.set("lobby_session", session);
  take(out.state);
  toast(`היי ${state.me.name}!`);
  world?.cheer();
}
let problemCard = null;

// ───────────── small things around the window ─────────────
function toast(text, bad, gain) {
  const t = h("div.toast" + (bad ? ".bad" : ""), null, gain > 0 && h("span.reward", null, "+" + num(gain), coin()), h("span", null, text));
  $("toasts").append(t);
  setTimeout(() => (t.style.opacity = 0), bad ? 5200 : 3800);
  setTimeout(() => t.remove(), bad ? 5600 : 4200);
}

let rolling = 0;
function purse(before) {
  const me = state?.me;
  if (!me) return $("purse").replaceChildren(h("button.btn.blue", { onclick: signIn }, "כניסה"));
  const amountText = h("span", null, num(before ?? me.coins));
  const pill = h("a.pill", { href: "#missions", "aria-label": `${num(me.coins)} מטבעות` }, amountText, h("img", { src: "i-coin.webp", alt: "", width: 42, height: 42 }));
  $("purse").replaceChildren(pill, h("a.pill.me", { href: "#home" }, h("bdi", null, me.name), h("img", { src: me.avatar, alt: "", width: 38, height: 38 })));
  if (before == null || before === me.coins) return;
  pill.classList.add("up");
  const start = performance.now(), turn = ++rolling;
  const roll = (now) => {
    const k = Math.min(1, (now - start) / 900);
    amountText.textContent = num(Math.round(before + (me.coins - before) * (1 - (1 - k) ** 3)));
    if (k < 1 && turn === rolling) requestAnimationFrame(roll);
  };
  requestAnimationFrame(roll);
}

const left = (end) => Math.max(0, end - Date.now() / 1000);
const two = (n) => String(Math.floor(n)).padStart(2, "0");
const hms = (s) => `${two(s / 3600)}:${two((s / 60) % 60)}:${two(s % 60)}`;
let wasOver = false;
setInterval(() => {
  for (const e of document.querySelectorAll("[data-until]")) {
    const s = left(+e.dataset.until);
    if (e.dataset.kind === "clock") [s / 86400, (s / 3600) % 24, (s / 60) % 60, s % 60].forEach((v, i) => (e.children[i].firstChild.data = two(v)));
    else e.textContent = hms(s);
    if (s === 0 && !wasOver) (wasOver = true), setTimeout(() => ((wasOver = false), refresh()), 3000);
  }
}, 1000);

// ───────────── the windows ─────────────
const discordMark = () => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", "M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z");
  s.append(p);
  return s;
};
const signInCard = (title, text) => h("section.card.stack", null, h("div", null, h("h2", null, title), h("p.lead", null, text)),
  h("button.btn.discord", { onclick: signIn }, discordMark(), "כניסה עם Discord"),
  h("p.small", null, "אנחנו רואים רק את השם והתמונה שלך. לא הודעות ולא סיסמה."));
const notes = () => h("p.foot-note", null, "קהילת מעריצים. לא קשורה לחברת Roblox או לחברת Discord. למטבעות אין ערך בכסף, ואי אפשר לקנות אותם.");

const windows = {
  home() {
    const me = state.me;
    if (!me) return [
      problemCard && h("section.card.stack", null, h("h2", null, "עוד רגע בפנים"), h("p.lead", null, problemCard.text),
        problemCard.code !== "no" && h("a.btn.blue", { href: INVITE, ...outside }, "לשרת")),
      signInCard("ברוכים הבאים!", "משיגים badges ברובלוקס, מקבלים מטבעות, וקונים איתם כרטיסים להגרלות ותפקידים בשרת."),
      state.raffles[0] && h("a.card.prize", { href: "#raffle", style: { "text-decoration": "none" } }, h("p.loud", null, "ההגרלה הבאה"), h("p.big", null, en(state.raffles[0].prize)), clock(state.raffles[0].end)),
      h("section.card.row", null, h("div.grow", null, h("h2", null, "עוד לא בשרת?"), h("p", null, `${state.members} חברים כבר בפנים.`)), h("a.btn", { href: INVITE, ...outside }, "הצטרפות")),
      notes()];
    const ready = left(me.daily_at) === 0, mine = state.raffles[0]?.mine ?? 0, look = me.roblox?.look;
    return [
      h("section.card", null,
        h("div.row", null, h("div.face" + (look ? ".look" : ""), null, h("img", { src: local(look) ?? me.avatar, alt: "" })),
          h("div.grow.stack", { style: { gap: "7px" } }, h("div.wrap", null, h("h2", null, h("bdi", null, me.name)), h("span.level", null, `רמה ${me.level}`)),
            meter(me.xp / me.need, { style: { "--a": "#6fc3ff", "--b": "#2a72e8" } }), h("p.small", null, `עוד ${num(me.need - me.xp)} XP לרמה ${me.level + 1}`))),
        h("div.facts", null, h("div", null, h("b", null, me.streak), "ימים ברצף"), h("div", null, h("b", null, en("#" + me.rank)), "בטבלה"), h("div", null, h("b", null, mine), "כרטיסים"))),
      h("section.card.row", null, h("img", { src: "i-gift.webp", alt: "", width: 70, height: 70 }), h("div.grow", null, h("h2", null, "המתנה היומית"), h("p", null, ready ? "כל יום ברצף מגדיל אותה." : ["המתנה הבאה בעוד ", h("b", { dir: "ltr", "data-until": me.daily_at }, hms(left(me.daily_at)))])),
        ready && h("button.btn.gold", { onclick: (e) => act(e.currentTarget, "daily") }, "לקחת")),
      !me.roblox && linkCard(),
      h("section.card", null, h("div.row", null, h("div.grow", null, h("h2", null, "המשימות של היום"), h("p.small", null, "עושים אותן בשרת. הפרס נכנס לבד.")), h("a.btn.blue", { href: INVITE, ...outside }, "לשרת")),
        state.quests.map((q) => h("div.quest" + (q.done ? ".done" : ""), null, h("span.ico", null, q.done ? "✅" : q.icon), h("p", null, words(q.text)), reward(q.reward),
          !q.done && meter(q.now / q.goal), !q.done && h("span.count", null, en(`${q.now}/${q.goal}`)))),
        h("p.small", null, `כל ה-${state.quests.length} ביחד: בונוס של ${num(state.quest_bonus)} מטבעות.`)),
      h("div.wrap", { style: { "justify-content": "center", gap: "20px" } },
        me.roblox && h("button.text", { onclick: (e) => again(e.currentTarget, "לנתק? לחיצה נוספת", () => act(null, "unlink")) }, `ניתוק `, en(me.roblox.name)),
        h("button.text", { onclick: async () => { await ask("logout"); signOut(); state.me = null; refresh(); } }, "יציאה")),
      notes()];
  },

  missions() {
    const linked = state.me?.roblox;
    return [
      !state.me && signInCard("מתחברים ומתחילים", "כל badge שיש לך שווה מטבעות, גם אם השגת אותו מזמן."),
      state.me && !linked && linkCard(),
      ...state.missions.flatMap((m) => [h("section.card.badge" + (m.done ? ".done" : ""), null,
        m.icon ? h("img", { src: m.icon, alt: "", loading: "lazy" }) : h("div.none"),
        h("div", null, h("div.top", null, h("h2", null, en(m.name)), !m.done && reward(m.reward)), h("p", null, m.text), h("p.small", null, "במשחק ", en(m.game))),
        h("div.wrap", null, m.done ? h("span.stamp", null, "✅ הושלם · קיבלת ", num(m.reward), " מטבעות") : [
          h("button.btn", { disabled: !linked, onclick: (e) => check(e.currentTarget, m) }, "יש לי, לבדוק"),
          h("a.btn.blue", { href: m.url, ...outside }, "למשחק")])), hidden === m.id && !m.done && openInventory()]),
      !state.missions.length && h("section.card", null, h("h2", null, "אין משימות עכשיו"), h("p", null, "משימות חדשות יופיעו כאן.")),
      notes()];
  },

  raffle() {
    if (!state.raffles.length) return [h("section.card", null, h("h2", null, "אין הגרלה עכשיו"), h("p.lead", null, "הבאה תופיע כאן ובחדר ההגרלות בשרת. בינתיים אוספים מטבעות.")), h("a.btn.wide", { href: "#missions" }, "למשימות"), notes()];
    return [...state.raffles.flatMap((r) => {
      const max = Math.min(state.limit - r.bought, Math.floor((state.me?.coins ?? 0) / state.price)), n = Math.max(1, Math.min(amount, max));
      return [
        h("section.card.prize", null, h("p.loud", null, r.winners > 1 ? `${r.winners} זוכים. הפרס:` : "זוכה אחד. הפרס:"), h("p.big", null, en(r.prize)), clock(r.end)),
        !state.me ? signInCard("רוצים להשתתף?", `${crowd(r.people)} הכרטיס הראשון בחינם.`) :
        h("section.card", null,
          r.joined ? [h("div.chance", null, h("div", null, h("p.small", null, "הכרטיסים שלך"), h("b", null, r.mine), ` מתוך ${num(r.tickets)}`), h("div", { style: { "text-align": "left" } }, h("p.small", null, "הסיכוי שלך"), h("b", null, en(percent(r.mine / r.tickets) + "%")))),
            meter(r.mine / r.tickets, { style: { "--a": "#ffd84a", "--b": "#f0921a" } })]
          : [h("h2", null, "הכרטיס הראשון בחינם"), h("p", null, crowd(r.people)), h("button.btn.wide", { style: { "margin-top": "12px" }, onclick: (e) => act(e.currentTarget, "join", { id: r.id, on: true }) }, "נכנסים להגרלה")]),
        state.me && h("section.card", null, h("h2", null, "עוד כרטיסים"), h("p", null, `כל כרטיס עולה ${num(state.price)} מטבעות ומגדיל את הסיכוי. עד ${state.limit} בכל הגרלה.` + (r.bought ? ` קנית כבר ${r.bought}.` : "")),
          max > 0 ? h("div.buy", null, h("div.step", null,
            h("button", { "aria-label": "עוד כרטיס", disabled: n >= max, onclick: () => ((amount = n + 1), draw()) }, "+"), h("output", null, n), h("button", { "aria-label": "פחות כרטיס", disabled: n <= 1, onclick: () => ((amount = n - 1), draw()) }, "−")),
            h("button.btn.gold", { onclick: async (e) => { const o = await act(e.currentTarget, "tickets", { id: r.id, count: n }); if (o?.ok) (amount = 1), draw(); } }, "קונים · ", num(n * state.price), h("img", { src: "i-coin.webp", alt: "מטבעות", width: 30, height: 30 })))
          : r.bought >= state.limit ? h("p.note", { style: { "margin-top": "12px" } }, "קנית את כל הכרטיסים שאפשר. בהצלחה!")
          : h("div.stack", { style: { "margin-top": "12px" } }, meter(state.me.coins / state.price, { style: { "--a": "#ffd84a", "--b": "#f0921a" } }), h("p", null, `חסרים ${num(state.price - state.me.coins)} מטבעות לכרטיס.`), h("a.btn", { href: "#missions" }, "למשימות"))),
        r.joined && h("button.text", { style: { "justify-self": "center" }, onclick: (e) => again(e.currentTarget, "לצאת? לחיצה נוספת", () => act(null, "join", { id: r.id, on: false })) }, "יציאה מההגרלה")];
    }), notes()];
  },

  shop() {
    const coins = state.me?.coins ?? 0;
    return [
      !state.me && signInCard("החנות פתוחה לחברים", "צבע חדש לשם שלך בשרת, תמורת מטבעות."),
      h("div.goods", null, state.shop.map((s) => h("section.card.good", { style: { "--r": s.color } }, h("div.plate", null, h("b.loud", null, s.name)),
        h("div.foot", null, s.owned ? h("span.stamp", { style: { "justify-content": "center" } }, "✅ אצלך")
          : coins >= s.price ? h("button.btn" + (sure === s.id ? ".gold" : ""), { onclick: (e) => buy(e.currentTarget, s) }, sure === s.id ? "בטוח? לקנות" : [num(s.price), h("img", { src: "i-coin.webp", alt: "מטבעות", width: 30, height: 30 })])
          : [h("div", null, reward(s.price)), state.me && meter(coins / s.price, { style: { "--a": "#ffd84a", "--b": "#f0921a" } }), state.me && h("p.small", null, `חסרים ${num(s.price - coins)}`)])))),
      notes()];
  },

  top() {
    if (!state.me) return [signInCard("הטבלה סגורה", "את השמות והתמונות רואים רק חברי השרת."), notes()];
    const unit = { xp: "XP", coins: "מטבעות", quests: "משימות" }, rows = state.top[board];
    return [
      h("div.seg", null, Object.entries({ xp: "רמות", coins: "מטבעות", quests: "משימות" }).map(([k, t]) => h("button", { "aria-pressed": String(k === board), onclick: () => ((board = k), world?.podium(best()), draw()) }, t))),
      rows.length ? h("ol.card.rank", null, rows.map((p, i) => h("li" + (p.me ? ".me" : ""), null, h("b", null, i + 1), h("img", { src: p.avatar, alt: "", loading: "lazy", width: 46, height: 46 }),
        h("div.who", null, h("bdi", null, p.name), h("span.small", null, `רמה ${p.level}`)), h("span", { dir: board === "xp" && "ltr" }, h("b", null, num(p.value)), " ", h("span.small", null, unit[board])))))
        : h("section.card", null, h("p.lead", null, "עוד אין כאן אף אחד. מי ראשון?")),
      notes()];
  },
};

const percent = (x) => (x >= 0.995 ? 100 : x < 0.1 ? (x * 100).toFixed(1) : Math.round(x * 100));
const clock = (end) => h("div.clock", { "data-until": end, "data-kind": "clock" }, ["ימים", "שעות", "דקות", "שניות"].map((t, i) => {
  const s = left(end);
  return h("div", null, two([s / 86400, (s / 3600) % 24, (s / 60) % 60, s % 60][i]), h("small", null, t));
}));

// a second press within four seconds, for things that are hard to take back
function again(button, text, run) {
  if (button.dataset.sure) return run();
  const old = [...button.childNodes];
  button.dataset.sure = 1;
  button.textContent = text;
  setTimeout(() => { delete button.dataset.sure; button.replaceChildren(...old); }, 4000);
}
async function buy(button, s) {
  if (sure !== s.id) {
    sure = s.id;
    draw();
    setTimeout(() => { if (sure === s.id) (sure = null), draw(); }, 4000);
    return;
  }
  sure = null;
  await act(button, "role", { id: s.id });
}
async function check(button, m) {
  const out = await act(button, "mission", { id: m.id });
  hidden = out?.code === "private" ? m.id : null;
  draw();
}
const openInventory = () => h("section.note", { role: "alert" }, h("h2", { style: { font: "700 20px/1.3 var(--display)" } }, "המלאי שלך ברובלוקס מוסתר"),
  h("p", null, "בהגדרות הפרטיות של רובלוקס פותחים את ", en("Inventory"), " לכולם (", en("Everyone"), "), חוזרים לכאן ובודקים שוב. אחרי הבדיקה אפשר להסתיר בחזרה."));
const crowd = (n) => (n > 1 ? `${n} משתתפים כרגע.` : n ? "משתתף אחד כרגע." : "עוד אין משתתפים.");

// connecting a Roblox account: a star on a game proves who owns it, so no password is ever needed
function linkCard() {
  if (link && left(link.until) === 0) link = null;
  if (link) return h("section.card.stack", null,
    h("div.row", null, h("div.face", { style: { width: "72px", height: "72px" } }, link.head && h("img", { src: link.head, alt: "" })), h("div.grow", null, h("h2", null, "זה החשבון שלך?"), h("p", null, en("@" + link.name)))),
    h("p", null, "כדי להוכיח, נכנסים מהחשבון הזה למשחק ", en(link.game), " ומסמנים כוכב (", en("Favorite"), "). לא צריך לשחק, ואפשר להוריד את הכוכב אחרי החיבור."),
    h("div.wrap", null, h("a.btn.blue", { href: link.url, ...outside }, "לעמוד המשחק"), h("button.btn", { onclick: async (e) => { const o = await act(e.currentTarget, "link_check"); if (o?.ok || o?.code === "link_over") (link = null), draw(); } }, "סימנתי, לבדוק")),
    h("button.text", { style: { "justify-self": "start" }, onclick: () => ((link = null), draw()) }, "זה לא החשבון שלי"));
  const input = h("input", { value: typed, oninput: () => (typed = input.value), placeholder: "Username", "aria-label": "שם המשתמש ברובלוקס", maxlength: 21, autocomplete: "off", autocapitalize: "off", spellcheck: "false", onkeydown: (e) => e.key === "Enter" && next.click() });
  const next = h("button.btn", { onclick: async () => { if (input.value.trim() && (await act(next, "link", { name: input.value.trim() }))?.ok) draw(); } }, "המשך");
  return h("section.card.stack", null, h("div", null, h("h2", null, "מחברים את הרובלוקס"), h("p", null, "ככה אפשר לראות אילו badges יש לך. כותבים את שם המשתמש:")), h("div.field", null, input, next),
    h("p.small", null, "לא מבקשים סיסמה, אף פעם. חברי השרת יראו את השם ואת הדמות שלך."));
}

function draw() {
  document.body.dataset.view = view;
  $("title").textContent = VIEWS[view];
  document.title = view === "home" ? "הלובי של רובלוקס ישראל" : `${VIEWS[view]} · רובלוקס ישראל`;
  for (const a of document.querySelectorAll(".tabs a")) a.dataset.to === view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  $("well").replaceChildren(...(state ? windows[view]() : [h("section.card.stack", null, problem
    ? [h("h2", null, "הבוט ישן"), h("p.lead", null, problem), h("button.btn", { onclick: (e) => (e.currentTarget.classList.add("busy"), refresh()) }, "לנסות שוב")]
    : h("p.lead", null, "מתחברים לבוט..."))]).flat().filter(Boolean));
  const dot = (to, on) => document.querySelector(`.tabs [data-to=${to}]`).toggleAttribute("data-dot", !!on);
  dot("home", state?.me && left(state.me.daily_at) === 0);
  dot("raffle", state?.me && state.raffles[0] && !state.raffles[0].joined);
}

function route() {
  const to = location.hash.slice(1);
  const next = VIEWS[to] ? to : "home";
  const moved = next !== view;
  view = next;
  problemCard = moved ? null : problemCard;
  draw();
  if (!moved) return;
  const w = $("window");
  w.classList.remove("pop");
  void w.offsetWidth;
  w.classList.add("pop");
  $("well").scrollTop = 0;
  if (narrow.matches && scrollY > innerHeight * 0.3) scrollTo({ top: 0, behavior: "smooth" });
  world?.go(view);
}

// ───────────── start ─────────────
const narrow = matchMedia("(max-width: 900px)");
function measure() {
  const c = $("world"), b = c.parentElement.getBoundingClientRect();
  world?.size(b.width, b.height, narrow.matches ? 0 : innerWidth - $("window").getBoundingClientRect().left + 118);
}
addEventListener("hashchange", route);
addEventListener("resize", measure);
document.addEventListener("visibilitychange", () => !document.hidden && state && refresh());
setInterval(() => !document.hidden && state && !document.querySelector(".busy, input:focus") && refresh(), 90_000);

(async () => {
  const back = comeBack();
  if (VIEWS[location.hash.slice(1)]) view = location.hash.slice(1);
  draw();
  purse();
  await back;
  if (!state) await refresh();
})();

createWorld($("world"), { small: narrow.matches, onStation: (name) => (location.hash = name) }).then((w) => {
  world = w;
  measure();
  w.go(view, view === "home" ? false : undefined);
  if (state) {
    w.badges(state.missions);
    w.podium(best());
    w.member(mate());
    w.drum(state.raffles[0]?.tickets ?? 0, state.raffles[0]?.mine ?? 0);
  } else w.podium([]);
  $("world").classList.add("on");
}).catch((e) => console.warn("3D is not available:", e)).finally(() => $("loading").classList.add("off"));
