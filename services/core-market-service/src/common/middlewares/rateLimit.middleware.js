import { rateLimit } from "express-rate-limit";
import { TooManyRequestsError } from "../helpers/errors.helper.js";

export const createRateLimit = ({ windowMs, max }) => {
    return rateLimit({
        windowMs,
        limit: max,
        standardHeaders: "draft-8",
        legacyHeaders: false,

        handler: (req, res, next) => {
            throw new TooManyRequestsError();
        },
    });
};
