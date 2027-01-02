namespace Cronks.Data
{
    /// <summary>
    /// Map mã lỗi chuẩn Contract §6 (error.code) và các enum chuẩn Contract §3.2, §9 sang nhãn tiếng Việt cho UI.
    /// Client luôn quyết định thông báo dựa trên error.code, không dựa vào error.message.
    /// </summary>
    public static class CronksErrorMapper
    {
        public static string ToVietnameseError(string errorCode)
        {
            if (string.IsNullOrEmpty(errorCode))
            {
                return "Đã xảy ra lỗi không xác định.";
            }

            return errorCode switch
            {
                CronksErrorCodes.AuthInvalid => "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
                CronksErrorCodes.Forbidden => "Bạn không có quyền thực hiện thao tác này.",
                CronksErrorCodes.ValidationError => "Dữ liệu thao tác không hợp lệ.",
                CronksErrorCodes.NotEnoughCoin => "Không đủ Coin để thực hiện thao tác này.",
                CronksErrorCodes.NotEnoughItem => "Không đủ hạt giống hoặc nông sản trong kho.",
                CronksErrorCodes.PlotNotReady => "Ô đất hiện chưa ở trạng thái phù hợp cho thao tác này.",
                CronksErrorCodes.LevelTooLow => "Cấp độ nông trại chưa đủ để trồng giống cây này.",
                CronksErrorCodes.OutOfStock => "Sản phẩm hiện đã hết hàng khả dụng.",
                CronksErrorCodes.LimitExceeded => "Đã vượt quá giới hạn cho phép.",
                CronksErrorCodes.ConflictVersion => "Dữ liệu tiến trình đã thay đổi. Vui lòng đồng bộ lại.",
                CronksErrorCodes.ListingUnavailable => "Đơn giao dịch này đã bán, bị hủy hoặc hết hạn.",
                CronksErrorCodes.InvalidTransition => "Chuyển trạng thái không hợp lệ.",
                CronksErrorCodes.NetworkError => "Mất kết nối mạng. Thao tác chưa được xác nhận — có thể thử lại cùng khóa.",
                CronksErrorCodes.RequestTimeout => "Quá thời gian phản hồi. Bạn có thể thử lại cùng thao tác.",
                CronksErrorCodes.ServerError => "Máy chủ đang gặp sự cố. Vui lòng thử lại sau.",
                CronksErrorCodes.BatchCropMismatch => "Giống cây không khớp với lô trồng thật đang hoạt động trên ô IoT này.",
                _ => $"Thao tác thất bại (mã lỗi: {errorCode})."
            };
        }

        public static string ToVietnameseStatus(VirtualPlotStatus status) => status switch
        {
            VirtualPlotStatus.Empty => "Đất trống (empty)",
            VirtualPlotStatus.Growing => "Đang sinh trưởng (growing)",
            VirtualPlotStatus.Harvestable => "Sẵn sàng thu hoạch (harvestable)",
            VirtualPlotStatus.Withered => "Đã héo (withered)",
            _ => status.ToString()
        };

        public static string ToVietnameseMetric(SensorMetric metric) => metric switch
        {
            SensorMetric.Temperature => "Nhiệt độ không khí",
            SensorMetric.Humidity => "Độ ẩm không khí",
            SensorMetric.SoilMoisture => "Độ ẩm đất (vườn thật)",
            SensorMetric.Light => "Cường độ ánh sáng",
            SensorMetric.Ph => "Độ pH đất",
            SensorMetric.Ec => "Độ dẫn điện (EC)",
            _ => metric.ToString()
        };

        public static string ToVietnameseAvailability(DataAvailability availability) => availability switch
        {
            DataAvailability.Live => "LIVE (Trực tiếp)",
            DataAvailability.Stale => "STALE (Dữ liệu cũ — tạm dừng tác động IoT)",
            DataAvailability.NoData => "NO_DATA (Chưa có dữ liệu)",
            _ => availability.ToString()
        };

        public static string ToVietnameseAlert(AlertLevel level) => level switch
        {
            AlertLevel.None => "Bình thường (OK)",
            AlertLevel.Warn => "Cảnh báo (WARN)",
            AlertLevel.Critical => "Nguy cấp (CRITICAL)",
            _ => string.Empty
        };
    }
}
