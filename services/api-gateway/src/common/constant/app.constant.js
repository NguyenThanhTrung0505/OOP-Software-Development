import "dotenv/config";

export const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET;
export const ACCESS_TOKEN_EXPIRES = process.env.ACCESS_TOKEN_EXPIRES;
export const PORT = +process.env.PORT || 8000;
export const REFRESH_TOKEN_EXPIRES = process.env.REFRESH_TOKEN_EXPIRES;
export const PROXY_TIMEOUT_MS = +process.env.PROXY_TIMEOUT_MS;
export const AUTH_RATE_MAX = +process.env.AUTH_RATE_MAX;
export const WINDOWMS = +process.env.WINDOWMS;
export const GLOBAL_RATE_MAX = +process.env.GLOBAL_RATE_MAX;
export const GLOBAL_TIME = +process.env.GLOBAL_TIME;
export const BCRYPT_ROUNDS = +process.env.BCRYPT_ROUNDS;
export const OTP_LENGTH = +process.env.OTP_LENGTH;
export const OTP_EXPIRES_IN = process.env.OTP_EXPIRES_IN;
export const OTP_MAX_ATTEMPTS = +process.env.OTP_MAX_ATTEMPTS;
export const OTP_RESEND_COOLDOWN = +process.env.OTP_RESEND_COOLDOWN;
export const MAX_FAILED_LOGIN_ATTEMPTS = +process.env.MAX_FAILED_LOGIN_ATTEMPTS;
export const ACCOUNT_LOCK_DURATION = process.env.ACCOUNT_LOCK_DURATION;
export const RESET_TOKEN_EXPIRES = process.env.RESET_TOKEN_EXPIRES;
export const CORE_SERVICE_URL = process.env.CORE_SERVICE_URL;
export const IOT_SERVICE_URL = process.env.IOT_SERVICE_URL;
export const AI_MERCHANT_URL = process.env.AI_MERCHANT_URL;
export const EMAIL_USER = process.env.EMAIL_USER;
export const EMAIL_PASS = process.env.EMAIL_PASS;
export const FRONTEND_URL = process.env.CORS_ORIGINS;
export const CORS_ORIGINS = process.env.CORS_ORIGINS;
export const USER_ROLE = { p: "player", f: "farmer", a: "admin" };

// OTP
export const OTP_PURPOSE = {
    register: "register",
    login: "login",
    resetPassword: "reset_password",
    changeEmail: "change_email",
};

export const USER_STATUS = {
    pending: "pending",
    active: "active",
    locked: "locked",
};

export const AUTH_PROVIDER = {
    google: "google",
};

//Google
export const GOOGLE_CALLBACK_URL = process.env.GOOGLE_CALLBACK_URL;
export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
export const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
export const GOOGLE_OAUTH_COOKIE_NAME = "cronks_oauth_state";
export const GOOGLE_OAUTH_COOKIE_MAX_AGE =
    process.env.GOOGLE_OAUTH_COOKIE_MAX_AGE;
export const REFRESH_TOKEN_COOKIE_NAME = "refreshToken";
