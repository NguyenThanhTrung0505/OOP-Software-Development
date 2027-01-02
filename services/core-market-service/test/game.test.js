// OSD-18: /game/progress và /game/plots/{id}/link-iot qua HTTP thật, cần DB.
import "dotenv/config";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { after, before, test } from "node:test";
import pg from "pg";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const tag = randomUUID().slice(0, 8);
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
let server, base, player, stranger, crops, open, closed;

async function call(user, method, path, body, key = randomUUID()) {
    const res = await fetch(base + path, {
        method,
        headers: {
            "x-user-id": user,
            "x-user-role": "player",
            "content-type": "application/json",
            ...(key && { "idempotency-key": key }),
        },
        body: body && JSON.stringify(body),
    });
    const json = await res.json();
    return { status: res.status, data: json.data, message: json.message };
}

const newUser = async (name) =>
    (
        await one(
            `INSERT INTO cronks_core.users (username, email, password_hash)
             VALUES ($1, $2, 'x') RETURNING id`,
            [`${name}_${tag}`, `${name}_${tag}@example.com`],
        )
    ).id;
const newPhysical = async (code, link) =>
    (
        await one(
            `INSERT INTO cronks_core.physical_plots (code, name, allow_virtual_link)
             VALUES ($1, 'Ô test', $2) RETURNING id`,
            [`${code}-${tag}`, link],
        )
    ).id;
let slot = 0;
const newPlot = async (status = "empty") =>
    (
        await one(
            `INSERT INTO cronks_core.virtual_plots (user_id, slot_index, status)
             VALUES ($1, $2, $3) RETURNING id`,
            [player, slot++, status],
        )
    ).id;

before(async () => {
    const probe = createServer().listen(0);
    await once(probe, "listening");
    const { port } = probe.address();
    probe.close();
    await once(probe, "close");

    server = spawn(process.execPath, ["--import", "tsx", "server.js"], {
        env: { ...process.env, PORT: String(port) },
        stdio: ["ignore", "ignore", "inherit"],
    });
    base = `http://127.0.0.1:${port}/api/v1`;
    for (let i = 0; ; i++) {
        try {
            await fetch(base);
            break;
        } catch (error) {
            if (i >= 100 || server.exitCode !== null) throw error;
            await new Promise((r) => setTimeout(r, 200));
        }
    }

    player = await newUser("p");
    stranger = await newUser("s");
    open = await newPhysical("OPEN", true);
    closed = await newPhysical("CLOSED", false);
    crops = [];
    for (const code of ["a", "b"]) {
        const crop = await one(
            `INSERT INTO cronks_core.crop_catalog
               (code, name, growth_minutes, water_interval_min, yield_min, yield_max, seed_price, base_sell_price)
             VALUES ($1, 'Cây test', 10, 5, 1, 2, 1, 1) RETURNING id`,
            [`${code}_${tag}`],
        );
        crops.push(crop.id);
        await db.query(
            `INSERT INTO cronks_core.player_inventory (user_id, kind, crop_id, quantity)
             VALUES ($1, 'seed', $2, 5)`,
            [player, crop.id],
        );
    }
    await db.query(
        `INSERT INTO cronks_core.crop_batches (physical_plot_id, crop_id, batch_code, planting_date, status)
         VALUES ($1, $2, $3, now(), 'growing')`,
        [open, crops[0], `B-${tag}`],
    );
});

after(async () => {
    server?.kill();
    const users = [[player, stranger].filter(Boolean)];
    await db.query("DELETE FROM cronks_core.inventory_ledger WHERE user_id = ANY($1)", users);
    await db.query("DELETE FROM cronks_core.users WHERE id = ANY($1)", users);
    await db.query("DELETE FROM cronks_core.crop_batches WHERE batch_code = $1", [`B-${tag}`]);
    await db.query("DELETE FROM cronks_core.physical_plots WHERE id = ANY($1)", [
        [open, closed].filter(Boolean),
    ]);
    await db.query("DELETE FROM cronks_core.crop_catalog WHERE id = ANY($1)", [crops ?? []]);
    await db.end();
});

test("progress: lưu, tăng version, giữ khoá của client khác, chặn version cũ", async () => {
    const path = "/game/progress";
    const empty = await call(player, "GET", path);
    assert.deepEqual([empty.status, empty.data], [200, { version: 0, data: {} }]);

    const first = await call(player, "PUT", path, {
        version: 0,
        data: { webPortal: { farmSection: "plots" } },
        clientTime: "2027-01-02T10:00:00.123Z",
    });
    assert.deepEqual([first.status, first.data.version], [200, 1]);

    const second = await call(player, "PUT", path, {
        version: 1,
        data: { unityGame: { selectedPlotId: "x" } },
    });
    assert.equal(second.status, 200);

    const stale = await call(player, "PUT", path, { version: 1, data: { unityGame: {} } });
    assert.equal(stale.status, 409);

    const { data } = await call(player, "GET", path);
    assert.equal(data.version, 2);
    assert.deepEqual(data.data, {
        webPortal: { farmSection: "plots" },
        unityGame: { selectedPlotId: "x" },
    });
    assert.ok(data.updatedAt);
    assert.equal((await call(stranger, "GET", path)).data.version, 0);
});

test("progress: ghi đồng thời chỉ một lần thành công, body sai trả 400", async () => {
    const save = (version) =>
        Promise.all(
            [1, 2, 3, 4].map((n) =>
                call(stranger, "PUT", "/game/progress", { version, data: { n } }),
            ),
        );
    for (const version of [0, 1]) {
        const statuses = (await save(version)).map((r) => r.status).sort();
        assert.deepEqual(statuses, [200, 409, 409, 409], `version ${version}`);
    }
    for (const body of [{ version: 2 }, { version: -1, data: {} }, { version: 2, data: [] }]) {
        assert.equal((await call(stranger, "PUT", "/game/progress", body)).status, 400);
    }
});

test("link-iot: kết nối, gửi lại, ngắt và các lỗi", async () => {
    const plot = await newPlot();
    const path = `/game/plots/${plot}/link-iot`;
    const body = { physicalPlotId: open };

    for (let i = 0; i < 2; i++) {
        const linked = await call(player, "POST", path, body);
        assert.deepEqual([linked.status, linked.data.physicalPlotId], [200, open]);
    }
    for (let i = 0; i < 2; i++) {
        const unlinked = await call(player, "DELETE", path);
        assert.deepEqual([unlinked.status, unlinked.data.physicalPlotId], [200, null]);
    }

    assert.equal((await call(player, "POST", path, body, null)).status, 400);
    assert.equal((await call(stranger, "POST", path, body)).status, 403);
    assert.equal((await call(player, "POST", path, { physicalPlotId: closed })).status, 422);
    assert.equal((await call(player, "POST", path, { physicalPlotId: randomUUID() })).status, 404);
    assert.equal((await call(player, "DELETE", `/game/plots/${randomUUID()}/link-iot`)).status, 404);

    const growing = await newPlot("growing");
    assert.equal((await call(player, "POST", `/game/plots/${growing}/link-iot`, body)).status, 422);
});

test("gieo trên ô đã nối phải đúng giống của lô trồng thật", async () => {
    const plotId = await newPlot();
    await call(player, "POST", `/game/plots/${plotId}/link-iot`, { physicalPlotId: open });
    const plant = (cropId) =>
        call(player, "POST", "/game/actions/plant-crop", {
            plotId,
            cropId,
            idempotencyKey: randomUUID(),
        });

    const wrong = await plant(crops[1]);
    assert.equal(wrong.status, 422);
    assert.match(wrong.message, /lô trồng thật/); // Unity dựa vào cụm từ này
    assert.equal((await plant(crops[0])).status, 200);
    assert.equal((await call(player, "DELETE", `/game/plots/${plotId}/link-iot`)).status, 422);
});
