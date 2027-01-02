const SIMULATED = "COALESCE(d.settings->>'simulated' = 'true', false)";

const PLOT = `SELECT p.id, p.farmer_id AS "farmerId", p.image_url AS "imageUrl",
  p.image_updated_at AS "imageUpdatedAt" FROM cronks_core.physical_plots p`;

export const createIotRepository = (db) => {
    const rows = async (sql, params) => (await db.query(sql, params)).rows;
    const first = async (sql, params) => (await rows(sql, params))[0];

    return {
        findPlot: (id) => first(`${PLOT} WHERE p.id = $1`, [id]),

        findVirtualPlot: (id) =>
            first(
                `SELECT id, user_id AS "userId", physical_plot_id AS "physicalPlotId"
                 FROM cronks_core.virtual_plots WHERE id = $1`,
                [id],
            ),

        // Một người chơi có thể nối nhiều ô ảo vào cùng ô thật: lấy ô có slot nhỏ nhất.
        findLinkedVirtualPlot: (userId, physicalPlotId) =>
            first(
                `SELECT id FROM cronks_core.virtual_plots
                 WHERE user_id = $1 AND physical_plot_id = $2 ORDER BY slot_index LIMIT 1`,
                [userId, physicalPlotId],
            ),

        listLinkablePlots: (afterCode, limit) =>
            rows(
                `SELECT p.id, p.code, p.name, p.image_url AS "imageUrl",
                        p.image_updated_at AS "imageUpdatedAt", p.status, b.crop_id AS "currentCropId"
                 FROM cronks_core.physical_plots p
                 LEFT JOIN cronks_core.crop_batches b
                   ON b.physical_plot_id = p.id AND b.status = 'growing'
                 WHERE p.status = 'active' AND p.allow_virtual_link AND p.code > $1
                 ORDER BY p.code LIMIT $2`,
                [afterCode, limit],
            ),

        async staleAfterSec() {
            const row = await first(
                `SELECT value->>'seconds' AS seconds FROM cronks_core.game_config
                 WHERE key = 'iot_stale_after_sec'`,
            );
            return Number(row?.seconds) > 0 ? Number(row.seconds) : 600;
        },

        // Các metric mà thiết bị của ô khai báo, kể cả chưa từng có số đo.
        async declaredMetrics(plotId) {
            const list = await rows(
                `SELECT DISTINCT unnest(metrics)::text AS metric FROM cronks_core.iot_devices
                 WHERE physical_plot_id = $1 AND status <> 'disabled'`,
                [plotId],
            );
            return list.map((r) => r.metric);
        },

        // Nhiều thiết bị cùng đo một metric: lấy lần đo mới nhất.
        latest: (plotId) =>
            rows(
                `SELECT DISTINCT ON (l.metric) l.metric, l.value, l.unit, l.measured_at AS "measuredAt",
                        extract(epoch FROM now() - l.measured_at)::float8 AS "ageSec",
                        ${SIMULATED} AS simulated
                 FROM cronks_iot.sensor_latest l
                 JOIN cronks_core.iot_devices d ON d.id = l.device_id
                 WHERE l.physical_plot_id = $1
                 ORDER BY l.metric, l.measured_at DESC, l.device_id`,
                [plotId],
            ),

        // Ngưỡng theo giống đang trồng ở ô thật. Không có lô đang trồng thì rỗng.
        thresholds: (plotId) =>
            rows(
                `SELECT t.metric, t.ok_min::float8 AS "okMin", t.ok_max::float8 AS "okMax",
                        t.warn_min::float8 AS "warnMin", t.warn_max::float8 AS "warnMax"
                 FROM cronks_core.sensor_thresholds t
                 JOIN cronks_core.crop_batches b ON b.crop_id = t.crop_id
                 WHERE b.physical_plot_id = $1 AND b.status = 'growing'`,
                [plotId],
            ),

        history: (plotId, { metric, from, to }, bucketSec) =>
            rows(
                `SELECT time_bucket(make_interval(secs => $5), r.time) AS "measuredAt",
                        round(avg(r.value)::numeric, 4)::float8 AS value, COALESCE(bool_or(${SIMULATED}), false) AS simulated
                 FROM cronks_iot.sensor_readings r
                 LEFT JOIN cronks_core.iot_devices d ON d.id = r.device_id
                 WHERE r.physical_plot_id = $1 AND r.metric = $2 AND r.time >= $3 AND r.time < $4
                 GROUP BY 1 ORDER BY 1`,
                [plotId, metric, from, to, bucketSec],
            ),

        // farmerId/plotId/metric = null nghĩa là không lọc theo trường đó.
        exportReadings: ({ farmerId = null, plotId = null, metric = null, from, to }, limit) =>
            rows(
                `SELECT r.time AS "measuredAt", p.code AS "plotCode", p.name AS "plotName",
                        d.device_code AS "deviceCode", r.metric, r.value, r.unit, r.quality,
                        ${SIMULATED} AS simulated
                 FROM cronks_iot.sensor_readings r
                 JOIN cronks_core.physical_plots p ON p.id = r.physical_plot_id
                 LEFT JOIN cronks_core.iot_devices d ON d.id = r.device_id
                 WHERE r.time >= $1 AND r.time < $2
                   AND ($3::uuid IS NULL OR p.farmer_id = $3)
                   AND ($4::uuid IS NULL OR p.id = $4)
                   AND ($5::cronks_core.sensor_metric IS NULL OR r.metric = $5)
                 ORDER BY r.time, p.code, d.device_code, r.metric LIMIT $6`,
                [from, to, farmerId, plotId, metric, limit],
            ),
    };
};
