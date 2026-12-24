import PlotRepository from "../repositories/plot.repository";

const PlotService = {
    getAll: async (userId) => {
        return await PlotRepository.getAll(userId);
    },
    getById: async (userId, plotId) => {
        return await PlotRepository.getById(userId, plotId);
    },
};

export default PlotService;
