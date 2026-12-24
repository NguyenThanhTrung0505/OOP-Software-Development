// Tạo ô thật và thiết bị khớp mock/devices.json. Chỉ dùng cho dev, chạy lại nhiều lần được.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { DATABASE_URL } from "../src/env.js";

export async function seedMockDevices(db) {
    const devices = JSON.parse(await readFile(new URL("./devices.json", import.meta.url), "utf8"));
    for (const d of devices) {
        await db.query(
            `INSERT INTO cronks_core.physical_plots (code, name) VALUES ($1, $2)
             ON CONFLICT (code) DO NOTHING`,
            [d.plot_code, d.plot_name],
        );
        // simulated: để UI gắn nhãn dữ liệu giả, không trình bày thành số đo thật.
        await db.query(
            `INSERT INTO cronks_core.iot_devices
               (device_code, physical_plot_id, name, metrics, settings)
             SELECT $1, id, $2, $3::text[]::cronks_core.sensor_metric[], '{"simulated": true}'
             FROM cronks_core.physical_plots WHERE code = $4
             ON CONFLICT (device_code) DO NOTHING`,
            [d.device_code, `Cảm biến ${d.plot_name}`, d.metrics, d.plot_code],
        );
    }
    return devices.length;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const db = new pg.Client({ connectionString: DATABASE_URL });
    await db.connect();
    try {
        await db.query("BEGIN");
        const n = await seedMockDevices(db);
        await db.query("COMMIT");
        console.log(`Đã có đủ ${n} ô thật và thiết bị mock`);
    } finally {
        await db.end();
    }
}
