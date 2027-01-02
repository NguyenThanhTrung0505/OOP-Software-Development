import { Router } from "express";
import ActionController from "../controllers/action.controller";
import { validate } from "../common/middlewares/validate.middleware";
import {
    harvestCropSchema,
    plantCropSchema,
} from "../common/schemas/action.schema";

const actionRouter = Router();

actionRouter.post(
    "/plant-crop",
    validate(plantCropSchema),
    ActionController.plantCrop,
);
actionRouter.post(
    "/harvest-crop",
    validate(harvestCropSchema),
    ActionController.harvestCrop,
);
actionRouter.post(
    "/water-crop",
    validate(harvestCropSchema),
    ActionController.waterCrop,
);
actionRouter.post(
    "/clear-crop",
    validate(harvestCropSchema),
    ActionController.clearCrop,
);

export default actionRouter;
