import {
    ACCOUNT_LOCK_DURATION,
    BCRYPT_ROUNDS,
    MAX_FAILED_LOGIN_ATTEMPTS,
    OTP_MAX_ATTEMPTS,
    OTP_PURPOSE,
    OTP_RESEND_COOLDOWN,
    REFRESH_TOKEN_EXPIRES,
    RESET_TOKEN_EXPIRES,
    USER_STATUS,
} from "../common/constant/app.constant";
import {
    AppError,
    ConflictError,
    ForbiddenException,
    NotFoundError,
    UnAuthorizedException,
} from "../common/helpers/errors.helper";
import {
    generateOtp,
    getOtpExpiry,
    hashOtp,
    verifyOtp,
} from "../common/helpers/otp.helper";
import {
    generateAccessToken,
    generateRefreshToken,
    generateResetToken,
    hashRefreshToken,
    hashResetToken,
} from "../common/helpers/token.helper";
import {
    sendPasswordResetEmail,
    sendVerificationEmail,
} from "../common/services/email.service";
import { withTransaction } from "../prisma/withTransaction";
import AuthRepository from "../repositories/auth.repository";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import ms from "ms";
import { getGoogleProfile } from "../common/helpers/google-oauth.helper";

const generateUniqueUsername = async (email, tx) => {
    const baseUsername =
        email
            .split("@")[0]
            .toLowerCase()
            .replace(/[^a-z0-9_]/g, "_")
            .replace(/_+/g, "_")
            .replace(/^_|_$/g, "")
            .slice(0, 30) || "player";

    let username = baseUsername;

    while (await AuthRepository.checkUser((email = null), username, tx)) {
        const suffix = Math.floor(1000 + Math.random() * 9000);
        username = `${baseUsername.slice(0, 25)}${suffix}`;
    }

    return username;
};

const AuthService = {
    register: async (
        {
            username,
            email,
            password,
            fullName = null,
            phone = null,
            role = "player",
        },
        ip = null,
    ) => {
        const userExists = await AuthRepository.checkUser(email, username);
        if (userExists) {
            throw new ConflictError("Username hoặc email đã tồn tại");
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const otp = generateOtp();
        const otpHash = await hashOtp(otp);
        const expiresAt = getOtpExpiry();

        const payload = {
            username,
            email,
            passwordHash,
            fullName,
            phone,
            role,
        };
        const newUser = await withTransaction(async (tx) => {
            const user = await AuthRepository.createUser(payload, tx);

            await AuthRepository.createEmailVerification(
                {
                    userId: user.userId,
                    email,
                    purpose: OTP_PURPOSE.register,
                    codeHash: otpHash,
                    expiresAt,
                    ipAddress: ip,
                },
                tx,
            );
            return user;
        });

        await sendVerificationEmail(email, otp);
        delete newUser.passwordHash;
        return newUser;
    },

    verifyEmail: async ({ email, otp }) => {
        if (!/^\d{6}$/.test(otp)) {
            throw new AppError("OTP không hợp lệ");
        }

        const user = await AuthRepository.findUserByEmail(email);
        if (!user) {
            throw new NotFoundError("Không tìm thấy tài khoản");
        }
        if (user.emailVerifiedAt) {
            throw new ConflictError("Email đã được xác thực");
        }

        const purpose = OTP_PURPOSE.register;
        const verification = await AuthRepository.findActiveOtp(email, purpose);
        if (!verification) {
            throw new AppError("OTP không tồn tại hoặc đã được sử dụng");
        }
        if (verification.attempts >= OTP_MAX_ATTEMPTS) {
            throw new ForbiddenException(
                "Bạn đã nhập sai OTP quá số lần cho phép",
            );
        }
        if (new Date() > new Date(verification.expiresAt)) {
            throw new AppError("OTP đã hết hạn");
        }

        const isValid = verifyOtp(otp, verification.codeHash);
        if (!isValid) {
            await AuthRepository.incrementOtpAttempts(
                verification.id,
                verification.attempts + 1,
            );

            throw new AppError("OTP không chính xác");
        }

        await withTransaction(async (tx) => {
            await AuthRepository.consumeOtp(verification.id, tx);
            await AuthRepository.activateUser(user.id, tx);
        });
        return true;
    },

    resendOtp: async ({ email }, ipAddress = null) => {
        const user = await AuthRepository.findUserByEmail(email);
        if (!user) {
            throw new NotFoundError("Không tìm thấy tài khoản");
        }
        if (user.emailVerifiedAt) {
            throw new ConflictError("Email đã được xác thực");
        }

        const purpose = OTP_PURPOSE.register;
        const latestOtp = await AuthRepository.findLatestOtp(email, purpose);
        if (latestOtp) {
            const cooldown =
                Date.now() - new Date(latestOtp.createdAt).getTime();

            if (cooldown < OTP_RESEND_COOLDOWN) {
                throw new AppError("Vui lòng đợi trước khi gửi lại OTP");
            }
        }

        const otp = generateOtp();
        const codeHash = hashOtp(otp);
        const expiresAt = getOtpExpiry();

        await withTransaction(async (tx) => {
            await AuthRepository.consumePreviousOtps(email, purpose, tx);
            await AuthRepository.createEmailVerification(
                {
                    userId: user.id,
                    email,
                    purpose,
                    codeHash,
                    expiresAt,
                    ipAddress,
                },
                tx,
            );
        });

        await sendVerificationEmail(email, otp);
        return true;
    },

    login: async ({ identifier, password, userAgent }, ipAddress) => {
        const isEmail = identifier.includes("@");

        const userExists = isEmail
            ? await AuthRepository.findUserByEmail(identifier)
            : await AuthRepository.findUserByUsername(identifier);
        if (!userExists || userExists.deletedAt) {
            throw new UnAuthorizedException(
                "Tài khoản hoặc mật khẩu không chính xác",
            );
        }
        if (userExists.status !== USER_STATUS.active) {
            throw new ForbiddenException("Tài khoản chưa được kích hoạt");
        }
        if (
            userExists.lockedUntil &&
            new Date(userExists.lockedUntil) > new Date()
        ) {
            throw new ForbiddenException("Tài khoản đang bị khóa tạm thời");
        }
        if (!userExists.passwordHash) {
            throw new AppError("Tài khoản này sử dụng đăng nhập Google");
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            userExists.passwordHash,
        );

        if (!isPasswordValid) {
            const attempts = userExists.failedLoginAttempts + 1;
            const lockedUntil =
                attempts >= MAX_FAILED_LOGIN_ATTEMPTS
                    ? new Date(Date.now() + ms(ACCOUNT_LOCK_DURATION))
                    : null;

            await AuthRepository.updateLoginFailure(
                userExists.id,
                attempts,
                lockedUntil,
            );

            if (lockedUntil) {
                throw new UnAuthorizedException(
                    "Tài khoản hoặc mật khẩu không chính xác. Vui lòng thử lại sau 3 phút",
                );
            }
            throw new UnAuthorizedException(
                "Tài khoản hoặc mật khẩu không chính xác",
            );
        }

        const refreshToken = generateRefreshToken();
        const refreshTokenHash = hashRefreshToken(refreshToken);
        const familyId = crypto.randomUUID();
        const expiresAt = new Date(Date.now() + ms(REFRESH_TOKEN_EXPIRES));

        await withTransaction(async (tx) => {
            await AuthRepository.resetLoginFailure(userExists.id, tx);
            await AuthRepository.updateLastLogin(userExists.id, tx);
            await AuthRepository.createRefreshToken(
                {
                    userId: userExists.id,
                    familyId,
                    tokenHash: refreshTokenHash,
                    userAgent,
                    ipAddress,
                    expiresAt,
                },
                tx,
            );
        });

        return {
            accessToken: generateAccessToken(userExists),
            refreshToken,
            expiresIn: 900,
            user: {
                id: userExists.id,
                username: userExists.username,
                email: userExists.email,
                fullName: userExists.fullName,
                role: userExists.role,
            },
        };
    },

    refresh: async ({ refreshToken }, userAgent, ipAddress) => {
        if (!refreshToken) {
            throw new UnAuthorizedException("Refresh token không hợp lệ");
        }

        const tokenHash = hashRefreshToken(refreshToken);
        const oldToken = await AuthRepository.findRefreshToken(tokenHash);
        if (!oldToken) {
            throw new UnAuthorizedException("Refresh token không hợp lệ");
        }
        if (oldToken.revokedAt) {
            await AuthRepository.revokeTokenFamily(oldToken.familyId);
            throw new UnAuthorizedException(
                "Refresh token đã được sử dụng hoặc bị thu hồi",
            );
        }
        if (new Date(oldToken.expiresAt) <= new Date()) {
            throw new UnAuthorizedException("Refresh token đã hết hạn");
        }

        const user = await AuthRepository.findUserById(oldToken.userId);
        if (!user || user.deletedAt || user.status !== USER_STATUS.active) {
            await AuthRepository.revokeTokenFamily(oldToken.familyId);
            throw new UnAuthorizedException("Tài khoản không hợp lệ");
        }

        const newRefreshToken = generateRefreshToken();
        const newTokenHash = hashRefreshToken(newRefreshToken);
        const newExpiresAt = new Date(Date.now() + ms(REFRESH_TOKEN_EXPIRES));

        await withTransaction(async (tx) => {
            await AuthRepository.rotateRefreshToken(
                {
                    oldTokenId: oldToken.id,
                    userId: user.id,
                    familyId: oldToken.familyId,
                    tokenHash: newTokenHash,
                    userAgent,
                    ipAddress,
                    newExpiresAt,
                },
                tx,
            );
        });
        return {
            accessToken: generateAccessToken(user),
            refreshToken: newRefreshToken,
            expiresIn: 900,
        };
    },

    logout: async ({ refreshToken }) => {
        if (!refreshToken) {
            throw new AppError("Refresh token không hợp lệ");
        }

        const tokenHash = hashRefreshToken(refreshToken);
        const token = await AuthRepository.findRefreshToken(tokenHash);
        if (!token || token.revokedAt) {
            return true;
        }

        await AuthRepository.revokeRefreshToken(token.id);
        return true;
    },

    logoutAll: async (userId) => {
        await AuthRepository.revokeAllUserTokens(userId);
        return true;
    },

    getMe: async (userId) => {
        const user = await AuthRepository.getMe(userId);
        if (!user || user.status === "deleted") {
            throw new NotFoundError("Không tìm thấy tài khoản");
        }
        return user;
    },

    adminRegister: async ({
        username,
        email,
        password,
        fullName = null,
        phone = null,
        role,
    }) => {
        const userExists = await AuthRepository.checkUser(email, username);
        if (userExists) {
            throw new ConflictError("Username hoặc email đã tồn tại");
        }
        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

        const newUser = await withTransaction(async (tx) => {
            const user = await AuthRepository.createManagedUser(
                {
                    username,
                    email,
                    passwordHash,
                    fullName,
                    phone,
                    role,
                },
                tx,
            );
            return user;
        });

        return {
            id: newUser.id,
            username: newUser.username,
            email: newUser.email,
            role: newUser.role,
            status: newUser.status,
        };
    },

    forgotPassword: async ({ email }, ipAddress = null) => {
        const user = await AuthRepository.findUserByEmail(email);
        if (!user || user.deletedAt) {
            throw new UnAuthorizedException("Không tìm thấy tài khoản");
        }
        if (user.status !== USER_STATUS.active) {
            throw new ForbiddenException("Tài khoản chưa được kích hoạt");
        }
        if (!user.passwordHash) {
            throw new AppError("Tài khoản này sử dụng đăng nhập Google");
        }

        const purpose = OTP_PURPOSE.resetPassword;
        const latestOtp = await AuthRepository.findLatestOtp(email, purpose);
        if (latestOtp) {
            const cooldown =
                Date.now() - new Date(latestOtp.createdAt).getTime();

            if (cooldown < OTP_RESEND_COOLDOWN) {
                throw new AppError("Vui lòng đợi trước khi gửi lại OTP");
            }
        }

        const otp = generateOtp();
        const codeHash = hashOtp(otp);
        const expiresAt = getOtpExpiry();

        await withTransaction(async (tx) => {
            await AuthRepository.consumePreviousOtps(email, purpose, tx);
            await AuthRepository.createEmailVerification(
                {
                    userId: user.id,
                    email,
                    purpose,
                    codeHash,
                    expiresAt,
                    ipAddress,
                },
                tx,
            );
        });

        await sendPasswordResetEmail(email, otp);
        return true;
    },

    verifyResetOtp: async ({ email, otp }) => {
        if (!/^\d{6}$/.test(otp)) {
            throw new AppError("OTP không hợp lệ");
        }

        const user = await AuthRepository.findUserByEmail(email);
        if (!user || user.deletedAt) {
            throw new UnAuthorizedException("Không tìm thấy tài khoản");
        }
        if (user.status !== USER_STATUS.active) {
            throw new ForbiddenException("Tài khoản chưa được kích hoạt");
        }
        if (!user.passwordHash) {
            throw new AppError("Tài khoản này sử dụng đăng nhập Google");
        }

        const verification = await AuthRepository.findActiveOtp(
            email,
            OTP_PURPOSE.resetPassword,
        );
        if (!verification) {
            throw new AppError("OTP không hợp lệ hoặc đã hết hạn");
        }
        if (verification.attempts >= OTP_MAX_ATTEMPTS) {
            throw new ForbiddenException(
                "Bạn đã nhập sai OTP quá số lần cho phép",
            );
        }
        if (new Date() > new Date(verification.expiresAt)) {
            throw new AppError("OTP đã hết hạn");
        }

        const isValid = await verifyOtp(otp, verification.codeHash);
        if (!isValid) {
            await AuthRepository.incrementOtpAttempts(
                verification.id,
                verification.attempts + 1,
            );
            throw new AppError("OTP không chính xác");
        }

        const resetToken = generateResetToken();
        const tokenHash = hashResetToken(resetToken);
        const expiresAt = new Date(Date.now() + ms(RESET_TOKEN_EXPIRES));

        await withTransaction(async (tx) => {
            await AuthRepository.consumeOtp(verification.id, tx);
            await AuthRepository.revokeAllPasswordResetTokens(user.id, tx);
            await AuthRepository.createPasswordResetToken(
                {
                    userId: user.id,
                    tokenHash,
                    expiresAt,
                },
                tx,
            );
        });

        return {
            resetToken,
            expiresIn: 900,
        };
    },

    resetPassword: async ({ resetToken, newPassword }) => {
        const tokenHash = hashResetToken(resetToken);
        const resetRecord =
            await AuthRepository.findPasswordResetToken(tokenHash);

        if (!resetRecord || resetRecord.usedAt) {
            throw new UnAuthorizedException("Reset token không hợp lệ");
        }
        if (new Date(resetRecord.expiresAt) <= new Date()) {
            throw new AppError("Reset token đã hết hạn");
        }

        const user = await AuthRepository.findUserById(resetRecord.userId);
        if (
            !user ||
            user.deletedAt ||
            user.status !== USER_STATUS.active ||
            !user.passwordHash
        ) {
            throw new ForbiddenException(
                "Không thể đặt lại mật khẩu cho tài khoản này",
            );
        }

        const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

        await withTransaction(async (tx) => {
            await AuthRepository.consumePasswordResetToken(resetRecord.id, tx);
            await AuthRepository.updateUserPassword(user.id, passwordHash, tx);
            await AuthRepository.revokeAllPasswordResetTokens(user.id, tx);
            await AuthRepository.revokeAllUserTokens(user.id, tx);
        });

        return true;
    },

    changePassword: async ({ userId, currentPassword, newPassword }) => {
        const user = await AuthRepository.findUserById(userId);
        if (!user || user.deletedAt) {
            throw new NotFoundError("Không tìm thấy tài khoản");
        }
        if (user.status !== USER_STATUS.active) {
            throw new ForbiddenException("Tài khoản chưa được kích hoạt");
        }
        if (
            userExists.lockedUntil &&
            new Date(userExists.lockedUntil) > new Date()
        ) {
            throw new ForbiddenException("Tài khoản đang bị khóa tạm thời");
        }
        if (!user.passwordHash) {
            throw new AppError(
                "Tài khoản này sử dụng đăng nhập Google nên chưa có mật khẩu để đổi",
            );
        }

        const isCurrentValid = await bcrypt.compare(
            currentPassword,
            user.passwordHash,
        );
        if (!isCurrentValid) {
            throw new UnAuthorizedException(
                "Mật khẩu hiện tại không chính xác",
            );
        }
        if (currentPassword === newPassword) {
            throw new AppError("Mật khẩu mới phải khác mật khẩu hiện tại");
        }

        const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

        await withTransaction(async (tx) => {
            await AuthRepository.updateUserPassword(user.id, passwordHash, tx);
            await AuthRepository.revokeAllPasswordResetTokens(user.id, tx);
            await AuthRepository.revokeAllUserTokens(user.id, tx);
        });

        return true;
    },

    updateProfile: async (userId, payload) => {
        const userData = {};
        if (payload.fullName !== undefined) {
            userData.fullName = payload.fullName;
        }
        if (payload.phone !== undefined) {
            userData.phone = payload.phone;
        }
        if (payload.username !== undefined) {
            userData.username = payload.username;
        }

        if (Object.keys(userData).length === 0) {
            throw new AppError("Không có dữ liệu hợp lệ để cập nhật");
        }

        return await withTransaction(async (tx) => {
            const user = await AuthRepository.findUserById(userId, tx);
            if (!user || user.deletedAt) {
                throw new NotFoundError("Không tìm thấy tài khoản");
            }
            if (user.status !== USER_STATUS.active) {
                throw new ForbiddenException(
                    "Tài khoản không ở trạng thái hoạt động",
                );
            }
            if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
                throw new ForbiddenException("Tài khoản đang bị khóa tạm thời");
            }

            if (Object.keys(userData).length > 0) {
                await AuthRepository.updateUserProfile(userId, userData, tx);
            }
            const updatedUser = await AuthRepository.getMe(userId, tx);

            return updatedUser;
        });
    },

    loginWithGoogle: async ({
        code,
        codeVerifier,
        userAgent = null,
        ipAddress = null,
    }) => {
        const profile = await getGoogleProfile(code, codeVerifier);

        if (!profile.emailVerified) {
            throw new ForbiddenException("Email Google chưa được xác minh");
        }

        const refreshToken = generateRefreshToken();
        const refreshTokenHash = hashRefreshToken(refreshToken);
        const familyId = crypto.randomUUID();
        const refreshTokenMaxAgeMs = ms(REFRESH_TOKEN_EXPIRES);
        const expiresAt = new Date(Date.now() + refreshTokenMaxAgeMs);

        const user = await withTransaction(async (tx) => {
            let userRecord = null;
            const existingIdentity = await AuthRepository.findGoogleIdentity(
                profile.providerUserId,
                tx,
            );

            if (existingIdentity) {
                userRecord = await AuthRepository.findUserById(
                    existingIdentity.userId,
                    tx,
                );
                if (!userRecord || userRecord.deletedAt) {
                    throw new UnAuthorizedException(
                        "Tài khoản không tồn tại hoặc đã bị xóa",
                    );
                }
                if (userRecord.status === USER_STATUS.locked) {
                    throw new ForbiddenException("Tài khoản bị khóa");
                }
                if (
                    userRecord.lockedUntil &&
                    new Date(userRecord.lockedUntil) > new Date()
                ) {
                    throw new ForbiddenException(
                        "Tài khoản đang bị khóa tạm thời",
                    );
                }
                if (userRecord.status === USER_STATUS.pending) {
                    throw new ForbiddenException(
                        "Tài khoản chưa được kích hoạt",
                    );
                }

                await AuthRepository.updateGoogleIdentityLogin(
                    {
                        providerUserId: profile.providerUserId,
                        email: profile.email,
                    },
                    tx,
                );
            } else {
                const existingUser = await AuthRepository.findUserByEmail(
                    profile.email,
                    tx,
                );

                if (existingUser) {
                    if (!existingUser || existingUser.deletedAt) {
                        throw new UnAuthorizedException(
                            "Tài khoản không tồn tại hoặc đã bị xóa",
                        );
                    }
                    if (existingUser.status === USER_STATUS.locked) {
                        throw new ForbiddenException("Tài khoản bị khóa");
                    }
                    if (
                        existingUser.lockedUntil &&
                        new Date(existingUser.lockedUntil) > new Date()
                    ) {
                        throw new ForbiddenException(
                            "Tài khoản đang bị khóa tạm thời",
                        );
                    }

                    if (existingUser.status === USER_STATUS.pending) {
                        await AuthRepository.consumePreviousOtps(
                            profile.email,
                            OTP_PURPOSE.register,
                            tx,
                        );
                        userRecord =
                            await AuthRepository.activateGoogleLinkedUser(
                                existingUser.id,
                                {
                                    fullName:
                                        existingUser.fullName ??
                                        profile.fullName,
                                },
                                tx,
                            );
                    } else {
                        userRecord = existingUser;
                    }
                } else {
                    const username = await generateUniqueUsername(
                        profile.email,
                        tx,
                    );
                    userRecord = await AuthRepository.createGoogleUser(
                        {
                            username,
                            email: profile.email,
                            fullName: profile.fullName,
                        },
                        tx,
                    );
                }

                await AuthRepository.createGoogleIdentity(
                    {
                        userId: userRecord.id,
                        providerUserId: profile.providerUserId,
                        email: profile.email,
                    },
                    tx,
                );
            }

            await AuthRepository.resetLoginFailure(userRecord.id, tx);
            await AuthRepository.updateLastLogin(userRecord.id, tx);
            await AuthRepository.createRefreshToken(
                {
                    userId: userRecord.id,
                    familyId,
                    tokenHash: refreshTokenHash,
                    userAgent,
                    ipAddress,
                    expiresAt,
                },
                tx,
            );

            return userRecord;
        });

        return {
            accessToken: generateAccessToken(user),
            refreshToken,
            refreshTokenMaxAgeMs,
            expiresIn: 900,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                fullName: user.fullName,
                role: user.role,
            },
        };
    },
};

export default AuthService;
