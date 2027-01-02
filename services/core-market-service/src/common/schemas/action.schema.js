import { z } from "zod";

const positiveIdSchema = z
    .number("ID phải là số")
    .int("ID phải là số nguyên")
    .positive("ID phải lớn hơn 0");

const idempotencyKeySchema = z
    .string("Thiếu idempotencyKey")
    .trim()
    .min(1, "idempotencyKey không được rỗng")
    .max(128, "idempotencyKey tối đa 128 ký tự");

export const plantCropSchema = z.object({
    body: z
        .object({
            plotId: z.string().uuid("ID phải là định dạng UUID hợp lệ"),
            cropId: positiveIdSchema,
            idempotencyKey: idempotencyKeySchema,
        })
        .strict(),
});

// Tưới, thu hoạch và dọn cây héo dùng chung body.
export const harvestCropSchema = z.object({
    body: z
        .object({
            plotId: z.string().uuid("ID phải là định dạng UUID hợp lệ"),
            idempotencyKey: idempotencyKeySchema,
        })
        .strict(),
});
