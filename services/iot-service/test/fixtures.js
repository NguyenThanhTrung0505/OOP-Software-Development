// Dữ liệu riêng cho từng file test: mã ngẫu nhiên để chạy song song, dọn sạch bằng cleanup().
import { randomUUID } from "node:crypto";

export async function createFixture(db) {
    const tag = randomUUID().slice(0, 8).toUpperCase();
    const ids = { users: [], plots: [], devices: [], crops: [] };
    let n = 0;
    const one = async (sql, params) => (await db.query(sql, params)).rows[0];

    return {
        tag,
        async user(role = "player") {
            const name = `t_${tag}_${(n += 1)}`;
            const { id } = await one(
                `INSERT INTO cronks_core.users (username, email, password_hash, role)
                 VALUES ($1, $2, 'x', $3) RETURNING id`,
                [name, `${name}@example.com`, role],
            );
            ids.users.push(id);
            return { id, role };
        },
        async plot({ farmer = null, name = "Luống test", status = "active", link = true } = {}) {
            const row = await one(
                `INSERT INTO cronks_core.physical_plots (code, name, farmer_id, status, allow_virtual_link)
                 VALUES ($1, $2, $3, $4, $5) RETURNING id, code, name`,
                [`T-${tag}-${(n += 1)}`, name, farmer?.id ?? null, status, link],
            );
            ids.plots.push(row.id);
            return row;
        },
        async device(plot, { metrics = ["temperature", "humidity"], simulated = false, status } = {}) {
            const row = await one(
                `INSERT INTO cronks_core.iot_devices
                   (device_code, physical_plot_id, metrics, settings, status)
                 VALUES ($1, $2, $3::text[]::cronks_core.sensor_metric[], $4, $5)
                 RETURNING id, device_code AS code, physical_plot_id`,
                [`D-${tag}-${(n += 1)}`, plot?.id ?? null, metrics, { simulated }, status ?? "offline"],
            );
            ids.devices.push(row.id);
            return row;
        },
        async virtualPlot(user, plot, slot = (n += 1)) {
            const row = await one(
                `INSERT INTO cronks_core.virtual_plots (user_id, slot_index, physical_plot_id)
                 VALUES ($1, $2, $3) RETURNING id`,
                [user.id, slot, plot?.id ?? null],
            );
            return row.id;
        },
        /** Lô đang trồng một giống mới, kèm ngưỡng [metric, okMin, okMax, warnMin, warnMax]. */
        async batch(plot, thresholds) {
            const code = `t_${tag}_${(n += 1)}`;
            const crop = await one(
                `INSERT INTO cronks_core.crop_catalog
                   (code, name, growth_minutes, water_interval_min, yield_min, yield_max, seed_price, base_sell_price)
                 VALUES ($1, 'Cây test', 10, 5, 1, 2, 1, 1) RETURNING id`,
                [code],
            );
            ids.crops.push(crop.id);
            for (const t of thresholds) {
                await db.query(
                    `INSERT INTO cronks_core.sensor_thresholds
                       (crop_id, metric, unit, ok_min, ok_max, warn_min, warn_max)
                     VALUES ($1, $2, '-', $3, $4, $5, $6)`,
                    [crop.id, ...t],
                );
            }
            await db.query(
                `INSERT INTO cronks_core.crop_batches
                   (physical_plot_id, crop_id, batch_code, planting_date, status)
                 VALUES ($1, $2, $3, now(), 'growing')`,
                [plot.id, crop.id, code],
            );
        },
        reading: (device, metric, time, value, unit = "C", quality = "good") =>
            db.query(
                `INSERT INTO cronks_iot.sensor_readings
                   (time, device_id, physical_plot_id, metric, value, unit, quality)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [time, device.id, device.physical_plot_id, metric, value, unit, quality],
            ),
        latest: (device, metric, ageSec, value, unit = "C") =>
            db.query(
                `INSERT INTO cronks_iot.sensor_latest
                   (device_id, metric, physical_plot_id, value, unit, measured_at)
                 VALUES ($1, $2, $3, $4, $5, now() - make_interval(secs => $6))`,
                [device.id, metric, device.physical_plot_id, value, unit, ageSec],
            ),
        async cleanup() {
            await db.query("DELETE FROM cronks_iot.sensor_readings WHERE device_id = ANY($1)", [ids.devices]);
            await db.query("DELETE FROM cronks_iot.device_status_events WHERE device_id = ANY($1)", [
                ids.devices,
            ]);
            await db.query("DELETE FROM cronks_iot.ingestion_errors WHERE device_code LIKE $1", [
                `D-${tag}-%`,
            ]);
            await db.query("DELETE FROM cronks_core.users WHERE id = ANY($1)", [ids.users]);
            await db.query("DELETE FROM cronks_core.iot_devices WHERE id = ANY($1)", [ids.devices]);
            await db.query("DELETE FROM cronks_core.crop_batches WHERE crop_id = ANY($1)", [ids.crops]);
            await db.query("DELETE FROM cronks_core.crop_catalog WHERE id = ANY($1)", [ids.crops]);
            await db.query("DELETE FROM cronks_core.physical_plots WHERE id = ANY($1)", [ids.plots]);
        },
    };
}
