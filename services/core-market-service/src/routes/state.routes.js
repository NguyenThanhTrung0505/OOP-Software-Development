import { Router } from "express";
import StateController from "../controllers/state.controller";

const stateRouter = Router();

stateRouter.get("/", StateController.getState);

export default stateRouter;
