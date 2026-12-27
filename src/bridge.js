// The bridge between the website and the bot. The bot opens a connection to it and keeps it open; every question from the
// site goes down that connection and the answer comes back. Nothing is stored here, and all the rules are checked by the bot.
import { DurableObject } from "cloudflare:workers";

const MAX_BODY = 4096;
const WAIT = 25_000;
const CALLS = 60; // questions from one address in a minute

const sha256 = async (text) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");

export class Bridge extends DurableObject {
  waiting = new Map(); // question id: function that takes the answer
  calls = new Map(); // address: times of the last questions

  async fetch(request) {
    if (request.headers.get("Upgrade") === "websocket") {
      for (const old of this.ctx.getWebSockets()) old.close(1012, "A newer connection replaced this one");
      const { 0: theirs, 1: ours } = new WebSocketPair();
      this.ctx.acceptWebSocket(ours);
      return new Response(null, { status: 101, webSocket: theirs });
    }
    const { address, ask } = await request.json();
    if (this.tooMany(address)) return Response.json({ ok: false, code: "slow", text: "לאט לאט! נסו שוב בעוד דקה." });
    const bot = this.ctx.getWebSockets().find((ws) => ws.readyState === WebSocket.OPEN);
    if (!bot) return Response.json({ ok: false, code: "asleep", text: "הבוט ישן עכשיו. נסו שוב בעוד כמה דקות." });
    const id = crypto.randomUUID();
    const answer = new Promise((done) => {
      const timer = setTimeout(() => done({ ok: false, code: "asleep", text: "הבוט לא ענה. נסו שוב." }), WAIT);
      this.waiting.set(id, (out) => (clearTimeout(timer), done(out)));
    });
    try {
      bot.send(JSON.stringify({ ...ask, id }));
      return Response.json(await answer);
    } catch {
      return Response.json({ ok: false, code: "asleep", text: "הבוט ישן עכשיו. נסו שוב בעוד כמה דקות." });
    } finally {
      this.waiting.delete(id);
    }
  }

  tooMany(address) {
    const now = Date.now();
    if (this.calls.size > 5000) this.calls.clear();
    const recent = (this.calls.get(address) ?? []).filter((t) => t > now - 60_000);
    recent.push(now);
    this.calls.set(address, recent);
    return recent.length > CALLS;
  }

  webSocketMessage(_ws, message) {
    try {
      const { id, out } = JSON.parse(message);
      this.waiting.get(id)?.(out);
    } catch {
      // not an answer
    }
  }

  webSocketClose(ws) {
    ws.close();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const bridge = env.BRIDGE.get(env.BRIDGE.idFromName("bot"));

    if (url.pathname === "/bot") {
      const key = (request.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
      if (request.headers.get("Upgrade") !== "websocket" || (await sha256(key)) !== env.BOT_KEY_SHA256) return new Response("No", { status: 403 });
      return bridge.fetch(request);
    }

    const origin = request.headers.get("Origin");
    if (url.pathname !== "/api" || !env.SITES.split(" ").includes(origin)) return new Response("Not found", { status: 404 });
    const headers = { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin", "Cache-Control": "no-store" };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return new Response("POST only", { status: 405, headers });
    const body = await request.text();
    if (body.length > MAX_BODY) return new Response("Too long", { status: 413, headers });
    let ask;
    try {
      const { op, session, data } = JSON.parse(body);
      ask = { op, session, data };
    } catch {
      return new Response("Not JSON", { status: 400, headers });
    }
    const answer = await bridge.fetch("https://bridge/ask", { method: "POST", body: JSON.stringify({ address: request.headers.get("CF-Connecting-IP") ?? "?", ask }) });
    return new Response(answer.body, { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
  },
};
