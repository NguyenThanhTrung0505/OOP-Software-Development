import ms from "ms";
import {
    FRONTEND_URL,
    GOOGLE_OAUTH_COOKIE_MAX_AGE,
    GOOGLE_OAUTH_COOKIE_NAME,
    REFRESH_TOKEN_COOKIE_NAME,
} from "../common/constant/app.constant";
import { responseSuccess } from "../common/helpers/response.helper";
import AuthService from "../services/auth.service";
import { createGoogleAuth } from "../common/helpers/google-oauth.helper";
import {
    ForbiddenException,
    UnAuthorizedException,
} from "../common/helpers/errors.helper";

const redirectOAuthError = (res, code) => {
    return res.redirect(
        `${FRONTEND_URL}/login?error=${encodeURIComponent(code)}`,
    );
};

export const oauthCookieOptions = {
    httpOnly: true,
    secure: "production",
    sameSite: "lax",
    path: "/",
};

const AuthController = {
    register: async (req, res, next) => {
        try {
            const data = await AuthService.register(req.body, req.ip);
            const resData = responseSuccess(
                data,
                "Đăng ký thành công. Vui lòng xác thực email.",
                201,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    verifyEmail: async (req, res, next) => {
        try {
            const data = await AuthService.verifyEmail(req.body);
            const resData = responseSuccess(
                data,
                "Xác thực email thành công",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    resendOtp: async (req, res, next) => {
        try {
            const data = await AuthService.resendOtp(req.body, req.ip);
            const resData = responseSuccess(
                data,
                "OTP đã được gửi lại đến email của bạn",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    login: async (req, res, next) => {
        try {
            const userAgent = req.headers["user-agent"] || null;
            const data = await AuthService.login(
                { ...req.body, userAgent },
                req.ip,
            );
            const resData = responseSuccess(data, "Đăng nhập thành công", 200);
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    refresh: async (req, res, next) => {
        try {
            const userAgent = req.headers["user-agent"] || null;
            const data = await AuthService.refresh(req.body, userAgent, req.ip);
            const resData = responseSuccess(data, null, 200);
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    logout: async (req, res, next) => {
        try {
            const data = await AuthService.logout(req.body);
            const resData = responseSuccess(data, "Đăng xuất thành công", 204);
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    logoutAll: async (req, res, next) => {
        try {
            const data = await AuthService.logoutAll(req.user.id);
            const resData = responseSuccess(
                data,
                "Đã đăng xuất khỏi tất cả thiết bị",
                204,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    getMe: async (req, res, next) => {
        try {
            const data = await AuthService.getMe(req.user.id);
            const resData = responseSuccess(data);
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    adminRegister: async (req, res, next) => {
        try {
            const data = await AuthService.adminRegister(req.body);
            const resData = responseSuccess(
                data,
                "Tạo tài khoản thành công",
                201,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    forgotPassword: async (req, res, next) => {
        try {
            const data = await AuthService.forgotPassword(
                req.body,
                req.ip ?? null,
            );
            const resData = responseSuccess(
                data,
                "Nếu email hợp lệ, mã OTP đặt lại mật khẩu đã được gửi.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    verifyResetOtp: async (req, res, next) => {
        try {
            const data = await AuthService.verifyResetOtp(req.body);
            const resData = responseSuccess(
                data,
                "Xác thực OTP thành công",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    resetPassword: async (req, res, next) => {
        try {
            const data = await AuthService.resetPassword(req.body);
            const resData = responseSuccess(
                data,
                "Đặt lại mật khẩu thành công",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    changePassword: async (req, res, next) => {
        try {
            const data = await AuthService.changePassword({
                ...req.body,
                userId: req.user.id,
            });
            const resData = responseSuccess(
                data,
                "Đổi mật khẩu thành công",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    updateProfile: async (req, res, next) => {
        try {
            const data = await AuthService.updateProfile(req.user.id, req.body);
            const resData = responseSuccess(
                data,
                "Cập nhật hồ sơ thành công",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    googleLogin: async (req, res, next) => {
        try {
            const { url, state, verifier } = createGoogleAuth();
            res.cookie(
                GOOGLE_OAUTH_COOKIE_NAME,
                JSON.stringify({ state, verifier }),
                {
                    ...oauthCookieOptions,
                    maxAge: ms(GOOGLE_OAUTH_COOKIE_MAX_AGE),
                },
            );
            return res.redirect(url);
        } catch (error) {
            next(error);
        }
    },

    googleCallback: async (req, res) => {
        const cookies = req.cookies || {};
        const rawCookie = cookies[GOOGLE_OAUTH_COOKIE_NAME];
        res.clearCookie(GOOGLE_OAUTH_COOKIE_NAME, oauthCookieOptions);

        const { code, state, error } = req.query;

        if (error) {
            return redirectOAuthError(res, "google_cancelled");
        }

        let payload;
        try {
            payload = JSON.parse(rawCookie || "");
        } catch {
            return redirectOAuthError(res, "invalid_oauth_state");
        }
        if (
            !code ||
            !state ||
            !payload?.state ||
            !payload?.verifier ||
            state !== payload.state
        ) {
            return redirectOAuthError(res, "invalid_oauth_state");
        }

        try {
            const data = await AuthService.loginWithGoogle({
                code,
                codeVerifier: payload.verifier,
                userAgent: req.get("user-agent") || null,
                ipAddress: req.ip || null,
            });

            res.cookie(REFRESH_TOKEN_COOKIE_NAME, data.refreshToken, {
                httpOnly: true,
                sameSite: "lax",
                maxAge: data.refreshTokenMaxAgeMs,
                path: "/",
            });

            return res.redirect(`${FRONTEND_URL}/auth/callback?status=success`);
        } catch (error) {
            const errorCode =
                error instanceof ForbiddenException
                    ? "account_restricted"
                    : error instanceof UnAuthorizedException
                      ? "account_unavailable"
                      : "google_auth_failed";
            return redirectOAuthError(res, errorCode);
        }
    },
};

export default AuthController;
