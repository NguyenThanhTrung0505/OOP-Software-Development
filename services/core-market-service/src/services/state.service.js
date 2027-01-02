import { AppError } from "../common/helpers/errors.helper";
import PlotRepository from "../repositories/plot.repository";
import StateRepository from "../repositories/state.repository";
import StarterService from "./starter.service";

const StateService = {
    getState: async (userId) => {
        await StarterService.ensureStarterFarm(userId);
        const profile = await StateRepository.getPlayerProfile(userId);
        if (!profile) {
            throw new AppError("Không tìm thấy hồ sơ người chơi");
        }
        const plots = await PlotRepository.getAll(userId);
        const inventory = await StateRepository.getPlayerInventory(userId);
        return {
            profile: {
                ...profile,
                xp: profile.xp.toString(),
                coins: profile.coins.toString(),
                totalPlaytimeSec: profile.totalPlaytimeSec.toString(),
            },
            plots,
            inventory,
        };
    },
};

export default StateService;
