import { createHash } from "node:crypto";
import {
  generateVAPIDKeys,
  sendNotification,
  type PushSubscription,
} from "web-push";
import { z } from "zod";
import type { Db } from "mongodb";
import type { Hono, Context } from "hono";
import type { State } from "../shared/model.ts";
import { scheduledAlerts } from "../shared/reminders.ts";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export const subscriptionSchema = z.object({
  endpoint: z
    .string()
    .max(2048)
    .refine((s) => {
      try {
        const u = new URL(s);
        return (
          u.protocol === "https:" &&
          !u.username &&
          !u.password &&
          !u.port &&
          [
            "web.push.apple.com",
            "fcm.googleapis.com",
            "updates.push.services.mozilla.com",
          ].includes(u.hostname) &&
          u.pathname.length > 1
        );
      } catch {
        return false;
      }
    }),
  keys: z.object({
    p256dh: z.string().regex(/^[\w-]{87}$/),
    auth: z.string().regex(/^[\w-]{22}$/),
  }),
});
type Device = {
  _id: string;
  user_id: string;
  session: string;
  expires: Date;
  subscription: PushSubscription;
  site: string;
};
type Session = { _id: string; user_id: string; expires: Date };
export async function setupPush(
  app: Hono,
  db: Db,
  origin: string,
  auth: (c: Context) => Promise<Session | null>,
) {
  const site = digest(origin);
  const devices = db.collection<Device>("push_devices");
  const keys = db.collection<{
    _id: string;
    publicKey: string;
    privateKey: string;
  }>("push_config");
  const attempts = db.collection<{
    _id: string;
    user_id: string;
    expires: Date;
  }>("push_deliveries");
  await Promise.all([
    devices.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    devices.createIndex({ site: 1, session: 1 }),
    attempts.createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
  ]);
  // Stable signing identity across free service restarts. Never expose the private key to clients.
  const pair = await keys.findOneAndUpdate(
    { _id: site },
    { $setOnInsert: generateVAPIDKeys() },
    { upsert: true, returnDocument: "after" },
  );
  if (!pair) throw Error("Missing Web Push identity");
  const options = {
    TTL: 120,
    urgency: "high" as const,
    timeout: 9000,
    vapidDetails: {
      subject:
        process.env.VAPID_SUBJECT ||
        "https://github.com/ARSHADAMEEN00/Direction-App",
      publicKey: pair.publicKey,
      privateKey: pair.privateKey,
    },
  };
  const path = "/api/v1/reminders";
  app.get(path, async (c) => {
    const session = await auth(c);
    if (!session) return c.body(null, 401);
    const device = await devices.findOne(
      { site, session: session._id },
      { projection: { _id: 1 } },
    );
    return c.json({ publicKey: pair.publicKey, enabled: !!device });
  });
  app.post(path, async (c) => {
    const session = await auth(c);
    if (!session) return c.body(null, 401);
    const body = z
      .discriminatedUnion("action", [
        z.object({
          action: z.literal("enable"),
          subscription: subscriptionSchema,
        }),
        z.object({ action: z.literal("disable") }),
        z.object({ action: z.literal("test") }),
      ])
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.body(null, 400);
    const filter = { site, session: session._id, user_id: session.user_id };
    if (body.data.action === "test") {
      const device = await devices.findOne(filter);
      if (!device) return c.body(null, 404);
      const rate = await attempts.updateOne(
        { _id: "test:" + session._id + ":" + Math.floor(Date.now() / 30000) },
        {
          $setOnInsert: {
            user_id: session.user_id,
            expires: new Date(Date.now() + 60000),
          },
        },
        { upsert: true },
      );
      if (!rate.upsertedCount) return c.body(null, 429);
      try {
        await sendNotification(
          device.subscription,
          JSON.stringify({
            title: "Direction",
            body: "Test received. Task reminders are on.",
            tag: "direction-test",
          }),
          options,
        );
      } catch {
        return c.body(null, 502);
      }
    } else if (body.data.action === "disable") {
      await devices.deleteMany(filter);
    } else {
      const subscription = body.data.subscription;
      const _id = digest(site + subscription.endpoint);
      await devices.updateOne(
        { _id },
        { $set: { ...filter, expires: session.expires, subscription } },
        { upsert: true },
      );
      await devices.deleteMany({ ...filter, _id: { $ne: _id } });
    }
    return c.json({ ok: true });
  });
  const accounts = db.collection<{ _id: string; data: State }>("users");
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      const byAccount = new Map<string, ReturnType<typeof scheduledAlerts>>();
      for await (const device of devices.find({
        site,
        expires: { $gt: now },
      })) {
        try {
          let events = byAccount.get(device.user_id);
          if (!events) {
            const account = await accounts.findOne(
              { _id: device.user_id },
              { projection: { data: 1 } },
            );
            if (!account) continue;
            events = scheduledAlerts(account.data, now, 1);
            byAccount.set(device.user_id, events);
          }
          for (const event of events) {
            const tag = digest(event.key);
            const _id = digest(device._id + tag);
            const claim = await attempts.updateOne(
              { _id },
              {
                $setOnInsert: {
                  user_id: device.user_id,
                  expires: new Date(Date.now() + 3 * 86400000),
                },
              },
              { upsert: true },
            );
            if (!claim.upsertedCount) continue;
            try {
              await sendNotification(
                device.subscription,
                JSON.stringify({
                  title: event.title,
                  body: event.body,
                  tag,
                  date: event.date,
                }),
                options,
              );
            } catch (e) {
              const status = (e as { statusCode?: number }).statusCode;
              if (status === 404 || status === 410)
                await devices.deleteOne({
                  _id: device._id,
                  session: device.session,
                });
              else if (!status || status >= 500)
                await attempts.deleteOne({ _id });
            }
          }
        } catch {
          console.warn("Could not process reminder subscription");
        }
      }
    } finally {
      running = false;
    }
  }
  const run = () =>
    tick().catch(() => console.warn("Reminder check unavailable"));
  void run();
  const timer = setInterval(run, 15000);
  timer.unref();
  return () => clearInterval(timer);
}
