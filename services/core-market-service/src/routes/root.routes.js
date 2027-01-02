import { Router } from "express";
import plotRouter from "./plot.routes";
import { authorizeRoles } from "../common/middlewares/authorize.middleware";
import { USER_ROLE } from "../common/constant/app.constant";
import { getUserHelper } from "../common/helpers/getUser.helper";
import actionRouter from "./action.routes";
import inventoryRouter from "./inventory.routes";
import progressRouter from "./progress.routes";
import stateRouter from "./state.routes";

const rootRouter = Router();

rootRouter.use(getUserHelper());
// market
// rootRouter.use("/market/listings", listingRouter);
// rootRouter.use("/market/trades", tradeRouter);
// rootRouter.use("/market/prices", priceRouter);
// rootRouter.use("/market/redemptions", redemptionRouter);

// game
rootRouter.use(authorizeRoles(USER_ROLE.p));
rootRouter.use("/game/state", stateRouter);
rootRouter.use("/game/progress", progressRouter);
rootRouter.use("/game/plots", plotRouter);
rootRouter.use("/game/actions", actionRouter);
rootRouter.use("/game/inventory", inventoryRouter);
// rootRouter.use("/game/quests", questRouter);
// rootRouter.use("/game/wallet", walletRouter);
// rootRouter.use("/game/catalog", catalogRouter);

export default rootRouter;
