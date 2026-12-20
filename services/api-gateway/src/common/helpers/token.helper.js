import jwt from "jsonwebtoken";
import crypto from "node:crypto";

import {
    ACCESS_TOKEN_EXPIRES,
    ACCESS_TOKEN_SECRET,
} from "../constant/app.constant";

export const generateAccessToken = (user) => {
    return jwt.sign(
        {
            sub: user.id,
            role: user.role,
        },
        ACCESS_TOKEN_SECRET,
        {
            expiresIn: ACCESS_TOKEN_EXPIRES,
        },
    );
};

export const generateRefreshToken = () => {
    return crypto.randomBytes(64).toString("hex");
};

export const generateResetToken = () => {
    return crypto.randomBytes(64).toString("hex");
};

export const hashRefreshToken = (token) => {
    return crypto.createHash("sha256").update(token).digest("hex");
};

export const hashResetToken = (token) => {
    return crypto.createHash("sha256").update(token).digest("hex");
};

export const verifyAccessToken = (token) => {
    return jwt.verify(token, ACCESS_TOKEN_SECRET);
};
