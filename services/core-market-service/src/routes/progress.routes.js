import { Router } from "express";
import ProgressController from "../controllers/progress.controller";
import { validate } from "../common/middlewares/validate.middleware";
import { saveProgressSchema } from "../common/schemas/progress.schema";

const progressRouter = Router();

progressRouter.get("/", ProgressController.getProgress);
progressRouter.put(
    "/",
    validate(saveProgressSchema),
    ProgressController.saveProgress,
);

export default progressRouter;
