import { Router } from "express";
import express from "express";
import AuthRoutes from "./auth.routes";
import verifyToken from "../common/middlewares/verify.middleware";
import { CORE_SERVICE_URL, IOT_SERVICE_URL } from "../common/constant/app.constant";
import { createServiceProxy } from "../common/middlewares/proxy.middleware";

const rootRouter = Router();

rootRouter.use(
    "/game",
    verifyToken,
    createServiceProxy(CORE_SERVICE_URL, "/api/v1/game"),
);
rootRouter.use(
    "/market",
    verifyToken,
    createServiceProxy(CORE_SERVICE_URL, "/api/v1/market"),
);
rootRouter.use(
    "/iot",
    verifyToken,
    createServiceProxy(IOT_SERVICE_URL, "/api/v1/iot"),
);

rootRouter.use("/auth", express.json(), AuthRoutes);

export default rootRouter;
