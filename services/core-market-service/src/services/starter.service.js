import {
    STARTER_PLOT_COUNT,
    STARTER_SEED_QUANTITY,
} from "../common/constant/app.constant";
import { withTransaction } from "../prisma/withTransaction";
import ActionRepository from "../repositories/action.repository";
import StarterRepository from "../repositories/starter.repository";

const StarterService = {
    /**
     * Tài khoản mới chưa có hồ sơ, ô đất và hạt giống. Tạo ở lần tải game đầu tiên,
     * những lần sau không làm gì.
     */
    ensureStarterFarm: async (userId) => {
        if (
            (await StarterRepository.findProfile(userId)) &&
            (await StarterRepository.findAnyPlot(userId))
        ) {
            return;
        }

        try {
            await withTransaction(async (tx) => {
                if (!(await StarterRepository.findProfile(userId, tx))) {
                    const user = await StarterRepository.findUser(userId, tx);
                    if (!user) return;
                    await StarterRepository.createProfile(
                        userId,
                        (user.fullName || user.username).slice(0, 50),
                        tx,
                    );
                }
                if (await StarterRepository.findAnyPlot(userId, tx)) return;

                for (let slot = 0; slot < STARTER_PLOT_COUNT; slot++) {
                    await StarterRepository.createPlot(userId, slot, tx);
                }
                for (const crop of await StarterRepository.findStarterCrops(tx)) {
                    const owned = await ActionRepository.findPlayerInventory(
                        userId,
                        crop.id,
                        tx,
                    );
                    if (owned) continue;
                    await StarterRepository.createSeeds(
                        userId,
                        crop.id,
                        STARTER_SEED_QUANTITY,
                        tx,
                    );
                    await ActionRepository.createInventoryLedger(
                        userId,
                        "seed",
                        crop.id,
                        STARTER_SEED_QUANTITY,
                        STARTER_SEED_QUANTITY,
                        "admin_adjust",
                        `starter:${crop.id}`,
                        "starter",
                        null,
                        tx,
                    );
                }
            });
        } catch (error) {
            // Hai request đầu tiên đến cùng lúc: request kia đã tạo xong.
            if (!(await StarterRepository.findAnyPlot(userId))) throw error;
        }
    },
};

export default StarterService;
