import { Router } from "express";
import PlotController from "../controllers/plot.controller";
import { validate } from "../common/middlewares/validate.middleware";
import {
    linkPlotSchema,
    PlotSchema,
    unlinkPlotSchema,
} from "../common/schemas/plot.schema";

const plotRouter = Router();

plotRouter.get("/", PlotController.getAll);
plotRouter.get("/:plotId", validate(PlotSchema), PlotController.getById);
plotRouter.post(
    "/:plotId/link-iot",
    validate(linkPlotSchema),
    PlotController.linkIot,
);
plotRouter.delete(
    "/:plotId/link-iot",
    validate(unlinkPlotSchema),
    PlotController.unlinkIot,
);

export default plotRouter;
