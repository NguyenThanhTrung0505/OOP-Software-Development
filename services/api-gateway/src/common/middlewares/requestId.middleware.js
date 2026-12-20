import { randomUUID } from "node:crypto";

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const requestIdMiddleware = (req, res, next) => {
    const incoming = req.get("x-request-id");
    req.id = incoming && UUID_REGEX.test(incoming) ? incoming : randomUUID();
    res.setHeader("X-Request-Id", req.id);
    next();
};
