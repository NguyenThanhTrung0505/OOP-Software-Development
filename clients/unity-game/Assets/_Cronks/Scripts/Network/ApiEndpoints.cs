using System;

namespace Cronks.Network
{
    /// <summary>
    /// Danh sách API mà Unity sử dụng, theo contracts/openapi.yaml.
    /// OSD-12 chỉ gọi nhóm Auth. Các nhóm còn lại được chốt đường dẫn
    /// để những task sau dùng chung.
    /// </summary>
    public static class ApiEndpoints
    {
        public const string Login = "/auth/login";
        public const string Refresh = "/auth/refresh";
        public const string Logout = "/auth/logout";
        public const string Me = "/auth/me";

        public const string GameState = "/game/state";
        public const string GamePlots = "/game/plots";
        public const string GameInventory = "/game/inventory";
        public const string GameProgress = "/game/progress";
        public const string PlantCrop = "/game/actions/plant-crop";
        public const string HarvestCrop = "/game/actions/harvest-crop";
        public const string WaterCrop = "/game/actions/water-crop";
        public const string ClearCrop = "/game/actions/clear-crop";

        public const string Crops = "/catalog/crops";
        public const string Quests = "/quests";
        public const string RecommendCrops = "/ai/merchant/recommend-crops";

        public static string GamePlot(string plotId) =>
            $"{GamePlots}/{Uri.EscapeDataString(plotId)}";

        public static string AcceptQuest(int questId) =>
            $"{Quests}/{questId}/accept";

        public static string ClaimQuest(int questId) =>
            $"{Quests}/{questId}/claim";

        public const string PhysicalPlots = "/iot/physical-plots?limit=100";

        public static string PlotLink(string plotId) =>
            $"{GamePlot(plotId)}/link-iot";

        /// <param name="physicalPlotId">ID của ô đất thật, không phải ô ảo.</param>
        public static string PlotSensors(string physicalPlotId) =>
            $"/iot/plots/{Uri.EscapeDataString(physicalPlotId)}/latest";
    }
}
