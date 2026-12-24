// Giả lập nền tảng IoT: mỗi thiết bị là một kết nối MQTT riêng để có Last Will riêng.
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import mqtt from "mqtt";
import { MQTT_BROKER_URL, mqttAuth } from "../src/env.js";
import { statusTopic } from "../src/mqtt/telemetry.contract.js";
import { SCENARIOS, createDevice, createRandom } from "./simulator.js";

const HELP = `Cách dùng: npm run mock -- [tuỳ chọn]
  --interval <giây>   chu kỳ gửi (mặc định 10)
  --count <n>         số nhịp rồi dừng (mặc định chạy mãi, Ctrl+C để dừng)
  --device <mã>       chỉ chạy một thiết bị trong mock/devices.json
  --seed <số>         lặp lại cùng dãy số đo
  --scenario <tên>    một trong:
${Object.entries(SCENARIOS)
    .map(([k, v]) => `      ${k.padEnd(15)} ${v}`)
    .join("\n")}`;

function readOptions() {
    const { values } = parseArgs({
        options: {
            interval: { type: "string", default: "10" },
            count: { type: "string" },
            device: { type: "string" },
            seed: { type: "string" },
            scenario: { type: "string", default: "normal" },
            help: { type: "boolean", default: false },
        },
    });
    if (values.help) {
        console.log(HELP);
        process.exit(0);
    }
    const interval = Number(values.interval);
    const count = values.count === undefined ? Infinity : Number(values.count);
    const seed = values.seed === undefined ? Date.now() : Number(values.seed);
    if (!(interval > 0)) throw new Error("--interval phải lớn hơn 0");
    if (count !== Infinity && !(Number.isInteger(count) && count > 0))
        throw new Error("--count phải là số nguyên dương");
    if (!Number.isInteger(seed)) throw new Error("--seed phải là số nguyên");
    if (!Object.hasOwn(SCENARIOS, values.scenario)) throw new Error(`Không có scenario "${values.scenario}"`);
    return { ...values, interval, count, seed };
}

async function main() {
    const opts = readOptions();
    let devices = JSON.parse(await readFile(new URL("./devices.json", import.meta.url), "utf8"));
    if (opts.device) devices = devices.filter((d) => d.device_code === opts.device);
    if (!devices.length) throw new Error(`Không có thiết bị "${opts.device}" trong mock/devices.json`);

    const status = (deviceCode, value) => JSON.stringify({ device_code: deviceCode, status: value });
    const retained = { qos: 1, retain: true };
    const stop = new AbortController();
    for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => stop.abort());

    const clients = [];
    try {
        for (const [i, device] of devices.entries()) {
            const deviceCode = device.device_code;
            const client = await mqtt.connectAsync(MQTT_BROKER_URL, {
                ...mqttAuth,
                clientId: `cronks-mock-${deviceCode}`,
                will: { topic: statusTopic(deviceCode), payload: status(deviceCode, "offline"), ...retained },
            });
            client.on("error", (err) => console.error(`${deviceCode}: ${err.message}`));
            // Khi broker mất kết nối, will đã báo offline; nối lại thì báo online.
            client.on("connect", () =>
                client.publish(statusTopic(deviceCode), status(deviceCode, "online"), retained),
            );
            await client.publishAsync(statusTopic(deviceCode), status(deviceCode, "online"), retained);
            const tick = createDevice(device, {
                random: createRandom(opts.seed + i),
                scenario: opts.scenario,
            });
            clients.push({ client, deviceCode, tick });
        }
        console.log(
            `${clients.length} thiết bị -> ${new URL(MQTT_BROKER_URL).host}, scenario=${opts.scenario}`,
        );

        for (let n = 1; n <= opts.count && !stop.signal.aborted; n += 1) {
            for (const { client, tick } of clients) {
                for (const { topic, payload } of tick()) {
                    await client.publishAsync(topic, payload, { qos: 1 });
                    console.log(`${topic} ${payload}`);
                }
            }
            if (n < opts.count) {
                await sleep(opts.interval * 1000, undefined, { signal: stop.signal }).catch(() => {});
            }
        }
    } finally {
        for (const { client, deviceCode } of clients) {
            if (client.connected) {
                await client.publishAsync(statusTopic(deviceCode), status(deviceCode, "offline"), retained);
            }
            await client.endAsync(!client.connected);
        }
    }
}

main().catch((err) => {
    console.error(`Lỗi: ${err.message || err.code || err}`);
    process.exitCode = 1;
});
