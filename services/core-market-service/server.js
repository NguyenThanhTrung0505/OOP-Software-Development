import express from "express";
import { PORT } from "./src/common/constant/app.constant";
import { errorHandler } from "./src/common/helpers/errors.helper";
import rootRouter from "./src/routes/root.routes";

const app = express();

app.use(express.json());
app.set("json replacer", (key, value) =>
    typeof value === "bigint" ? value.toString() : value,
);
app.use("/api/v1", rootRouter);
app.use(errorHandler);

app.listen(PORT, () => {
    console.log(`Server đang chạy tại http://localhost:${PORT}`);
});
