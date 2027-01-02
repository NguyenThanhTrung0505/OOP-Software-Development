import { ConflictError } from "../common/helpers/errors.helper";
import ProgressRepository from "../repositories/progress.repository";

const toSnapshot = ({ version, data, updatedAt }) => ({
    version,
    data,
    updatedAt,
});

const conflict = () =>
    new ConflictError("Tiến trình đã được cập nhật ở nơi khác, hãy tải lại");

const ProgressService = {
    /** Chưa lưu lần nào thì trả version 0, client gửi lại số này ở lần lưu đầu tiên. */
    getProgress: async (userId) => {
        const row = await ProgressRepository.find(userId);
        return row ? toSnapshot(row) : { version: 0, data: {} };
    },

    saveProgress: async (userId, { version, data, clientTime }) => {
        const time = clientTime ? new Date(clientTime) : null;
        const current = await ProgressRepository.find(userId);
        if ((current?.version ?? 0) !== version) throw conflict();

        if (!current) {
            try {
                return toSnapshot(
                    await ProgressRepository.create(userId, data, time),
                );
            } catch (error) {
                // Một request khác vừa tạo bản ghi đầu tiên.
                if (await ProgressRepository.find(userId)) throw conflict();
                throw error;
            }
        }

        // Web và Unity mỗi bên giữ một khoá riêng trong data. Gộp theo khoá cấp một
        // để bên này lưu không xoá phần của bên kia.
        const saved = await ProgressRepository.update(
            userId,
            version,
            { ...current.data, ...data },
            time,
        );
        if (!saved) throw conflict();
        return toSnapshot(saved);
    },
};

export default ProgressService;
