import { createProxyMiddleware } from "http-proxy-middleware";
import { PROXY_TIMEOUT_MS } from "../constant/app.constant";

export const createServiceProxy = (target, prefix = "") => {
    return createProxyMiddleware({
        target,
        changeOrigin: true,
        pathRewrite: (path) => `${prefix}${path}`,
        proxyTimeout: PROXY_TIMEOUT_MS,
        timeout: PROXY_TIMEOUT_MS,

        on: {
            proxyReq: (proxyReq, req) => {
                proxyReq.setHeader("x-user-id", req.user.id);
                proxyReq.setHeader("x-user-role", req.user.role);
                proxyReq.setHeader("x-request-id", req.id);
            },

            error: (err, req, res) => {
                console.error("[PROXY ERROR]", err.message);

                if (res.headersSent || res.destroyed) return;

                res.status(502).json({
                    error: {
                        code: "BAD_GATEWAY",
                        message: "Không thể kết nối đến dịch vụ",
                        requestId: req.id,
                    },
                });
            },
        },
    });
};
