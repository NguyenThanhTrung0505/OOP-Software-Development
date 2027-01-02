import { randomInt } from "node:crypto";
import { withTransaction } from "../prisma/withTransaction";
import ActionRepository from "../repositories/action.repository";
import { AppError, UnprocessableError } from "../common/helpers/errors.helper";

const ActionService = {
    plantCrop: async ({ userId, plotId, cropId, idempotencyKey }) => {
        const data = await withTransaction(async (tx) => {
            const existing = await ActionRepository.farmingAction(
                userId,
                idempotencyKey,
                tx,
            );
            if (existing) {
                return existing.payload;
            }

            const plot = await ActionRepository.findVirtualPlot(
                plotId,
                userId,
                "empty",
                tx,
            );
            if (!plot) {
                throw new AppError("Ô đất không hợp lệ hoặc chưa trống");
            }

            const crop = await ActionRepository.findCropCatalog(cropId);
            if (!crop) {
                throw new AppError("Loại cây trồng không tồn tại");
            }

            // Ô đã nối ô thật chỉ gieo được giống đang trồng ở đó.
            const batch =
                plot.physicalPlotId &&
                (await ActionRepository.findGrowingBatch(
                    plot.physicalPlotId,
                    tx,
                ));
            if (batch && batch.cropId !== cropId) {
                throw new UnprocessableError(
                    "Giống cây không khớp với lô trồng thật",
                );
            }

            const count = await ActionRepository.decrementSeed(
                userId,
                cropId,
                tx,
            );
            if (count !== 1) {
                throw new AppError("Không đủ hạt giống");
            }

            const inventory = await ActionRepository.findPlayerInventory(
                userId,
                cropId,
                tx,
            );

            const now = new Date();
            const harvestReadyAt = new Date(
                now.getTime() + crop.growthMinutes * 60 * 1000,
            );
            const updatedPlot = await ActionRepository.updateVirtualPlot(
                plotId,
                cropId,
                "growing",
                now,
                1,
                100,
                100,
                0,
                harvestReadyAt,
                tx,
            );

            await ActionRepository.createInventoryLedger(
                userId,
                "seed",
                cropId,
                -1,
                inventory.quantity,
                "plant",
                idempotencyKey,
                "plot",
                String(plotId),
                tx,
            );

            const action = await ActionRepository.createFarmingAction(
                userId,
                plotId,
                "plant",
                cropId,
                1,
                idempotencyKey,
                {
                    harvestReadyAt: harvestReadyAt.toISOString(),
                },
                tx,
            );
            return {
                plot: updatedPlot,
                action,
            };
        });
        return data;
    },

    harvestCrop: async ({ userId, plotId, idempotencyKey }) => {
        return await withTransaction(async (tx) => {
            const existing = await ActionRepository.farmingAction(
                userId,
                idempotencyKey,
                tx,
            );
            if (existing) return existing.payload;

            await ActionRepository.updateHarvestPlot(userId, plotId, tx);

            const plot = await ActionRepository.findPlotAndCrop(
                plotId,
                userId,
                "harvestable",
                tx,
            );
            if (!plot || !plot.crop) {
                throw new AppError("Cây chưa thể thu hoạch");
            }

            const crop = plot.crop;
            const quantity = randomInt(crop.yieldMin, crop.yieldMax + 1);
            const claimed = await ActionRepository.clainmCrop(
                plotId,
                userId,
                "harvestable",
                tx,
            );
            if (!claimed) {
                throw new AppError("Ô đất đã được thu hoạch");
            }

            const inventory = await ActionRepository.updateCropInventory(
                userId,
                crop.id,
                quantity,
                tx,
            );
            // Ghi lịch sử túi đồ
            await ActionRepository.createInventoryLedger(
                userId,
                "produce",
                crop.id,
                quantity,
                inventory.quantity,
                "harvest",
                idempotencyKey,
                "plot",
                String(plotId),
                tx,
            );
            // Ghi lịch sử thu hoạch
            const action = await ActionRepository.createFarmingAction(
                userId,
                plotId,
                "harvest",
                crop.id,
                quantity,
                idempotencyKey,
                {
                    quantity,
                    cropName: crop.name,
                },
                tx,
            );

            return {
                plotId,
                cropId: crop.id,
                quantity,
                inventoryQuantity: inventory.quantity,
                actionId: action.id.toString(),
            };
        });
    },

    waterCrop: async ({ userId, plotId, idempotencyKey }) => {
        return await withTransaction(async (tx) => {
            const existing = await ActionRepository.farmingAction(
                userId,
                idempotencyKey,
                tx,
            );
            if (existing) return existing.payload;

            // Tưới được khi cây đang lớn hoặc đã chín (GD-07).
            const plot =
                (await ActionRepository.waterPlot(
                    plotId,
                    userId,
                    "growing",
                    tx,
                )) ||
                (await ActionRepository.waterPlot(
                    plotId,
                    userId,
                    "harvestable",
                    tx,
                ));
            if (!plot) {
                throw new AppError("Ô đất không có cây để tưới");
            }
            const { cropId } = plot;

            const payload = { plotId, status: plot.status };
            await ActionRepository.createFarmingAction(
                userId,
                plotId,
                "water",
                cropId,
                1,
                idempotencyKey,
                payload,
                tx,
            );
            return payload;
        });
    },

    clearCrop: async ({ userId, plotId, idempotencyKey }) => {
        return await withTransaction(async (tx) => {
            const existing = await ActionRepository.farmingAction(
                userId,
                idempotencyKey,
                tx,
            );
            if (existing) return existing.payload;

            const withered = await ActionRepository.findVirtualPlot(
                plotId,
                userId,
                "withered",
                tx,
            );
            // Giữ liên kết ô thật sau khi dọn (GD-04).
            const plot =
                withered &&
                (await ActionRepository.clainmCrop(
                    plotId,
                    userId,
                    "withered",
                    tx,
                ));
            if (!plot) {
                throw new AppError("Ô đất không có cây héo để dọn");
            }
            const { cropId } = withered;

            const payload = { plotId, status: plot.status };
            await ActionRepository.createFarmingAction(
                userId,
                plotId,
                "clear",
                cropId,
                1,
                idempotencyKey,
                payload,
                tx,
            );
            return payload;
        });
    },
};

export default ActionService;
