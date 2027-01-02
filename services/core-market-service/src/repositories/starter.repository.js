import { db } from "../prisma/db";

const StarterRepository = {
    findUser: async (id, tx = db) => {
        return await tx.orm.cronks_core.User.where({ id }).first();
    },

    findProfile: async (userId, tx = db) => {
        return await tx.orm.cronks_core.PlayerProfile.where({ userId }).first();
    },

    findAnyPlot: async (userId, tx = db) => {
        return await tx.orm.cronks_core.VirtualPlot.where({ userId }).first();
    },

    findStarterCrops: async (tx = db) => {
        return await tx.orm.cronks_core.CropCatalog.where({
            isActive: true,
            unlockLevel: 1,
        }).all();
    },

    createProfile: async (userId, displayName, tx = db) => {
        return await tx.orm.cronks_core.PlayerProfile.create({
            userId,
            displayName,
        });
    },

    createPlot: async (userId, slotIndex, tx = db) => {
        return await tx.orm.cronks_core.VirtualPlot.create({
            userId,
            slotIndex,
        });
    },

    createSeeds: async (userId, cropId, quantity, tx = db) => {
        return await tx.orm.cronks_core.PlayerInventory.create({
            userId,
            kind: "seed",
            cropId,
            quantity,
        });
    },
};

export default StarterRepository;
