import { db } from "../prisma/db";
const PlotRepository = {
    getAll: async (userId) => {
        return await db.orm.cronks_core.VirtualPlot.where({ userId })
            .include("crop", (c) =>
                c
                    .select(
                        "id",
                        "code",
                        "name",
                        "iconUrl",
                        "growthMinutes",
                        "yieldMin",
                        "yieldMax",
                    )
                    .orderBy((c) => c.growthStages.count().asc()),
            )
            .orderBy((v) => v.slotIndex.asc())
            .all();
    },

    getById: async (userId, plotId) => {
        return await db.orm.cronks_core.VirtualPlot.where({
            userId,
            id: plotId,
        })
            .include("crop", (c) =>
                c
                    .select(
                        "id",
                        "code",
                        "name",
                        "description",
                        "iconUrl",
                        "seedPrice",
                        "baseSellPrice",
                        "growthMinutes",
                        "waterIntervalMin",
                        "yieldMin",
                        "yieldMax",
                    )
                    .orderBy((c) => c.growthStages.count().asc())
                    .include("growthStages", (g) =>
                        g.select(
                            "stageNo",
                            "name",
                            "startPct",
                            "prefabKey",
                            "imageUrl",
                        ),
                    ),
            )
            .orderBy((v) => v.createdAt.desc())
            .first();
    },
};

export default PlotRepository;
