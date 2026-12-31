import { setupPush } from "./push.ts";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { bodyLimit } from "hono/body-limit";
import { getConnInfo } from "@hono/node-server/conninfo";
import { MongoServerError } from "mongodb";
import { isIP } from "node:net";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { connect } from "./db.ts";
import { initial, schema, type State } from "../shared/model.ts";
const prod = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 3000);
const origin =
  process.env.APP_ORIGIN ||
  process.env.RENDER_EXTERNAL_URL ||
  "http://localhost:" + port;
if (prod && !origin.startsWith("https://")) throw Error("Set HTTPS APP_ORIGIN");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const random = () => randomBytes(32).toString("hex");
const derive = (p: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      p,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
const { db, client } = await connect().catch((e) => {
  const reasons = Array.from(e.reason?.servers?.values() ?? [], (s: any) => [
    s.error?.name,
    s.error?.cause?.code,
    s.error?.code,
  ]);
  console.error("Atlas unavailable", e.name, e.code, reasons);
  process.exit(1);
});

type Account = {
  _id: string;
  user_id: string;
  email: string;
  salt: string;
  password: string;

  rev: number;
  data: State;
};
const users = db.collection<Account>("users");
const attempts = db.collection<{
  _id: string;
  user_id: string;
  count: number;
  expires: Date;
}>("login_attempts");
const backups = db.collection<{ _id: string; user_id: string; data: State }>(
  "backups",
);
await attempts.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });

const sessions = db.collection<{ _id: string; user_id: string; expires: Date }>(
  "sessions",
);
await Promise.all([
  users.createIndex({ email: 1 }, { unique: true }),
  sessions.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
  backups.createIndex({ user_id: 1, _id: -1 }),
]);
async function snapshot(id: string, data: State) {
  // Keep the original owner's date-only backup keys compatible.
  const date = new Date().toISOString().slice(0, 10);
  const key = id === "owner" ? date : id + ":" + date;
  await backups.updateOne(
    { _id: key },
    { $setOnInsert: { user_id: id, data } },
    { upsert: true },
  );
  const stale = await backups
    .find({ user_id: id }, { projection: { _id: 1 } })
    .sort({ _id: -1 })
    .skip(7)
    .toArray();
  if (stale.length)
    await backups.deleteMany({
      user_id: id,
      _id: { $in: stale.map((s) => s._id) },
    });
}
async function backup() {
  for await (const u of users.find(
    { rev: { $gt: 0 } },
    { projection: { data: 1 } },
  )) {
    await snapshot(u._id, u.data);
  }
}
const runBackup = () =>
  backup().catch(() => console.error("Daily snapshot failed"));
await runBackup();
setInterval(runBackup, 3600000).unref();
const app = new Hono();
app.use(
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      objectSrc: ["'none'"],
      baseUri: ["'none'"],
      frameAncestors: ["'none'"],
    },
  }),
);
app.onError((err, c) => {
  console.error("Request failed", err.name);
  return c.json({ error: "Request failed" }, 500);
});
app.use("/api/*", bodyLimit({ maxSize: 5_000_000 }), async (c, next) => {
  c.header("Cache-Control", "no-store");
  if (
    c.req.method !== "GET" &&
    (c.req.header("origin") !== origin ||
      c.req.header("content-type") !== "application/json")
  )
    return c.body(null, 403);
  await next();
});
const api = "/api/v1";
const opts = {
  httpOnly: true,
  secure: origin.startsWith("https:"),
  sameSite: "Strict" as const,
  path: "/",
};

const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(4).max(6),
});
async function allowed(key: string, limit: number) {
  const bucket = Math.floor(Date.now() / 600000);
  const hits = await attempts.findOneAndUpdate(
    { _id: hash(key) + ":" + bucket },
    {
      $inc: { count: 1 },
      $setOnInsert: {
        user_id: hash(key),
        expires: new Date(Date.now() + 1200000),
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  return !!hits && hits.count <= limit;
}
let hashing = 0;
for (const route of ["signup", "login"]) {
  app.post(api + "/" + route, bodyLimit({ maxSize: 4096 }), async (c) => {
    const forwarded =
      process.env.TRUST_PROXY === "1" ? c.req.header("x-real-ip") : undefined;
    const ip =
      forwarded && isIP(forwarded)
        ? forwarded
        : getConnInfo(c).remote.address || "unknown";
    const signup = route === "signup";
    if (!(await allowed(route + ":" + ip, signup ? 10 : 60)))
      return c.body(null, 429);
    const parsed = credentials.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.body(null, 400);
    const { email, password } = parsed.data;
    if (!signup && !(await allowed("account:" + email, 10)))
      return c.body(null, 429);
    const user = signup
      ? null
      : await users.findOne(
          { email },
          { projection: { password: 1, salt: 1 } },
        );
    const salt = user?.salt ?? random();
    if (hashing >= 2) return c.body(null, 503);
    hashing++;
    let derived: Buffer;
    try {
      derived = await derive(password, salt);
    } finally {
      hashing--;
    }
    const id = user?._id ?? random();
    if (signup) {
      try {
        await users.insertOne({
          _id: id,
          user_id: id,
          email,
          salt,
          password: derived.toString("hex"),
          rev: 0,
          data: initial(),
        });
      } catch (e) {
        if (e instanceof MongoServerError && e.code === 11000)
          return c.body(null, 409);
        throw e;
      }
    } else if (
      !user ||
      !timingSafeEqual(derived, Buffer.from(user.password, "hex"))
    )
      return c.body(null, 401);
    const session = random();
    await sessions.insertOne({
      _id: hash(session),
      user_id: id,
      expires: new Date(Date.now() + 2592000000),
    });
    const previous = getCookie(c, "session");
    if (previous) {
      await sessions.deleteOne({ _id: hash(previous) });
      await db
        .collection("push_devices")
        .deleteMany({ session: hash(previous) });
    }
    deleteCookie(c, "device", opts);
    setCookie(c, "session", session, { ...opts, maxAge: 2592000 });
    return c.json({ ok: true }, signup ? 201 : 200);
  });
}
function auth(c: Parameters<typeof getCookie>[0]) {
  return sessions.findOne({
    _id: hash(getCookie(c, "session") || ""),
    expires: { $gt: new Date() },
  });
}
const stopPush = await setupPush(app, db, origin, auth);
app.post(api + "/logout", async (c) => {
  await db
    .collection("push_devices")
    .deleteMany({ session: hash(getCookie(c, "session") || "") });
  await sessions.deleteOne({ _id: hash(getCookie(c, "session") || "") });
  deleteCookie(c, "session", opts);
  return c.json({ ok: true });
});
app.get(api + "/state", async (c) => {
  const session = await auth(c);
  if (!session) return c.body(null, 401);
  const user = await users.findOne(
    { _id: session.user_id },
    { projection: { data: 1, rev: 1, user_id: 1, email: 1, _id: 0 } },
  );
  return user
    ? c.json({ ...user, expires: session.expires })
    : c.body(null, 401);
});
app.put(api + "/state", async (c) => {
  const session = await auth(c);
  if (!session) return c.body(null, 401);
  // If the browser switched accounts, never apply a stale tab's edits.
  if (c.req.header("x-direction-account") !== session.user_id)
    return c.body(null, 401);
  const input = z
    .object({ rev: z.int().nonnegative(), data: schema })
    .safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.body(null, 400);
  const { rev, data } = input.data;
  const result = await users.updateOne(
    { _id: session.user_id, rev },
    { $set: { data }, $inc: { rev: 1 } },
  );
  if (!result.matchedCount) return c.body(null, 409);
  if (rev === 0)
    await snapshot(session.user_id, data).catch(() =>
      console.error("Initial snapshot failed"),
    );
  return c.json({ rev: rev + 1 });
});
app.get("/health", async (c) => {
  await db.command({ ping: 1 });
  return c.text("ok");
});
app.use("/*", serveStatic({ root: "./dist" }));
const server = serve({
  fetch: app.fetch,
  hostname: prod ? "0.0.0.0" : "127.0.0.1",
  port,
});
console.log("Direction", origin);
process.on("SIGTERM", () => {
  stopPush();
  server.close(() => client.close());
});
