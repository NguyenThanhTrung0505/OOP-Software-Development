import { Router } from "express";
import InventoryController from "../controllers/inventory.controller";

const inventoryRouter = Router();

inventoryRouter.get("/", InventoryController.getAllInventories);
inventoryRouter.get("/history", InventoryController.getInventoryHistory);
export default inventoryRouter;
