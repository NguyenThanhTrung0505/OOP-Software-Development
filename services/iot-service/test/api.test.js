// API đọc và export qua HTTP thật, cần DB. Header x-user-* do Gateway gửi sau khi xác thực.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { createApp } from "../src/app.js";
import { DATABASE_URL } from "../src/env.js";
import { createFixture } from "./fixtures.js";

const db = new pg.Pool({ connectionString: DATABASE_URL });
const servers = [];
let fx, player, stranger, farmer, otherFarmer, admin, plot, env, soil, vplot;

async function serve(options) {
    const server = createApp({ db, ...options }).listen(0);
    await new Promise((r) => server.once("listening", r));
    servers.push(server);
    const base = `http://127.0.0.1:${server.address().port}/api/v1/iot`;
    return async (user, path) => {
        const headers = user ? { "x-user-id": user.id, "x-user-role": user.role } : {};
        const res = await fetch(base + path, { headers });
        const text = await res.text();
        let body = text;
        if (res.headers.get("content-type")?.includes("json")) body = JSON.parse(text);
        return { status: res.status, headers: res.headers, body, text };
    };
}
let get;

before(async () => {
    fx = await createFixture(db);
    [player, stranger, farmer, otherFarmer, admin] = [
        await fx.user(),
        await fx.user(),
        await fx.user("farmer"),
        await fx.user("farmer"),
        await fx.user("admin"),
    ];
    plot = await fx.plot({ farmer, name: '=HYPERLINK("x"), A' });
    env = await fx.device(plot, { metrics: ["temperature", "humidity", "light"] });
    soil = await fx.device(plot, { metrics: ["temperature"], simulated: true });
    await fx.virtualPlot(player, plot, 5);
    vplot = await fx.virtualPlot(player, plot, 2);

    await fx.latest(env, "temperature", 100, 25);
    await fx.latest(soil, "temperature", 10, 27);
    await fx.latest(env, "humidity", 86400, 70, "%");

    const at = (m, s = 0) => new Date(Date.UTC(2026, 0, 5, 1, m, s));
    await fx.reading(env, "temperature", at(0), 20);
    await fx.reading(env, "temperature", at(0, 30), 22);
    await fx.reading(env, "temperature", at(1), 30);
    await fx.reading(env, "humidity", at(1), 70, "%", "suspect");
    await fx.reading(env, "temperature", at(10), 99); // đúng mốc `to`, không được tính
    get = await serve();
});
after(async () => {
    for (const s of servers) s.close();
    await fx.cleanup();
    await db.end();
});

const RANGE = "from=2026-01-05T01:00:00Z&to=2026-01-05T01:10:00Z";

describe("quyền truy cập", () => {
    test("thiếu hoặc sai header người dùng trả 401", async () => {
        for (const user of [null, { id: "abc", role: "player" }, { id: player.id, role: "root" }]) {
            const r = await get(user, `/plots/${plot.id}/latest`);
            assert.equal(r.status, 401);
            assert.deepEqual(Object.keys(r.body).sort(), ["message", "status", "statusCode"]);
        }
    });
    test("latest và readings: người chơi đã liên kết, nông dân phụ trách và admin", async () => {
        for (const path of [`/plots/${plot.id}/latest`, `/plots/${plot.id}/readings?metric=temperature&${RANGE}`]) {
            for (const [user, status] of [
                [player, 200],
                [stranger, 403],
                [farmer, 200],
                [otherFarmer, 403],
                [admin, 200],
            ]) {
                assert.equal((await get(user, path)).status, status, `${user.role} ${path}`);
            }
        }
    });
    test("ô không tồn tại trả 404, id sai định dạng trả 400", async () => {
        assert.equal((await get(admin, `/plots/${randomUUID()}/latest`)).status, 404);
        assert.equal((await get(admin, "/plots/abc/latest")).status, 400);
    });
});

describe("GET /plots/{plotId}/latest", () => {
    test("mỗi metric một dòng, lấy thiết bị đo mới nhất, đủ live/stale/no_data", async () => {
        const { body } = await get(player, `/plots/${plot.id}/latest`);
        assert.equal(body.status, "success");
        assert.equal(body.data.physicalPlotId, plot.id);
        assert.equal(body.data.virtualPlotId, vplot); // slot nhỏ nhất của người gọi
        const by = Object.fromEntries(body.data.readings.map((r) => [r.metric, r]));
        assert.equal(body.data.readings.length, 3);
        assert.equal(by.temperature.value, 27);
        assert.equal(by.temperature.availability, "live");
        assert.equal(by.temperature.simulated, true);
        assert.match(by.temperature.measuredAt, /Z$/);
        assert.equal(by.humidity.availability, "stale");
        assert.equal(by.humidity.value, 70);
        assert.deepEqual(by.light, {
            metric: "light",
            value: null,
            unit: null,
            measuredAt: null,
            availability: "no_data",
            alertLevel: null,
            simulated: false,
        });
        assert.equal(by.temperature.alertLevel, null); // ô không có lô đang trồng
    });
    test("alertLevel theo ngưỡng của giống đang trồng, chỉ tính số đo live", async () => {
        const grown = await fx.plot();
        const device = await fx.device(grown, { metrics: ["temperature", "humidity", "light"] });
        await fx.batch(grown, [
            ["temperature", 20, 28, 15, 33],
            ["humidity", 50, 80, 40, 90],
        ]);
        await fx.latest(device, "temperature", 10, 30);
        await fx.latest(device, "humidity", 86400, 99, "%");
        await fx.latest(device, "light", 10, 500, "lux");
        const { body } = await get(admin, `/plots/${grown.id}/latest`);
        assert.deepEqual(
            Object.fromEntries(body.data.readings.map((r) => [r.metric, r.alertLevel])),
            { temperature: "warn", humidity: null, light: null },
        );
    });
    test("nông dân không có ô ảo nên virtualPlotId là null", async () => {
        assert.equal((await get(farmer, `/plots/${plot.id}/latest`)).body.data.virtualPlotId, null);
    });
    test("PLOT_ID_KIND=virtual: nhận id ô ảo của chính người chơi", async () => {
        const getV = await serve({ plotIdKind: "virtual" });
        const r = await getV(player, `/plots/${vplot}/latest`);
        assert.equal(r.status, 200);
        assert.equal(r.body.data.virtualPlotId, vplot);
        assert.equal(r.body.data.physicalPlotId, plot.id);
        assert.equal((await getV(stranger, `/plots/${vplot}/latest`)).status, 403);
        assert.equal((await getV(farmer, `/plots/${vplot}/latest`)).status, 200);
        assert.equal((await getV(player, `/plots/${plot.id}/latest`)).status, 404);
        const empty = await fx.virtualPlot(player, null);
        assert.equal((await getV(player, `/plots/${empty}/latest`)).status, 404);
    });
});

describe("GET /plots/{plotId}/readings", () => {
    const path = (q) => `/plots/${plot.id}/readings?${q}`;
    test("trung bình theo bucket, khoảng [from, to)", async () => {
        const { body } = await get(player, path(`metric=temperature&bucket=1m&${RANGE}`));
        assert.equal(body.data.metric, "temperature");
        assert.equal(body.data.unit, "C");
        assert.deepEqual(
            body.data.readings.map((r) => [r.measuredAt, r.value]),
            [
                ["2026-01-05T01:00:00.000Z", 21],
                ["2026-01-05T01:01:00.000Z", 30],
            ],
        );
    });
    test("tham số sai trả 400", async () => {
        for (const q of [
            RANGE,
            `metric=abc&${RANGE}`,
            `metric=ph&bucket=2m&${RANGE}`,
            "metric=ph&from=2026-01-02T00:00:00Z&to=2026-01-01T00:00:00Z",
            "metric=ph&bucket=1m&from=2026-01-01T00:00:00Z&to=2026-03-01T00:00:00Z", // quá 10000 điểm
        ]) {
            assert.equal((await get(player, path(q))).status, 400, q);
        }
    });
});

describe("GET /physical-plots", () => {
    test("chỉ ô active cho phép liên kết, phân trang không trùng không sót", async () => {
        const plots = [await fx.plot(), await fx.plot()];
        const hidden = [await fx.plot({ status: "inactive" }), await fx.plot({ link: false })];
        const seen = [];
        let cursor = "";
        do {
            const r = await get(player, `/physical-plots?limit=1${cursor && `&cursor=${cursor}`}`);
            assert.equal(r.status, 200);
            assert.equal(r.body.meta.limit, 1);
            seen.push(...r.body.data);
            cursor = r.body.meta.nextCursor;
        } while (cursor);
        const ids = seen.map((p) => p.id);
        assert.equal(new Set(ids).size, ids.length);
        for (const p of plots) assert.ok(ids.includes(p.id));
        for (const p of hidden) assert.ok(!ids.includes(p.id));
        assert.deepEqual(Object.keys(seen[0]).sort(), [
            "code",
            "currentCropId",
            "id",
            "imageUpdatedAt",
            "imageUrl",
            "name",
            "status",
        ]);
        assert.equal((await get(player, "/physical-plots?limit=101")).status, 400);
    });
});

describe("GET /export", () => {
    const path = (q) => `/export?${RANGE}&${q}`;
    test("JSON: đủ số đo gốc của ô nông dân phụ trách", async () => {
        const r = await get(farmer, path("format=json"));
        assert.equal(r.status, 200);
        assert.match(r.headers.get("content-disposition"), /^attachment; filename=cronks-iot-2026-01-05T0100Z-2026-01-05T0110Z\.json$/);
        assert.equal(r.body.count, 4);
        assert.equal(r.body.timezone, "UTC");
        assert.deepEqual(r.body.readings[0], {
            measuredAt: "2026-01-05T01:00:00.000Z",
            plotCode: plot.code,
            plotName: plot.name,
            deviceCode: env.code,
            metric: "temperature",
            value: 20,
            unit: "C",
            quality: "good",
            simulated: false,
        });
    });
    test("CSV: CRLF, chặn công thức Excel và lọc theo metric", async () => {
        const r = await get(farmer, path("format=csv&metric=humidity"));
        assert.match(r.headers.get("content-type"), /^text\/csv/);
        assert.deepEqual(r.text.split("\r\n"), [
            "measured_at_utc,plot_code,plot_name,device_code,metric,value,unit,quality,simulated",
            `2026-01-05T01:01:00.000Z,${plot.code},"'=HYPERLINK(""x""), A",${env.code},humidity,70,%,suspect,false`,
            "",
        ]);
    });
    test("phạm vi: người chơi 403, nông dân khác 403, admin xem được mọi ô", async () => {
        assert.equal((await get(player, path("format=json"))).status, 403);
        assert.equal((await get(otherFarmer, path(`format=json&plotId=${plot.id}`))).status, 403);
        assert.equal((await get(admin, path(`format=json&plotId=${plot.id}`))).body.count, 4);
        const own = await get(otherFarmer, path("format=json")); // không có ô nào: không lộ ô của người khác
        assert.equal(own.status, 404);
        assert.equal((await get(admin, path(`format=json&plotId=${randomUUID()}`))).status, 404);
    });
    test("không có số đo trả 404 kèm thông báo MSG04", async () => {
        const r = await get(farmer, "/export?format=csv&from=2020-01-01T00:00:00Z&to=2020-01-02T00:00:00Z");
        assert.equal(r.status, 404);
        assert.equal(r.body.message, "Không có dữ liệu trong khoảng thời gian đã chọn.");
    });
    test("vượt số dòng tối đa trả 422, không cắt bớt âm thầm", async () => {
        const getSmall = await serve({ exportMaxRows: 3 });
        assert.equal((await getSmall(farmer, path("format=json"))).status, 422);
        const getExact = await serve({ exportMaxRows: 4 });
        assert.equal((await getExact(farmer, path("format=json"))).status, 200);
    });
    test("format sai trả 400", async () => {
        assert.equal((await get(farmer, path("format=xml"))).status, 400);
    });
});
