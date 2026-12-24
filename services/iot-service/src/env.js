import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(file)) process.loadEnvFile(file); // biến môi trường có sẵn được ưu tiên

// Mặc định khớp .env.example ở thư mục gốc.
export const DATABASE_URL =
    process.env.DATABASE_URL ?? "postgresql://cronks:cronks_secret@localhost:5433/cronks_db";
export const MQTT_BROKER_URL = process.env.MQTT_BROKER_URL ?? "mqtt://localhost:1883";
export const mqttAuth = {
    username: process.env.MQTT_USERNAME || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
};
