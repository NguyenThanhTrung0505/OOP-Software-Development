import assert from "node:assert/strict";
import { test } from "node:test";
import {
    METRICS,
    parseStatus,
    parseTelemetry,
    statusTopic,
    telemetryTopic,
} from "../src/mqtt/telemetry.contract.js";
import { toCsv } from "../src/services/export.format.js";
import { createDevice, createRandom } from "../mock/simulator.js";
import { alertLevel } from "../src/services/iot.service.js";

const NOW = Date.parse("2026-12-24T08:00:00Z");
const TOPIC = telemetryTopic("DEV-1");
const base = () => ({
    msg_id: "7d9f3c1e-3a52-4c0e-9f0b-0a4b7a5f1c11",
    device_code: "DEV-1",
    time: "2026-12-24T08:00:00Z",
    readings: [{ metric: "temperature", value: 28.1, unit: "C" }],
});
const parse = (msg, topic = TOPIC) => parseTelemetry(topic, JSON.stringify(msg), NOW);

test("tin hợp lệ được nhận và quality mặc định là good", () => {
    const { message, errors } = parse(base());
    assert.deepEqual(errors, []);
    assert.equal(message.readings[0].quality, "good");
});

test("hai biên của khoảng hợp lệ đều được nhận, vượt biên thì không", () => {
    for (const [metric, { unit, min, max }] of Object.entries(METRICS)) {
        for (const value of [min, max]) {
            assert.ok(
                parse({ ...base(), readings: [{ metric, value, unit }] }).message,
                `${metric}=${value}`,
            );
        }
        for (const value of [min - 0.01, max + 0.01]) {
            const r = parse({ ...base(), readings: [{ metric, value, unit }] });
            assert.equal(r.message, null);
            assert.equal(r.errors[0].type, "out_of_range");
        }
    }
});

test("một số đo hỏng không làm mất các số đo còn lại", () => {
    const { message, errors } = parse({
        ...base(),
        readings: [
            { metric: "temperature", value: 999, unit: "C" },
            { metric: "light", value: 100, unit: "klux" },
            { metric: "humidity", value: 70, unit: "%" },
            { metric: "humidity", value: 71, unit: "%" },
        ],
    });
    assert.deepEqual(
        message.readings.map((r) => r.value),
        [70],
    );
    assert.deepEqual(
        errors.map((e) => e.type),
        ["out_of_range", "schema_error", "duplicate"],
    );
});

test("từ chối cả tin khi JSON, schema, topic hoặc thời gian sai", () => {
    assert.equal(parseTelemetry(TOPIC, '{"msg_id":1', NOW).errors[0].type, "invalid_json");
    const bad = [
        { ...base(), device_code: "a/b" },
        { ...base(), msg_id: "" },
        { ...base(), time: "2026-12-24T15:00:00+07:00" },
        { ...base(), readings: [] },
        { ...base(), readings: [{ metric: "temperature", value: null, unit: "C" }] },
        { ...base(), extra: 1 },
        (({ time, ...rest }) => rest)(base()),
        null,
    ];
    for (const msg of bad) {
        const r = parse(msg);
        assert.equal(r.message, null);
        assert.equal(r.errors[0].type, "schema_error", JSON.stringify(msg));
    }
    assert.equal(parse(base(), telemetryTopic("DEV-2")).errors[0].type, "schema_error");
    assert.ok(parse({ ...base(), time: "2026-12-24T08:01:00Z" }).message);
    assert.equal(parse({ ...base(), time: "2026-12-24T08:01:01Z" }).errors[0].type, "other");
});

const DEVICE = { device_code: "DEV-1", metrics: Object.keys(METRICS) };
const run = (scenario, seed = 1, ticks = 1, start = NOW) => {
    const tick = createDevice(DEVICE, { random: createRandom(seed), scenario });
    return Array.from({ length: ticks }, (_, i) => tick(new Date(start + i * 600_000))).flat();
};
const parsed = (sent) => sent.map((m) => parseTelemetry(m.topic, m.payload, NOW + 1e9));

test("mock luôn gửi tin đúng hợp đồng trong cả ngày", () => {
    for (const scenario of ["normal", "drought"]) {
        for (const r of parsed(run(scenario, 7, 144))) {
            assert.deepEqual(r.errors, []);
            assert.equal(r.message.readings.length, 6);
        }
    }
});

test("cùng seed cho cùng dãy số đo", () => {
    const values = (seed) => parsed(run("normal", seed, 5)).map((r) => r.message.readings);
    assert.deepEqual(values(3), values(3));
    assert.notDeepEqual(values(3), values(4));
});

test("ban đêm không có ánh sáng, buổi trưa thì có (giờ Việt Nam)", () => {
    const light = (iso) =>
        parsed(run("normal", 1, 1, Date.parse(iso)))[0].message.readings.find((r) => r.metric === "light")
            .value;
    assert.equal(light("2026-12-23T17:00:00Z"), 0); // 00:00 VN
    assert.ok(light("2026-12-23T05:00:00Z") > 40000); // 12:00 VN
});

test("các scenario lỗi tạo đúng loại lỗi", () => {
    const dup = parsed(run("duplicate"));
    assert.equal(dup.length, 2);
    assert.equal(dup[0].message.msg_id, dup[1].message.msg_id);

    const [newer, older] = parsed(run("out_of_order"));
    assert.ok(older.message.time < newer.message.time);

    const [oor] = parsed(run("out_of_range"));
    assert.equal(oor.errors[0].type, "out_of_range");
    assert.equal(oor.message.readings.length, 5);

    assert.equal(parsed(run("invalid_json"))[0].errors[0].type, "invalid_json");
    // Hợp đồng vẫn đúng: chỉ khi tra DB mới biết thiết bị lạ.
    assert.match(parsed(run("unknown_device"))[0].message.device_code, /^UNKNOWN-/);
});

test("status: chỉ nhận online/offline và device_code khớp topic", () => {
    const status = (msg, code = "DEV-1") => parseStatus(statusTopic(code), JSON.stringify(msg));
    assert.deepEqual(status({ device_code: "DEV-1", status: "offline" }), {
        message: { device_code: "DEV-1", status: "offline" },
        errors: [],
    });
    assert.equal(parseStatus(statusTopic("DEV-1"), "{").errors[0].type, "invalid_json");
    assert.equal(status({ device_code: "DEV-1", status: "error" }).errors[0].type, "schema_error");
    assert.equal(status({ device_code: "DEV-1", status: "online" }, "DEV-2").errors[0].type, "schema_error");
});

test("CSV mở đầu bằng BOM để Excel đọc đúng tiếng Việt", () => {
    assert.ok(toCsv([]).startsWith("\uFEFFmeasured_at_utc,"));
});

test("alertLevel: biên thuộc mức nhẹ hơn, thiếu ngưỡng thì null", () => {
    const t = { okMin: 20, okMax: 28, warnMin: 15, warnMax: 33 };
    const cases = { 20: "ok", 28: "ok", 19.9: "warn", 15: "warn", 33: "warn", 14.9: "critical", 33.1: "critical" };
    for (const [value, level] of Object.entries(cases)) assert.equal(alertLevel(Number(value), t), level, value);
    assert.equal(alertLevel(99, { ...t, warnMin: null, warnMax: null }), "warn");
    assert.equal(alertLevel(25, undefined), null);
    assert.equal(alertLevel(0, { ...t, metric: "light" }), null); // ban đêm
    assert.equal(alertLevel(99, { ...t, metric: "light" }), "critical");
});
