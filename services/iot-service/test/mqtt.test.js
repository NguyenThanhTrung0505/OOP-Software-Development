// Chạy script mock thật qua broker thật. Cần Mosquitto: docker compose up -d mosquitto
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import mqtt from "mqtt";
import { MQTT_BROKER_URL, mqttAuth } from "../src/env.js";
import { TELEMETRY_FILTER, parseTelemetry, statusTopic } from "../src/mqtt/telemetry.contract.js";

const mock = fileURLToPath(new URL("../mock/sensor-mock.js", import.meta.url));

async function capture(...args) {
    const sub = await mqtt.connectAsync(MQTT_BROKER_URL, mqttAuth);
    const got = [];
    sub.on("message", (topic, payload) => got.push(parseTelemetry(topic, payload)));
    try {
        await sub.subscribeAsync(TELEMETRY_FILTER, { qos: 1 });
        const { stdout } = await promisify(execFile)(process.execPath, [mock, "--interval", "0.05", ...args]);
        const sent = stdout.split("\n").filter((l) => l.includes("/telemetry ")).length;
        for (let i = 0; i < 100 && got.length < sent; i += 1) await new Promise((r) => setTimeout(r, 20));
        assert.equal(got.length, sent);
        return got;
    } finally {
        await sub.endAsync();
    }
}

test("mock gửi đủ tin đúng hợp đồng cho mọi thiết bị", async () => {
    const got = await capture("--count", "3");
    assert.equal(got.length, 9);
    assert.equal(new Set(got.map((g) => g.message.device_code)).size, 3);
    for (const g of got) assert.deepEqual(g.errors, []);
});

test("tin lặp đi qua broker giữ nguyên msg_id và time", async () => {
    const [a, b] = await capture("--count", "1", "--device", "MOCK-A1-01", "--scenario", "duplicate");
    assert.deepEqual(a, b);
});

test("mock thoát thì status retained là offline", async () => {
    const sub = await mqtt.connectAsync(MQTT_BROKER_URL, mqttAuth);
    try {
        const next = new Promise((resolve) =>
            sub.once("message", (_, p, packet) => resolve([JSON.parse(p).status, packet.retain])),
        );
        await sub.subscribeAsync(statusTopic("MOCK-A1-01"), { qos: 1 });
        assert.deepEqual(await next, ["offline", true]);
    } finally {
        await sub.endAsync();
    }
});
