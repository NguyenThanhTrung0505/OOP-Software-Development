import { db } from "../prisma/db";

const LinkRepository = {
    findPlot: async (id) => {
        return await db.orm.cronks_core.VirtualPlot.where({ id }).first();
    },

    findPhysicalPlot: async (id) => {
        return await db.orm.cronks_core.PhysicalPlot.where({ id })
            .select("id", "status", "allowVirtualLink")
            .first();
    },

    // Chỉ đổi khi ô còn trống, kể cả lúc người chơi vừa gieo hạt ở request khác.
    setPhysicalPlot: async (id, userId, physicalPlotId) => {
        return await db.orm.cronks_core.VirtualPlot.where({
            id,
            userId,
            status: "empty",
        }).updateFirst({ physicalPlotId });
    },
};

export default LinkRepository;
