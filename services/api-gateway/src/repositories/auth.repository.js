import { AUTH_PROVIDER } from "../common/constant/app.constant";
import { db } from "../prisma/db";

const AuthRepository = {
    findUserByEmail: async (email) => {
        return await db.orm.cronks_core.User.whereUnique({ email }).first();
    },

    findUserById: async (userId, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({
            id: userId,
        }).first();
    },

    findUserByUsername: async (username, tx = db) => {
        return tx.orm.cronks_core.User.whereUnique({ username }).first();
    },

    checkUser: async (email, username, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({
            email,
            username,
        }).first();
    },

    createUser: async (
        { username, email, passwordHash, fullName, phone, role },
        tx = db,
    ) => {
        return await tx.orm.cronks_core.User.create({
            username,
            email,
            passwordHash,
            fullName,
            phone,
            role,
        });
    },

    //
    activateUser: async (userId, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({ id: userId }).update(
            {
                status: "active",
                emailVerifiedAt: new Date(),
            },
        );
    },

    //
    createEmailVerification: async (
        { userId, email, purpose, codeHash, expiresAt, ipAddress = null },
        tx = db,
    ) => {
        return await tx.orm.cronks_core.EmailOtp.create({
            userId,
            email,
            purpose,
            codeHash,
            expiresAt,
            ipAddress,
        });
    },

    //
    findLatestOtp: async (email, purpose, tx = db) => {
        return await tx.orm.cronks_core.EmailOtp.where({
            email,
            purpose,
        })
            .orderBy((otp) => otp.createdAt.desc())
            .first();
    },

    //
    findActiveOtp: async (email, purpose, tx = db) => {
        return await tx.orm.cronks_core.EmailOtp.where({
            email,
            purpose,
            consumedAt: null,
        })
            .orderBy((otp) => otp.createdAt.desc())
            .first();
    },

    //
    consumePreviousOtps: async (email, purpose, tx = db) => {
        return await tx.orm.cronks_core.EmailOtp.where({
            email,
            purpose,
            consumedAt: null,
        }).updateAll({
            consumedAt: new Date(),
        });
    },

    //
    incrementOtpAttempts: async (otpId, attempts, tx = db) => {
        return await tx.orm.cronks_core.EmailOtp.whereUnique({
            id: otpId,
        }).update({ attempts });
    },

    //
    consumeOtp: async (otpId, tx = db) => {
        return await tx.orm.cronks_core.EmailOtp.whereUnique({
            id: otpId,
        }).update({
            consumedAt: new Date(),
        });
    },

    //
    updateLoginFailure: async (
        id,
        failedLoginAttempts,
        lockedUntil,
        tx = db,
    ) => {
        return await tx.orm.cronks_core.User.whereUnique({
            id,
        }).update({ failedLoginAttempts, lockedUntil });
    },

    //
    resetLoginFailure: async (id, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({
            id,
        }).update({ failedLoginAttempts: 0 });
    },

    //
    updateLastLogin: async (userId, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({ id: userId }).update(
            {
                lastLoginAt: new Date(),
            },
        );
    },

    //
    createRefreshToken: async (
        { userId, familyId, tokenHash, userAgent, ipAddress, expiresAt },
        tx = db,
    ) => {
        return await tx.orm.cronks_core.RefreshToken.create({
            userId,
            familyId,
            tokenHash,
            userAgent,
            ipAddress,
            expiresAt,
        });
    },

    //
    findRefreshToken: async (tokenHash, tx = db) => {
        return await tx.orm.cronks_core.RefreshToken.whereUnique({
            tokenHash,
        }).first();
    },

    //
    rotateRefreshToken: async (
        {
            oldTokenId,
            userId,
            familyId,
            tokenHash,
            userAgent,
            ipAddress,
            newExpiresAt: expiresAt,
        },
        tx = db,
    ) => {
        const newToken = await tx.orm.cronks_core.RefreshToken.create({
            userId,
            familyId,
            tokenHash,
            userAgent,
            ipAddress,
            expiresAt,
        });

        const now = new Date();

        const oldToken = await tx.orm.cronks_core.RefreshToken.where({
            id: oldTokenId,
            revokedAt: null,
        })
            .where((token) => token.expiresAt.gt(now))
            .update({
                revokedAt: now,
                replacedById: newToken.id,
            });

        if (!oldToken) {
            throw new Error("REFRESH_TOKEN_ALREADY_USED");
        }

        return newToken;
    },

    //
    revokeRefreshToken: async (tokenId, tx = db) => {
        return await tx.orm.cronks_core.RefreshToken.where({
            id: tokenId,
            revokedAt: null,
        }).update({
            revokedAt: new Date(),
        });
    },

    //
    revokeTokenFamily: async (familyId, tx = db) => {
        return await tx.orm.cronks_core.RefreshToken.where({
            familyId,
            revokedAt: null,
        }).updateAll({
            revokedAt: new Date(),
        });
    },

    //
    revokeAllUserTokens: async (userId, tx = db) => {
        return await tx.orm.cronks_core.RefreshToken.where({
            userId,
            revokedAt: null,
        }).updateAll({
            revokedAt: new Date(),
        });
    },

    getMe: async (userId, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({ id: userId })
            .select(
                "id",
                "username",
                "email",
                "emailVerifiedAt",
                "role",
                "status",
                "fullName",
                "phone",
                "lastLoginAt",
                "createdAt",
            )
            .first();
    },

    createManagedUser: async (
        { username, email, passwordHash, fullName, phone, role },
        tx = db,
    ) => {
        return await tx.orm.cronks_core.User.create({
            username,
            email,
            passwordHash,
            fullName,
            phone,
            role,
            status: "active",
        });
    },

    revokeAllPasswordResetTokens: async (userId, tx = db) => {
        return await tx.orm.cronks_core.PasswordResetToken.where({
            userId,
            usedAt: null,
        }).updateAll({
            usedAt: new Date(),
        });
    },

    createPasswordResetToken: async (
        { userId, tokenHash, expiresAt },
        tx = db,
    ) => {
        return await tx.orm.cronks_core.PasswordResetToken.create({
            userId,
            tokenHash,
            expiresAt,
        });
    },

    findPasswordResetToken: async (tokenHash, tx = db) => {
        return await tx.orm.cronks_core.PasswordResetToken.whereUnique({
            tokenHash,
        }).first();
    },

    consumePasswordResetToken: async (tokenId, tx = db) => {
        const now = new Date();
        return await tx.orm.cronks_core.PasswordResetToken.where({
            id: tokenId,
            usedAt: null,
        }).update({
            usedAt: now,
        });
    },

    updateUserPassword: async (userId, passwordHash, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({ id: userId }).update(
            {
                passwordHash,
                failedLoginAttempts: 0,
                lockedUntil: null,
                updatedAt: new Date(),
            },
        );
    },

    updateUserProfile: async (userId, data, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({ id: userId }).update(
            {
                ...data,
                updatedAt: new Date(),
            },
        );
    },

    findGoogleIdentity: async (providerUserId, tx = db) => {
        return await tx.orm.cronks_core.UserIdentity.whereUnique({
            provider: AUTH_PROVIDER.google,
            providerUserId,
        }).first();
    },

    createGoogleUser: async ({ username, email, fullName }, tx = db) => {
        return await tx.orm.cronks_core.User.create({
            username,
            email,
            fullName,
            emailVerifiedAt: new Date(),
            passwordHash: null,
            role: "player",
            status: "active",
        });
    },

    createGoogleIdentity: async (
        { userId, providerUserId, email },
        tx = db,
    ) => {
        return await tx.orm.cronks_core.UserIdentity.create({
            userId,
            provider: AUTH_PROVIDER.google,
            providerUserId,
            email,
            lastLoginAt: new Date(),
        });
    },

    updateGoogleIdentityLogin: async ({ providerUserId, email }, tx = db) => {
        return await tx.orm.cronks_core.UserIdentity.whereUnique({
            provider: AUTH_PROVIDER.google,
            providerUserId,
        }).update({
            email,
            lastLoginAt: new Date(),
        });
    },

    activateGoogleLinkedUser: async (userId, { fullName }, tx = db) => {
        return await tx.orm.cronks_core.User.whereUnique({ id: userId }).update(
            {
                status: "active",
                emailVerifiedAt: new Date(),
                passwordHash: null,
                fullName,
            },
        );
    },
};

export default AuthRepository;
