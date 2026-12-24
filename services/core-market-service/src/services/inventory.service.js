import InventoryRepository from "../repositories/inventory.repository";

const InventoryService = {
    getAllInventories: async (userId) => {
        return InventoryRepository.getAllInventories(userId);
    },

    getInventoryHistory: async (userId, page = 1, limit = 10) => {
        return InventoryRepository.getInventoryHistory(userId, page, limit);
    },
};
export default InventoryService;
