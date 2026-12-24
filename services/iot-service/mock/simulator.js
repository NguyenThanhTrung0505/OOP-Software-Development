// Sinh số đo giả có chu kỳ ngày/đêm. Không đụng mạng để dễ kiểm thử.
import { randomUUID } from "node:crypto";
import { METRICS, telemetryTopic } from "../src/mqtt/telemetry.contract.js";

export const SCENARIOS = {
    normal: "số đo bình thường",
    drought: "độ ẩm đất giảm dần về 0, nhiệt độ cao",
    duplicate: "mỗi tin gửi hai lần, cùng msg_id",
    out_of_order: "kèm một tin cũ hơn 5 phút, gửi sau tin mới",
    out_of_range: "nhiệt độ 999, các chỉ số khác vẫn hợp lệ",
    invalid_json: "payload bị cắt cụt",
    unknown_device: "device_code chưa đăng ký",
};

/** PRNG mulberry32: cùng seed cho cùng dãy số. */
export function createRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), a | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
}

export function createDevice(device, { random = Math.random, scenario = "normal" } = {}) {
    let soil = 45 + random() * 15;
    const noise = (amp) => (random() * 2 - 1) * amp;

    function measure(at) {
        const hour = (at.getUTCHours() + at.getUTCMinutes() / 60 + 7) % 24; // giờ Việt Nam
        const sun = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI)); // 0 ban đêm, 1 lúc 12h
        const drought = scenario === "drought";
        soil -= drought ? 1.5 : 0.05;
        if (!drought && soil < 35) soil = 60; // vườn thật được tưới
        soil = Math.max(0, soil);
        return {
            temperature: 24 + sun * 8 + (drought ? 6 : 0) + noise(0.4),
            humidity: 85 - sun * 25 + noise(1.5),
            soil_moisture: soil + noise(0.3),
            light: sun * 50000 * (0.9 + random() * 0.1),
            ph: 6.4 + noise(0.05),
            ec: 1.6 + noise(0.05),
        };
    }

    function telemetry(at) {
        const values = measure(at);
        return {
            msg_id: randomUUID(),
            device_code: device.device_code,
            time: at.toISOString(),
            readings: device.metrics.map((metric) => {
                const { unit, min, max } = METRICS[metric];
                const value = Math.min(max, Math.max(min, values[metric]));
                return { metric, value: Number(value.toFixed(2)), unit, quality: "good" };
            }),
        };
    }

    /** Các tin cần gửi ở một nhịp, theo đúng thứ tự gửi. */
    return function tick(at = new Date()) {
        const msg = telemetry(at);
        const topic = telemetryTopic(msg.device_code);
        const send = (m) => ({ topic, payload: JSON.stringify(m) });
        switch (scenario) {
            case "duplicate":
                return [send(msg), send(msg)];
            case "out_of_order":
                return [send(msg), send(telemetry(new Date(at.getTime() - 5 * 60_000)))];
            case "out_of_range":
                msg.readings.find((r) => r.metric === "temperature").value = 999;
                return [send(msg)];
            case "invalid_json":
                return [{ topic, payload: JSON.stringify(msg).slice(0, -10) }];
            case "unknown_device": {
                const deviceCode = `UNKNOWN-${device.device_code}`;
                return [
                    {
                        topic: telemetryTopic(deviceCode),
                        payload: JSON.stringify({ ...msg, device_code: deviceCode }),
                    },
                ];
            }
            default:
                return [send(msg)];
        }
    };
}
