import crypto from "crypto";
import bcrypt from "bcryptjs";
import {
    BCRYPT_ROUNDS,
    OTP_EXPIRES_IN,
    OTP_LENGTH,
} from "../constant/app.constant";
import ms from "ms";

export const generateOtp = () => {
    const otp = crypto
        .randomInt(0, 1000000)
        .toString()
        .padStart(OTP_LENGTH, "0");

    return otp;
};

export const hashOtp = async (otp) => {
    return await bcrypt.hash(otp, BCRYPT_ROUNDS);
};

export const verifyOtp = async (otp, otpHash) => {
    return await bcrypt.compare(otp, otpHash);
};

export const getOtpExpiry = () => {
    return new Date(Date.now() + ms(OTP_EXPIRES_IN));
};
