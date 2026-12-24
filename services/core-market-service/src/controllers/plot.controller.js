import { responseSuccess } from "../common/helpers/response.helper";
import PlotService from "../services/plot.service";

const PlotController = {
    getAll: async (req, res, next) => {
        try {
            const data = await PlotService.getAll(req.user.id);
            const resData = responseSuccess(
                data,
                "Lấy danh sách ô đất thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    getById: async (req, res, next) => {
        try {
            const data = await PlotService.getById(
                req.user.id,
                req.params.plotId,
            );
            const resData = responseSuccess(
                data,
                "Lấy thông tin ô đất thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },
};

export default PlotController;
