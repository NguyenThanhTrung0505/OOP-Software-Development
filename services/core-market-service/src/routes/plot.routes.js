import { Router } from "express";
import PlotController from "../controllers/plot.controller";
import { validate } from "../common/middlewares/validate.middleware";
import { PlotSchema } from "../common/schemas/plot.schema";

const plotRouter = Router();

plotRouter.get("/", PlotController.getAll);
plotRouter.get("/:plotId", validate(PlotSchema), PlotController.getById);

export default plotRouter;
