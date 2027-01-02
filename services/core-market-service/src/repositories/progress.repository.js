import { db } from "../prisma/db";

const ProgressRepository = {
    find: async (userId) => {
        return await db.orm.cronks_core.GameProgress.where({ userId }).first();
    },

    create: async (userId, data, clientTime) => {
        return await db.orm.cronks_core.GameProgress.create({
            userId,
            data,
            clientTime,
        });
    },

    // Điều kiện version nằm trong câu UPDATE nên hai lần ghi cùng lúc chỉ một lần thành công.
    update: async (userId, version, data, clientTime) => {
        return await db.orm.cronks_core.GameProgress.where({
            userId,
            version,
        }).updateFirst({ version: version + 1, data, clientTime });
    },
};

export default ProgressRepository;
