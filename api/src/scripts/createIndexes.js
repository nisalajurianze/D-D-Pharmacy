import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { env } from "../config/env.js";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const modelsDirectory = path.resolve(scriptDirectory, "../models");

for (const filename of (await readdir(modelsDirectory)).filter((name) => name.endsWith(".js")).sort()) {
  await import(pathToFileURL(path.join(modelsDirectory, filename)).href);
}

await mongoose.connect(env.MONGODB_URI, {
  autoIndex: false,
  serverSelectionTimeoutMS: 10_000,
  retryWrites: true,
  retryReads: true
});

try {
  for (const modelName of mongoose.modelNames().sort()) {
    await mongoose.model(modelName).createIndexes();
    console.log(`Indexes ready: ${modelName}`);
  }
} finally {
  await mongoose.disconnect();
}
