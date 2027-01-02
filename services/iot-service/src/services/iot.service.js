import { AppError, forbidden, notFound } from "../common/errors.js";
import { BUCKETS } from "../common/iot.schema.js";
import { METRICS } from "../mqtt/telemetry.contract.js";
import { toCsv, toJson } from "./export.format.js";

const toCursor = (code) => Buffer.from(code).toString("base64url");
const fromCursor = (cursor) => (cursor ? Buffer.from(cursor, "base64url").toString() : "");
const utc = (iso) => new Date(iso).toISOString();

/** Mức cảnh báo của một số đo. Thiếu ngưỡng thì null, không coi là bình thường. */
export function alertLevel(value, t) {
    if (!t) return null;
    if (value >= t.okMin && value <= t.okMax) return "ok";
    // Ban đêm ánh sáng bằng 0 là bình thường, số đo không phân biệt được với thiếu sáng.
    if (t.metric === "light" && value < t.okMin) return null;
    // Cây không khai báo khoảng warn thì không đủ căn cứ để báo critical.
    if (t.warnMin === null || (value >= t.warnMin && value <= t.warnMax)) return "warn";
    return "critical";
}

export function createIotService(repo, { plotIdKind, exportMaxRows }) {
    /** Đổi {plotId} trên đường dẫn thành ô thật và kiểm tra quyền xem của người gọi. */
    async function resolvePlot(user, plotId) {
        let virtual = null;
        let physicalId = plotId;
        if (plotIdKind === "virtual") {
            virtual = await repo.findVirtualPlot(plotId);
            if (!virtual) throw notFound();
            if (user.role === "player" && virtual.userId !== user.id) throw forbidden();
            if (!virtual.physicalPlotId) throw notFound("Ô đất chưa liên kết với ô thật");
            physicalId = virtual.physicalPlotId;
        }
        const plot = await repo.findPlot(physicalId);
        if (!plot) throw notFound();
        if (user.role === "farmer" && plot.farmerId !== user.id) throw forbidden();
        if (user.role === "player") {
            virtual ??= await repo.findLinkedVirtualPlot(user.id, plot.id);
            if (!virtual) throw forbidden();
        }
        return { plot, ids: { virtualPlotId: virtual?.id ?? null, physicalPlotId: plot.id } };
    }

    return {
        async listPhysicalPlots({ limit, cursor }) {
            const found = await repo.listLinkablePlots(fromCursor(cursor), limit + 1);
            const data = found.slice(0, limit);
            const nextCursor = found.length > limit ? toCursor(data.at(-1).code) : null;
            return { data, meta: { limit, nextCursor } };
        },

        async latest(user, plotId) {
            const { plot, ids } = await resolvePlot(user, plotId);
            const [staleAfter, declared, latest, thresholds] = await Promise.all([
                repo.staleAfterSec(),
                repo.declaredMetrics(plot.id),
                repo.latest(plot.id),
                repo.thresholds(plot.id),
            ]);
            const measured = new Map(latest.map((r) => [r.metric, r]));
            const limits = new Map(thresholds.map((t) => [t.metric, t]));
            const readings = Object.keys(METRICS)
                .filter((m) => measured.has(m) || declared.includes(m))
                .map((metric) => {
                    const r = measured.get(metric);
                    const availability = !r ? "no_data" : r.ageSec > staleAfter ? "stale" : "live";
                    return {
                        metric,
                        value: r?.value ?? null,
                        unit: r?.unit ?? null,
                        measuredAt: r?.measuredAt ?? null,
                        availability,
                        alertLevel:
                            availability === "live" ? alertLevel(r.value, limits.get(metric)) : null,
                        simulated: r?.simulated ?? false,
                    };
                });
            return { ...ids, imageUrl: plot.imageUrl, imageUpdatedAt: plot.imageUpdatedAt, readings };
        },

        async readings(user, plotId, query) {
            const { plot, ids } = await resolvePlot(user, plotId);
            const { metric, bucket } = query;
            const { unit } = METRICS[metric];
            const points = await repo.history(plot.id, query, BUCKETS[bucket]);
            return {
                ...ids,
                metric,
                unit,
                bucket,
                from: utc(query.from),
                to: utc(query.to),
                readings: points.map((p) => ({ ...p, unit })),
            };
        },

        async exportReadings(user, query) {
            if (user.role === "player") throw forbidden();
            const farmerId = user.role === "farmer" ? user.id : null;
            if (query.plotId) {
                const plot = await repo.findPlot(query.plotId);
                if (!plot) throw notFound();
                if (farmerId && plot.farmerId !== farmerId) throw forbidden();
            }
            // Lấy dư một dòng để biết có vượt giới hạn hay không.
            const rows = await repo.exportReadings({ ...query, farmerId }, exportMaxRows + 1);
            if (!rows.length) throw notFound("Không có dữ liệu trong khoảng thời gian đã chọn.");
            if (rows.length > exportMaxRows) {
                throw new AppError(422, `Quá ${exportMaxRows} số đo, hãy thu hẹp khoảng thời gian hoặc chọn một ô`);
            }
            const period = { from: utc(query.from), to: utc(query.to) };
            const day = (iso) => iso.slice(0, 16).replace(":", "");
            return {
                filename: `cronks-iot-${day(period.from)}Z-${day(period.to)}Z.${query.format}`,
                type: query.format === "csv" ? "text/csv" : "application/json",
                body: query.format === "csv" ? toCsv(rows) : toJson(rows, period),
            };
        },
    };
}
