import { readFileSync } from "node:fs";
import { MongoClient } from "mongodb";
export async function connect() {
  const uri =
    process.env.MONGODB_URI ||
    (process.env.NODE_ENV !== "production" &&
      readFileSync("example.env.md", "utf8").match(
        /mongodb\+srv:\/\/[^\s`]+/,
      )?.[0]);
  if (!uri) throw Error("Missing MONGODB_URI");
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 30000,
    family: 4,
    connectTimeoutMS: 12000,
  });
  const db = client.db(process.env.MONGODB_DB || "direction_trial");
  try {
    await db.command({ ping: 1 });
    return { client, db };
  } catch (e) {
    await client.close();
    throw e;
  }
}
if (import.meta.main) {
  try {
    const { client, db } = await connect();
    console.log(
      "Ping OK, existing collection count:",
      (await db.listCollections({}, { nameOnly: true }).toArray()).length,
    );
    await client.close();
  } catch (e: any) {
    console.error("Atlas check failed", e.name, e.code, e.cause?.code);
    process.exitCode = 1;
  }
}
