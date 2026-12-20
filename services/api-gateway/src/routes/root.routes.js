import { Router } from "express";
import AuthRoutes from "./auth.routes";
import verifyToken from "../common/middlewares/verify.middleware";

const rootRouter = Router();
rootRouter.use("/auth", AuthRoutes);
rootRouter.use(verifyToken);

export default rootRouter;
