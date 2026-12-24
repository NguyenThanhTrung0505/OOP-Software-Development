import { db } from "../prisma/db";

const InventoryRepository = {
    getAllInventories: async (userId) => {
        return db.orm.cronks_core.PlayerInventory.where({ userId })
            .where((p) => p.quantity.gt(0))
            .include("crop", (c) =>
                c.select(
                    "id",
                    "code",
                    "name",
                    "iconUrl",
                    "seedPrice",
                    "baseSellPrice",
                ),
            )
            .orderBy(
                (p) => p.cropId.asc(),
                (p) => p.kind.asc(),
            )
            .all();
    },

    getInventoryHistory: async (userId, page = 1, limit = 10) => {
        return db.orm.cronks_core.InventoryLedger.where({ userId })
            .include("crop", (c) =>
                c.select(
                    "id",
                    "code",
                    "name",
                    "iconUrl",
                    "seedPrice",
                    "baseSellPrice",
                ),
            )
            .orderBy((p) => p.createdAt.desc())
            .limit(limit)
            .offset((page - 1) * limit)
            .all();
    },
};

export default InventoryRepository;
