import fs from "node:fs";
import path from "node:path";
import webpush from "web-push";
import { env } from "./env.js";

const VAPID_FILE_PATH = process.env.VAPID_KEY_FILE
  ? path.resolve(process.env.VAPID_KEY_FILE)
  : path.join(process.cwd(), ".cache", "vapid_keys.json");

let publicKey = env.VAPID_PUBLIC_KEY;
let privateKey = env.VAPID_PRIVATE_KEY;

if (!publicKey || !privateKey) {
  // Try loading from cached JSON file
  if (fs.existsSync(VAPID_FILE_PATH)) {
    try {
      const keys = JSON.parse(fs.readFileSync(VAPID_FILE_PATH, "utf8"));
      publicKey = keys.publicKey;
      privateKey = keys.privateKey;
      console.log("[Push Notification] Loaded cached VAPID keys");
    } catch (err) {
      console.error("[Push Notification] Failed to parse vapid_keys.json:", err.message);
    }
  }

  // If still not available, generate fresh ones and cache them
  if (!publicKey || !privateKey) {
    try {
      const generated = webpush.generateVAPIDKeys();
      publicKey = generated.publicKey;
      privateKey = generated.privateKey;
      fs.mkdirSync(path.dirname(VAPID_FILE_PATH), { recursive: true });
      fs.writeFileSync(VAPID_FILE_PATH, JSON.stringify({ publicKey, privateKey }, null, 2), "utf8");
      console.log("[Push Notification] Generated and cached local VAPID keys");
    } catch (err) {
      console.error("[Push Notification] Failed to generate VAPID keys:", err.message);
    }
  }
}

if (publicKey && privateKey) {
  try {
    webpush.setVapidDetails(
      env.VAPID_SUBJECT,
      publicKey,
      privateKey
    );
    console.log("[Push Notification] web-push configured successfully");
  } catch (err) {
    console.error("[Push Notification] web-push configuration error:", err.message);
  }
} else {
  console.warn("[Push Notification] Web push functionality is disabled because VAPID keys could not be generated or loaded");
}

export { webpush, publicKey as vapidPublicKey };
