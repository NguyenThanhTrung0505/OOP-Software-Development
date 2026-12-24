import { paginationValidate } from "../common/helpers/pagination.helper";
import { responseSuccess } from "../common/helpers/response.helper";
import InventoryService from "../services/inventory.service";

const InventoryController = {
    getAllInventories: async (req, res, next) => {
        try {
            const inventories = await InventoryService.getAllInventories(
                req.user.id,
            );
            const resData = responseSuccess(
                inventories,
                "Lấy danh sách vật phẩm thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },

    getInventoryHistory: async (req, res, next) => {
        try {
            const { page, limit } = paginationValidate(req.query);
            const inventories = await InventoryService.getInventoryHistory(
                req.user.id,
                page,
                limit,
            );
            const resData = responseSuccess(
                inventories,
                "Lấy danh sách lịch sử vật phẩm thành công.",
                200,
            );
            res.status(resData.statusCode).json(resData);
        } catch (error) {
            next(error);
        }
    },
};

export default InventoryController;
