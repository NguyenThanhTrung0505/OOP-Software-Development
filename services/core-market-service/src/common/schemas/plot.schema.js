import { z } from "zod";

const params = z.object({
    plotId: z.string().uuid("ID phải là định dạng UUID hợp lệ"),
});
const headers = z.object({
    "idempotency-key": z.string().uuid("Thiếu Idempotency-Key dạng UUID"),
});

export const PlotSchema = z.object({ params });

export const unlinkPlotSchema = z.object({ params, headers });

export const linkPlotSchema = z.object({
    params,
    headers,
    body: z
        .object({
            physicalPlotId: z.string().uuid("ID phải là định dạng UUID hợp lệ"),
        })
        .strict(),
});
