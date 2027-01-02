import { db } from "../prisma/db";

const ActionRepository = {
    farmingAction: async (userId, idempotencyKey, tx = db) => {
        return await tx.orm.cronks_core.FarmingAction.whereUnique({
            userId,
            idempotencyKey,
        }).first();
    },

    findVirtualPlot: async (id, userId, status, tx = db) => {
        return await tx.orm.cronks_core.VirtualPlot.where({
            id,
            userId,
            status,
        }).first();
    },

    findCropCatalog: async (id, tx = db) => {
        return await tx.orm.cronks_core.CropCatalog.where({
            id,
            isActive: true,
        }).first();
    },

    findGrowingBatch: async (physicalPlotId, tx = db) => {
        return await tx.orm.cronks_core.CropBatch.where({
            physicalPlotId,
            status: "growing",
        }).first();
    },

    decrementSeed: async (userId, cropId, tx = db) => {
        return await tx.orm.cronks_core.PlayerInventory.where({
            userId,
            cropId,
            kind: "seed",
        })
            .where((p) => p.quantity.gt(0))
            .updateAndCount((p, { fns }) => ({
                quantity: fns.subtract(p.quantity, 1),
            }));
    },

    findPlayerInventory: async (userId, cropId, tx = db) => {
        return await tx.orm.cronks_core.PlayerInventory.where({
            userId,
            cropId,
            kind: "seed",
        }).first();
    },

    updateVirtualPlot: async (
        id,
        cropId,
        status,
        plantedAt,
        stageNo,
        waterLevel,
        health,
        delayMinutes,
        harvestReadyAt,
        tx = db,
    ) => {
        return await tx.orm.cronks_core.VirtualPlot.whereUnique({
            id,
        }).updateFirst({
            cropId,
            status,
            plantedAt,
            stageNo,
            waterLevel,
            health,
            delayMinutes,
            harvestReadyAt,
        });
    },

    createInventoryLedger: async (
        userId,
        kind,
        cropId,
        delta,
        quantityAfter,
        reason,
        idempotencyKey,
        refType,
        refId,
        tx = db,
    ) => {
        return await tx.orm.cronks_core.InventoryLedger.create({
            userId,
            kind,
            cropId,
            delta,
            quantityAfter,
            reason,
            idempotencyKey,
            refType,
            refId,
        });
    },

    createFarmingAction: async (
        userId,
        virtualPlotId,
        action,
        cropId,
        quantity,
        idempotencyKey,
        payload,
        tx = db,
    ) => {
        const now = new Date();
        return await tx.orm.cronks_core.FarmingAction.create({
            userId,
            virtualPlotId,
            action,
            cropId,
            quantity,
            payload,
            idempotencyKey,
            clientTime: now,
        });
    },

    updateHarvestPlot: async (userId, id, tx = db) => {
        const now = new Date();
        return await tx.orm.cronks_core.VirtualPlot.where({
            userId,
            id,
            status: "growing",
        })
            .where((p) => p.harvestReadyAt.lte(now))
            .updateFirst({ status: "harvestable" });
    },

    findPlotAndCrop: async (id, userId, status, tx = db) => {
        return await tx.orm.cronks_core.VirtualPlot.where({
            id,
            userId,
            status,
        })
            .include("crop")
            .first();
    },

    clainmCrop: async (id, userId, status, tx = db) => {
        return await tx.orm.cronks_core.VirtualPlot.where({
            id,
            userId,
            status,
        }).updateFirst({
            status: "empty",
            cropId: null,
            plantedAt: null,
            stageNo: null,
            waterLevel: 0,
            health: 100,
            delayMinutes: 0,
            lastWateredAt: null,
            harvestReadyAt: null,
        });
    },

    updateCropInventory: async (userId, cropId, quantity, tx = db) => {
        // upsert chỉ nhận giá trị thuần nên không cộng dồn được bằng fns.add.
        const updated = await tx.orm.cronks_core.PlayerInventory.where({
            userId,
            cropId,
            kind: "produce",
        }).updateFirst((p, { fns }) => ({
            quantity: fns.add(p.quantity, quantity),
        }));
        if (updated) return updated;
        return await tx.orm.cronks_core.PlayerInventory.create({
            userId,
            kind: "produce",
            cropId,
            quantity,
        });
    },

    waterPlot: async (id, userId, status, tx = db) => {
        return await tx.orm.cronks_core.VirtualPlot.where({
            id,
            userId,
            status,
        }).updateFirst({ waterLevel: 100, lastWateredAt: new Date() });
    },
};

export default ActionRepository;
