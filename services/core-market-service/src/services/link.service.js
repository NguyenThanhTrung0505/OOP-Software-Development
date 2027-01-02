import {
    ForbiddenException,
    NotFoundError,
    UnprocessableError,
} from "../common/helpers/errors.helper";
import LinkRepository from "../repositories/link.repository";

/**
 * Kết nối hoặc ngắt ô ảo với ô thật, theo services/iot-service/docs/plot-mapping.md.
 * Kết quả chỉ phụ thuộc đích đến nên gửi lại cùng yêu cầu luôn an toàn.
 */
const changeLink = async (userId, plotId, physicalPlotId) => {
    const plot = await LinkRepository.findPlot(plotId);
    if (!plot) throw new NotFoundError("Không tìm thấy ô đất");
    if (plot.userId !== userId) throw new ForbiddenException();
    if (plot.physicalPlotId === physicalPlotId) return plot;

    if (physicalPlotId) {
        const physical = await LinkRepository.findPhysicalPlot(physicalPlotId);
        if (!physical) throw new NotFoundError("Không tìm thấy ô thật");
        if (physical.status !== "active" || !physical.allowVirtualLink) {
            throw new UnprocessableError("Ô thật này không cho phép kết nối");
        }
    }

    const updated = await LinkRepository.setPhysicalPlot(
        plotId,
        userId,
        physicalPlotId,
    );
    if (!updated) {
        throw new UnprocessableError("Ô đất phải trống mới đổi được kết nối");
    }
    return updated;
};

const LinkService = {
    link: (userId, plotId, physicalPlotId) =>
        changeLink(userId, plotId, physicalPlotId),
    unlink: (userId, plotId) => changeLink(userId, plotId, null),
};

export default LinkService;
