import { responseSuccess } from "../common/helpers/response.helper";
import ProgressService from "../services/progress.service";

const ProgressController = {
    getProgress: async (req, res, next) => {
        try {
            const data = await ProgressService.getProgress(req.user.id);
            const resData = responseSuccess(
                data,
                "Lấy tiến trình thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    saveProgress: async (req, res, next) => {
        try {
            const data = await ProgressService.saveProgress(
                req.user.id,
                req.body,
            );
            const resData = responseSuccess(
                data,
                "Lưu tiến trình thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },
};

export default ProgressController;
