import { z } from "zod";

export const PlotSchema = z.object({
    params: z.object({
        plotId: z.string().uuid("ID phải là định dạng UUID hợp lệ"),
    }),
});
