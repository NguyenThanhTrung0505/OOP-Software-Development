import { responseError } from "./response.helper";
import { statusCodes } from "./statusCode.helper";
import { ZodError } from "zod";
import jwt from "jsonwebtoken";

export class AppError extends Error {
    constructor(message, statusCode = statusCodes.BAD_REQUEST, errors = null) {
        super(message);
        this.statusCode = statusCode;
        this.errors = errors;
    }
}

export class BadRequestError extends AppError {
    constructor(message = "Yêu cầu không hợp lệ") {
        super(message);
        this.statusCode = statusCode.BAD_REQUEST;
        this.errors = "BAD_REQUEST";
    }
}

export class UnAuthorizedException extends Error {
    constructor(message = "Chưa xác thực hoặc token không hợp lệ") {
        super(message);
        this.statusCode = statusCodes.UNAUTHORIZED;
        this.errors = "UNAUTHORIZED";
    }
}

export class ForbiddenException extends Error {
    constructor(message = "Bạn không có quyền thực hiện thao tác này") {
        super(message);
        this.statusCode = statusCodes.FORBIDDEN;
        this.errors = "FORBIDDEN";
    }
}

export class NotFoundError extends AppError {
    constructor(message = "Không tìm thấy tài nguyên") {
        super(message);
        this.statusCode = statusCodes.NOT_FOUND;
        this.errors = "NOT_FOUND";
    }
}

export class ConflictError extends AppError {
    constructor(message = "Dữ liệu bị trùng lặp hoặc xung đột trạng thái") {
        super(message);
        this.statusCode = statusCodes.ConflictError;
        this.errors = "CONFLICT";
    }
}

export class UnprocessableError extends AppError {
    constructor(message = "Không thỏa điều kiện nghiệp vụ") {
        super(message);
        this.statusCode = statusCodes.UnprocessableError;
        this.errors = "UNPROCESSABLE_ENTITY";
    }
}

export class TooManyRequestsError extends AppError {
    constructor(message = "Quá nhiều yêu cầu, vui lòng thử lại sau") {
        super(message);
        this.statusCode = statusCodes.TOO_MANY_REQUESTS;
        this.errors = "RATE_LIMITED";
    }
}

export const errorHandler = (err, req, res, next) => {
    if (err instanceof ZodError) {
        const resErr = responseError("Dữ liệu không hợp lệ", 400, err?.stack);
        return res.status(resErr.statusCode).json(resErr);
    }
    if (err?.type === "entity.parse.failed") {
        const resErr = responseError("Body JSON không hợp lệ", 400, err?.stack);
        return res.status(resErr.statusCode).json(resErr);
    }
    if (err?.name === "MulterError") {
        const tooBig = err.code === "LIMIT_FILE_SIZE";
        const resErr = responseError(
            tooBig
                ? "File vượt quá dung lượng cho phép (5MB)"
                : `Upload lỗi: ${err.message}`,
            tooBig ? 413 : 400,
        );
        return res.status(resErr.statusCode).json(resErr);
    }
    if (err.code === "23505") {
        const resErr = responseError(
            "Dữ liệu đã tồn tại (trùng mã hoặc giá trị duy nhất)",
            409,
            err?.stack,
        );
        return res.status(resErr.statusCode).json(resErr);
    }
    if (err.code === "23503") {
        const resErr = responseError(
            "Dữ liệu tham chiếu không tồn tại hoặc đang được sử dụng",
            400,
            err?.stack,
        );
        return res.status(resErr.statusCode).json(resErr);
    }
    if (err.code === "23514") {
        const resErr = responseError(
            `Vi phạm ràng buộc dữ liệu: ${err.constraint || err.message}`,
            400,
            err?.stack,
        );
        return res.status(resErr.statusCode).json(resErr);
    }
    if (err?.code === "22P02") {
        const resErr = responseError(
            "Giá trị tham số không đúng định dạng",
            400,
        );
        return res.status(resErr.statusCode).json(resErr);
    }
    if (err instanceof jwt.JsonWebTokenError) {
        err.statusCode = statusCodes.UNAUTHORIZED;
    }
    if (err instanceof jwt.TokenExpiredError) {
        err.statusCode = statusCodes.FORBIDDEN;
    }
    const resErr = responseError(err?.message, err?.statusCode, err?.stack);
    return res.status(resErr.statusCode).json(resErr);
};
