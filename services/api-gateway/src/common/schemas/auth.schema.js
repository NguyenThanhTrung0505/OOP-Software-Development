import { z } from "zod";

const passwordField = z
    .string()
    .min(8, "Mật khẩu phải có ít nhất 8 ký tự")
    .max(64, "Mật khẩu không được vượt quá 64 ký tự")
    .regex(/[A-Z]/, "Mật khẩu phải chứa ít nhất 1 chữ cái in hoa")
    .regex(/[a-z]/, "Mật khẩu phải chứa ít nhất 1 chữ cái in thường")
    .regex(/[0-9]/, "Mật khẩu phải chứa ít nhất 1 chữ số")
    .regex(/[^A-Za-z0-9]/, "Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt");

const loginPasswordField = z
    .string()
    .min(1, "Vui lòng nhập mật khẩu")
    .max(64, "Mật khẩu không hợp lệ");

const identifierField = z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Vui lòng nhập email hoặc username")
    .max(254)
    .refine(
        (val) => {
            const isEmail = z.string().email().safeParse(val).success;
            const isUsername = /^[a-z0-9_]{3,32}$/.test(val);
            return isEmail || isUsername;
        },
        { message: "Email hoặc username không đúng định dạng" },
    );

const phoneField = z
    .string()
    .trim()
    .regex(
        /^(0|\+84)[0-9]{9}$/,
        "Số điện thoại không đúng định dạng (ví dụ: 0912345678 hoặc +84912345678)",
    )
    .nullish();

export const registerBody = z.object({
    body: z
        .object({
            username: z
                .string()
                .trim()
                .toLowerCase()
                .min(3)
                .max(32)
                .regex(/^[a-z0-9_]+$/, "Chỉ gồm chữ thường, số và dấu _"),
            email: z
                .string()
                .trim()
                .toLowerCase()
                .max(254)
                .email("Email không đúng định dạng"),
            password: passwordField,
            fullName: z.string().trim().min(1).max(50).optional().nullable(),
            phone: phoneField.optional().nullable(),
            role: z.literal("player").default("player"),
        })
        .strict(),
});

export const registerAdminBody = z.object({
    body: z
        .object({
            username: z
                .string()
                .trim()
                .toLowerCase()
                .min(3)
                .max(32)
                .regex(/^[a-z0-9_]+$/, "Chỉ gồm chữ thường, số và dấu _"),
            email: z
                .string()
                .trim()
                .toLowerCase()
                .max(254)
                .email("Email không đúng định dạng"),
            password: passwordField,
            fullName: z.string().trim().min(1).max(50).optional().nullable(),
            phone: phoneField.optional().nullable(),
            role: z.enum(["player", "admin", "farmer"]).default("player"),
        })
        .strict(),
});

export const verifyEmailBody = z.object({
    body: z
        .object({
            email: z
                .string()
                .trim()
                .toLowerCase()
                .max(254)
                .email("Email không đúng định dạng"),
            otp: z
                .string()
                .trim()
                .regex(/^[0-9]{6}$/, "Mã OTP phải gồm đúng 6 chữ số"),
        })
        .strict(),
});

export const resendOtpBody = z.object({
    body: z
        .object({
            email: z
                .string()
                .trim()
                .toLowerCase()
                .max(254)
                .email("Email không đúng định dạng"),
        })
        .strict(),
});

export const loginBody = z.object({
    body: z
        .object({
            identifier: identifierField,
            password: loginPasswordField,
        })
        .strict(),
});

export const refreshBody = z.object({
    body: z
        .object({
            refreshToken: z.string().min(1).max(512),
        })
        .strict(),
});

export const forgotPasswordBody = resendOtpBody;
export const verifyResetOtpBody = verifyEmailBody;

export const resetPasswordBody = z.object({
    body: z
        .object({
            resetToken: z.string().min(1).max(512),
            newPassword: passwordField,
            confirmPassword: z.string().optional(),
        })
        .strict()
        .refine(
            (data) =>
                data.confirmPassword === undefined ||
                data.newPassword === data.confirmPassword,
            {
                message: "Mật khẩu xác nhận không khớp",
            },
        ),
});

export const changePasswordBody = z.object({
    body: z
        .object({
            currentPassword: z
                .string()
                .min(1, "Vui lòng nhập mật khẩu hiện tại"),
            newPassword: passwordField,
            confirmPassword: z.string().optional(),
        })
        .strict()
        .refine((data) => data.newPassword !== data.currentPassword, {
            message: "Mật khẩu mới phải khác mật khẩu hiện tại",
        })
        .refine(
            (data) =>
                data.confirmPassword === undefined ||
                data.newPassword === data.confirmPassword,
            {
                message: "Mật khẩu xác nhận không khớp",
            },
        ),
});

export const updateProfileBody = z.object({
    body: z
        .object({
            fullName: z
                .string()
                .trim()
                .min(2, "Họ tên ít nhất 2 ký tự")
                .max(100, "Họ tên tối đa 100 ký tự")
                .nullable()
                .optional(),

            phone: phoneField,

            username: z
                .string()
                .trim()
                .min(2, "Tên hiển thị tối thiểu 2 ký tự")
                .max(50, "Tên hiển thị tối đa 50 ký tự")
                .nullable()
                .optional(),
        })
        .strict()
        .refine((data) => Object.values(data).some((v) => v !== undefined), {
            message: "Cần cung cấp ít nhất một trường để cập nhật",
        }),
});
