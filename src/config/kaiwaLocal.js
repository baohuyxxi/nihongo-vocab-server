import mongoose from "mongoose";
import dotenv from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import Question from "../models/KaiwaQuestion.js";
import Session from "../models/KaiwaPracticeSession.js";

export const rewriteVersion = 3;
export let localRewrite = false;

export async function configureLocalKaiwa() {
  const file = new URL("../../.env.kaiwa.local", import.meta.url);
  if (process.env.VERCEL || process.env.NODE_ENV === "production" ||
      process.env.PORT !== "5000" || !existsSync(file) ||
      dotenv.parse(readFileSync(file)).KAIWA_LOCAL_REWRITE !== "1") return;
  const db = await mongoose.createConnection("mongodb://127.0.0.1:27017/nihongo_vocab", {
    directConnection: true, serverSelectionTimeoutMS: 4000,
  }).asPromise();
  const hello = await db.db.admin().command({ hello: 1 });
  if (hello.setName || hello.msg === "isdbgrid") throw new Error("Expected local standalone MongoDB");
  // Keep unrelated resources on their existing connection.
  Question.useConnection(db);
  Session.useConnection(db);
  await Promise.all([Question.createIndexes(), Session.createIndexes()]);
  localRewrite = true;
}
