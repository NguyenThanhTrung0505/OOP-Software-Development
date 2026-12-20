import express from "express";
import cors from "cors";
import helmet from "helmet";
import { errorHandler } from "./src/common/helpers/errors.helper";
import {
    CORS_ORIGINS,
    GLOBAL_RATE_MAX,
    GLOBAL_TIME,
    PORT,
} from "./src/common/constant/app.constant";
import { requestIdMiddleware } from "./src/common/middlewares/requestId.middleware";
import rootRouter from "./src/routes/root.routes";
import { createRateLimit } from "./src/common/middlewares/rateLimit.middleware";
import morgan from "morgan";
import cookieParser from "cookie-parser";

const app = express();

app.set("trust proxy", 1);
app.use(morgan("dev"));

app.use(helmet());
app.use(cors());

app.use(requestIdMiddleware);

app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));

const limiter = createRateLimit({
    windowMs: GLOBAL_TIME,
    max: GLOBAL_RATE_MAX,
});
app.use("/api/v1", limiter, rootRouter);
app.use(errorHandler);

const port = PORT || 3000;

app.listen(port, () => {
    console.log(`API Gateway listening on port ${port}`);
});
