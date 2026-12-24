// Kiểm tra schema trong db/database.sql bằng đúng SQL ghi trong docs/. Cần DB đang chạy.
// Mọi thứ nằm trong transaction và được rollback, không để lại dữ liệu.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, afterEach, before, beforeEach, test } from "node:test";
import pg from "pg";
import { seedMockDevices } from "../mock/seed.js";
import { DATABASE_URL } from "../src/env.js";

const sqlBlocks = async (file) => {
    const text = await readFile(new URL(`../docs/${file}`, import.meta.url), "utf8");
    return [...text.matchAll(/```sql\r?\n([\s\S]*?)```/g)].map((m) => m[1]);
};
const [INSERT_READING, UPSERT_LATEST] = await sqlBlocks("mqtt-contract.md");
const [LINK, UNLINK] = await sqlBlocks("plot-mapping.md");

const db = new pg.Client({ connectionString: DATABASE_URL });
before(() => db.connect());
after(() => db.end());
beforeEach(async () => {
    await db.query("BEGIN");
    await seedMockDevices(db);
    await seedMockDevices(db); // chạy lại không lỗi
});
afterEach(() => db.query("ROLLBACK"));

const device = async (code) =>
    (
        await db.query("SELECT id, physical_plot_id FROM cronks_core.iot_devices WHERE device_code = $1", [
            code,
        ])
    ).rows[0];

async function store(dev, time, value) {
    const row = [time, dev.id, dev.physical_plot_id, "ph", value, "pH"];
    const { rowCount } = await db.query(INSERT_READING, [...row, "good", randomUUID()]);
    await db.query(UPSERT_LATEST, row);
    return rowCount;
}
const latest = async (dev) =>
    (await db.query("SELECT value, measured_at FROM cronks_iot.sensor_latest WHERE device_id = $1", [dev.id]))
        .rows[0];

test("chống lặp và latest không bị tin cũ ghi đè", async () => {
    const dev = await device("MOCK-B1-01");
    assert.equal(await store(dev, "2026-01-01T00:10:00Z", 6.5), 1);
    assert.equal(await store(dev, "2026-01-01T00:10:00Z", 7), 0); // trùng: giữ bản đầu
    assert.equal(await store(dev, "2026-01-01T00:05:00Z", 6.1), 1); // đến muộn: vào lịch sử
    assert.equal((await latest(dev)).value, 6.5);
    await store(dev, "2026-01-01T00:11:00Z", 6.8);
    assert.equal((await latest(dev)).value, 6.8);
});

test("sensor_readings là hypertable, chunk đã nén vẫn nhận backfill và chống lặp", async () => {
    const dev = await device("MOCK-B1-01");
    for (let m = 10; m < 40; m += 1) await store(dev, `2026-01-01T00:${m}:00Z`, 6.5);
    const { rows } = await db.query(
        `SELECT compress_chunk(c) FROM show_chunks('cronks_iot.sensor_readings',
           older_than => '2026-01-10'::timestamptz, newer_than => '2025-12-20'::timestamptz) c`,
    );
    assert.equal(rows.length, 1);
    assert.equal(await store(dev, "2026-01-01T00:15:00Z", 6.5), 0);
    assert.equal(await store(dev, "2026-01-01T02:00:00Z", 6.5), 1);
});

test("link/unlink: nhiều ô ảo chung một ô thật, chỉ khi ô trống và ô thật cho phép", async () => {
    const {
        rows: [user],
    } = await db.query(
        `INSERT INTO cronks_core.users (username, email, password_hash)
         VALUES ('iot_test', 'iot_test@example.com', 'x') RETURNING id`,
    );
    const addPlot = async (slot) =>
        (
            await db.query(
                "INSERT INTO cronks_core.virtual_plots (user_id, slot_index) VALUES ($1, $2) RETURNING id",
                [user.id, slot],
            )
        ).rows[0].id;
    const [v1, v2] = [await addPlot(0), await addPlot(1)];
    const { physical_plot_id: plot } = await device("MOCK-A1-01");
    const link = async (v, owner = user.id) => (await db.query(LINK, [v, owner, plot])).rowCount;
    const unlink = async (v, owner = user.id) => (await db.query(UNLINK, [v, owner])).rowCount;

    assert.equal(await link(v1), 1);
    assert.equal(await link(v2), 1);
    assert.equal(await unlink(v1, randomUUID()), 0); // không phải chủ ô
    for (const status of ["growing", "harvestable", "withered"]) {
        await db.query("UPDATE cronks_core.virtual_plots SET status = $2 WHERE id = $1", [v1, status]);
        assert.equal(await unlink(v1), 0);
        assert.equal(await link(v1), 0);
    }
    await db.query("UPDATE cronks_core.virtual_plots SET status = 'empty' WHERE id = $1", [v1]);
    assert.equal(await unlink(v1), 1);

    await db.query("UPDATE cronks_core.physical_plots SET allow_virtual_link = false WHERE id = $1", [plot]);
    assert.equal(await link(v1), 0);
    const {
        rows: [kept],
    } = await db.query("SELECT physical_plot_id FROM cronks_core.virtual_plots WHERE id = $1", [v2]);
    assert.equal(kept.physical_plot_id, plot); // link cũ được giữ

    await db.query(
        "UPDATE cronks_core.physical_plots SET allow_virtual_link = true, status = 'inactive' WHERE id = $1",
        [plot],
    );
    assert.equal(await link(v1), 0);
});
