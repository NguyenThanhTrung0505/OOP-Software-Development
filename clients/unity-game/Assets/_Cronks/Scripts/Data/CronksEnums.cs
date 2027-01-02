using System;

namespace Cronks.Data
{
    /// <summary>
    /// Contract §3.2: vplot_status -> empty, growing, harvestable, withered
    /// </summary>
    public enum VirtualPlotStatus
    {
        Empty,
        Growing,
        Harvestable,
        Withered
    }

    /// <summary>
    /// Contract §3.2: farm_action_type -> plant, water, harvest, clear (MVP không có fertilize)
    /// </summary>
    public enum FarmActionType
    {
        Plant,
        Water,
        Harvest,
        Clear
    }

    /// <summary>
    /// Contract §3.2: sensor_metric -> temperature, humidity, soil_moisture, light, ph, ec
    /// </summary>
    public enum SensorMetric
    {
        Temperature,
        Humidity,
        SoilMoisture,
        Light,
        Ph,
        Ec
    }

    /// <summary>
    /// Contract §3.2: alert_level -> warn, critical (None là trạng thái nội bộ UI khi không có cảnh báo)
    /// </summary>
    public enum AlertLevel
    {
        None,
        Warn,
        Critical
    }

    /// <summary>
    /// Contract §9: availability -> live, stale, no_data
    /// </summary>
    public enum DataAvailability
    {
        Live,
        Stale,
        NoData
    }

    /// <summary>
    /// Contract §6: Mã lỗi chuẩn BE trả về trong error.code + lỗi transport phía client
    /// </summary>
    public static class CronksErrorCodes
    {
        // Standard BE error codes (Contract §6)
        public const string AuthInvalid = "AUTH_INVALID";
        public const string Forbidden = "FORBIDDEN";
        public const string ValidationError = "VALIDATION_ERROR";
        public const string NotEnoughCoin = "NOT_ENOUGH_COIN";
        public const string NotEnoughItem = "NOT_ENOUGH_ITEM";
        public const string PlotNotReady = "PLOT_NOT_READY";
        public const string LevelTooLow = "LEVEL_TOO_LOW";
        public const string OutOfStock = "OUT_OF_STOCK";
        public const string LimitExceeded = "LIMIT_EXCEEDED";
        public const string ConflictVersion = "CONFLICT_VERSION";
        public const string ListingUnavailable = "LISTING_UNAVAILABLE";
        public const string InvalidTransition = "INVALID_TRANSITION";

        // Client/Mock transport & TBD business error codes (chờ đối chiếu OpenAPI)
        public const string NetworkError = "CLIENT_NETWORK_ERROR";
        public const string RequestTimeout = "CLIENT_TIMEOUT";
        public const string ServerError = "SERVER_ERROR";
        public const string BatchCropMismatch = "BATCH_CROP_MISMATCH"; // TBD trong OpenAPI
    }

    /// <summary>
    /// Chuyển đổi 2 chiều giữa C# Enum và chuỗi snake_case chính xác của hợp đồng API.
    /// </summary>
    public static class CronksEnumMapper
    {
        public static string ToApiString(this VirtualPlotStatus status) => status switch
        {
            VirtualPlotStatus.Empty => "empty",
            VirtualPlotStatus.Growing => "growing",
            VirtualPlotStatus.Harvestable => "harvestable",
            VirtualPlotStatus.Withered => "withered",
            _ => throw new ArgumentOutOfRangeException(nameof(status), status, null)
        };

        public static string ToApiString(this FarmActionType action) => action switch
        {
            FarmActionType.Plant => "plant",
            FarmActionType.Water => "water",
            FarmActionType.Harvest => "harvest",
            FarmActionType.Clear => "clear",
            _ => throw new ArgumentOutOfRangeException(nameof(action), action, null)
        };

        public static string ToApiString(this SensorMetric metric) => metric switch
        {
            SensorMetric.Temperature => "temperature",
            SensorMetric.Humidity => "humidity",
            SensorMetric.SoilMoisture => "soil_moisture",
            SensorMetric.Light => "light",
            SensorMetric.Ph => "ph",
            SensorMetric.Ec => "ec",
            _ => throw new ArgumentOutOfRangeException(nameof(metric), metric, null)
        };

        public static string ToApiString(this DataAvailability availability) => availability switch
        {
            DataAvailability.Live => "live",
            DataAvailability.Stale => "stale",
            DataAvailability.NoData => "no_data",
            _ => throw new ArgumentOutOfRangeException(nameof(availability), availability, null)
        };

        public static string ToApiString(this AlertLevel level) => level switch
        {
            AlertLevel.Warn => "warn",
            AlertLevel.Critical => "critical",
            _ => string.Empty
        };
    }
}
