import { responseSuccess } from "../common/helpers/response.helper";
import StateService from "../services/state.service";

const StateController = {
    getState: async (req, res, next) => {
        try {
            const userId = req.user.id;
            const state = await StateService.getState(userId);
            const resData = responseSuccess(
                state,
                "Lấy trạng thái người chơi thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },
};

export default StateController;
