import { OAuth2Client } from "google-auth-library";
import crypto from "node:crypto";
import {
    FRONTEND_URL,
    GOOGLE_CALLBACK_URL,
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
} from "../constant/app.constant";
import { AppError } from "./errors.helper";

if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_CALLBACK_URL) {
    throw new AppError("Thiếu cấu hình Google OAuth");
}

const client = new OAuth2Client(
    GOOGLE_CLIENT_ID.trim(),
    GOOGLE_CLIENT_SECRET.trim(),
    GOOGLE_CALLBACK_URL.trim(),
);

const SCOPES = ["openid", "email", "profile"];
const randomString = () => crypto.randomBytes(32).toString("base64url");

const generatePKCE = () => {
    const verifier = randomString();
    const challenge = crypto
        .createHash("sha256")
        .update(verifier)
        .digest("base64url");

    return { verifier, challenge };
};

export const createGoogleAuth = () => {
    const state = randomString();
    const { verifier, challenge } = generatePKCE();

    const url = client.generateAuthUrl({
        scope: SCOPES,
        state,
        prompt: "select_account",
        access_type: "online",
        code_challenge: challenge,
        code_challenge_method: "S256",
    });

    return { url, state, verifier };
};

export const getGoogleProfile = async (code, verifier) => {
    if (!code || !verifier) {
        throw new AppError(
            "Thiếu Google authorization code hoặc PKCE verifier",
        );
    }

    try {
        const { tokens } = await client.getToken({
            code,
            codeVerifier: verifier,
        });

        if (!tokens.id_token) {
            throw new AppError("Google không trả về ID Token");
        }

        const ticket = await client.verifyIdToken({
            idToken: tokens.id_token,
            audience: GOOGLE_CLIENT_ID.trim(),
        });

        const payload = ticket.getPayload();

        if (!payload?.sub || !payload?.email) {
            throw new AppError("Không lấy được thông tin tài khoản Google");
        }

        return {
            providerUserId: payload.sub,
            email: payload.email.trim().toLowerCase(),
            emailVerified: payload.email_verified === true,
            fullName: payload.name?.trim().slice(0, 100) || null,
        };
    } catch (error) {
        if (error instanceof AppError) throw error;

        throw new AppError("Google OAuth xác thực thất bại");
    }
};
