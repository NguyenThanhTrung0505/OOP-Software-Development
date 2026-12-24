import { db } from "../prisma/db";

const StateRepository = {
    getPlayerProfile: async (userId) => {
        return db.orm.cronks_core.PlayerProfile.where({ userId })
            .select(
                "userId",
                "displayName",
                "avatarKey",
                "level",
                "xp",
                "coins",
                "totalPlaytimeSec",
                "tutorialDone",
            )
            .first();
    },

    getPlayerInventory: async (userId) => {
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
};
export default StateRepository;
