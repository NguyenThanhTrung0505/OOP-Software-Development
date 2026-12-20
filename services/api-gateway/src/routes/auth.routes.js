import { Router } from "express";
import {
    AUTH_RATE_MAX,
    USER_ROLE,
    WINDOWMS,
} from "../common/constant/app.constant";
import { validate } from "../common/middlewares/validate.middleware";
import { createRateLimit } from "../common/middlewares/rateLimit.middleware";
import {
    changePasswordBody,
    forgotPasswordBody,
    loginBody,
    refreshBody,
    registerAdminBody,
    registerBody,
    resendOtpBody,
    resetPasswordBody,
    updateProfileBody,
    verifyEmailBody,
    verifyResetOtpBody,
} from "../common/schemas/auth.schema";
import verifyToken from "../common/middlewares/verify.middleware";
import AuthController from "../controllers/auth.controller";
import { authorizeRoles } from "../common/middlewares/authorize.middleware";

const AuthRoutes = Router();
const limiter = createRateLimit({ windowMs: WINDOWMS, max: AUTH_RATE_MAX });

AuthRoutes.post(
    "/register",
    limiter,
    validate(registerBody),
    AuthController.register,
);

AuthRoutes.post(
    "/verify-email",
    limiter,
    validate(verifyEmailBody),
    AuthController.verifyEmail,
);

AuthRoutes.post(
    "/resend-otp",
    limiter,
    validate(resendOtpBody),
    AuthController.resendOtp,
);

AuthRoutes.post("/login", limiter, validate(loginBody), AuthController.login);

AuthRoutes.post(
    "/refresh",
    limiter,
    validate(refreshBody),
    AuthController.refresh,
);

AuthRoutes.post(
    "/logout",
    limiter,
    verifyToken,
    validate(refreshBody),
    AuthController.logout,
);

AuthRoutes.post("/logout-all", limiter, verifyToken, AuthController.logoutAll);

AuthRoutes.get("/me", limiter, verifyToken, AuthController.getMe);

AuthRoutes.post(
    "/admin/register",
    verifyToken,
    authorizeRoles(USER_ROLE.a),
    validate(registerAdminBody),
    AuthController.adminRegister,
);

AuthRoutes.post(
    "/forgot-password",
    limiter,
    validate(forgotPasswordBody),
    AuthController.forgotPassword,
);

AuthRoutes.post(
    "/forgot-password/verify-otp",
    limiter,
    validate(verifyResetOtpBody),
    AuthController.verifyResetOtp,
);

AuthRoutes.post(
    "/reset-password",
    limiter,
    validate(resetPasswordBody),
    AuthController.resetPassword,
);

AuthRoutes.post(
    "/change-password",
    limiter,
    verifyToken,
    validate(changePasswordBody),
    AuthController.changePassword,
);

AuthRoutes.patch(
    "/me",
    limiter,
    verifyToken,
    validate(updateProfileBody),
    AuthController.updateProfile,
);
AuthRoutes.get("/google", limiter, AuthController.googleLogin);
AuthRoutes.get("/google/callback", limiter, AuthController.googleCallback);
export default AuthRoutes;
