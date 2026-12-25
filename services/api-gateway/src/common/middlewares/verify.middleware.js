import {
    ForbiddenException,
    UnAuthorizedException,
} from "../helpers/errors.helper.js";
import AuthRepository from "../../repositories/auth.repository.js";
import { verifyAccessToken } from "../helpers/token.helper.js";
import { USER_STATUS } from "../constant/app.constant.js";

const verifyToken = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            throw new UnAuthorizedException("Bạn chưa đăng nhập!");
        }
        const token = authHeader.split(" ")[1];
        let decoded;
        try {
            decoded = verifyAccessToken(token);
        } catch (err) {
            throw new UnAuthorizedException(
                "Token không hợp lệ hoặc đã hết hạn!",
            );
        }
        const user = await AuthRepository.findUserById(decoded.sub);
        if (!user || user.status !== USER_STATUS.active || user.deletedAt) {
            throw new UnAuthorizedException(
                "Tài khoản không tồn tại hoặc đã bị vô hiệu hóa!",
            );
        }
        if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
            throw new ForbiddenException("Tài khoản đang bị khóa tạm thời");
        }
        req.user = {
            id: user.id,
            email: user.email,
            role: user.role,
            username: user.username,
            fullName: user.fullName,
            phone: user.phone,
        };
        next();
    } catch (error) {
        return next(error);
    }
};

export default verifyToken;
