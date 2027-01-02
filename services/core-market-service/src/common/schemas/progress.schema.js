import { z } from "zod";

export const saveProgressSchema = z.object({
    body: z
        .object({
            version: z
                .number("version phải là số")
                .int("version phải là số nguyên")
                .min(0, "version không được âm"),
            data: z.record(z.string(), z.unknown()),
            clientTime: z.iso.datetime({ offset: true }).optional(),
        })
        .strict(),
});
