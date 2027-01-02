import { responseSuccess } from "../common/helpers/response.helper";
import ActionService from "../services/action.service";

const ActionController = {
    plantCrop: async (req, res, next) => {
        try {
            const payload = { ...req.body, userId: req.user.id };
            const data = await ActionService.plantCrop(payload);
            const resData = responseSuccess(
                data,
                "Thực hiện hành động thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    harvestCrop: async (req, res, next) => {
        try {
            const payload = {
                ...req.body,
                userId: req.user.id,
                // userId: "10000000-0000-4000-8000-000000000004",
            };
            const data = await ActionService.harvestCrop(payload);
            const resData = responseSuccess(
                data,
                "Thực hiện hành động thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    waterCrop: async (req, res, next) => {
        try {
            const payload = { ...req.body, userId: req.user.id };
            const data = await ActionService.waterCrop(payload);
            const resData = responseSuccess(
                data,
                "Thực hiện hành động thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    clearCrop: async (req, res, next) => {
        try {
            const payload = { ...req.body, userId: req.user.id };
            const data = await ActionService.clearCrop(payload);
            const resData = responseSuccess(
                data,
                "Thực hiện hành động thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },
};

export default ActionController;
