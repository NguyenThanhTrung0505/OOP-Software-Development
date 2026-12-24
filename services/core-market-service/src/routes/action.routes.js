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

export default actionRouter;
