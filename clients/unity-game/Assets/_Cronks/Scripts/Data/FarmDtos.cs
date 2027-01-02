using System;
using System.Collections.Generic;

namespace Cronks.Data
{
    /// <summary>
    /// Cấu hình giống cây (chỉ dùng đọc từ BE / Mock catalog, không hard-code logic ở Prefab).
    /// </summary>
    [Serializable]
    public class CropCatalogItemDto
    {
        public int crop_id;
        public string display_name;
        public int unlock_level;
        public int growth_minutes;
        public int water_interval_min;
        public int yield_min;
        public int yield_max;
    }

    /// <summary>
    /// Contract §9: Dữ liệu cảm biến IoT thật - bắt buộc tách đủ 4 trường:
    /// value, unit, measured_at (ISO 8601 UTC), availability (live/stale/no_data).
    /// </summary>
    [Serializable]
    public class SensorReadingDto
    {
        public SensorMetric metric;
        public bool has_value;           // false khi availability == NoData (không điền 0 giả)
        public double value;
        public string unit;              // C, %, lux, pH, mS/cm
        public string measured_at;       // ISO 8601 UTC, ví dụ: "2026-12-30T14:00:00Z"
        public DataAvailability availability;
        public AlertLevel alert_level;   // None / Warn / Critical
        public bool alert_unknown;       // true khi nguồn dữ liệu không đánh giá ngưỡng (OSD-18)
        public bool simulated;           // Số đo từ thiết bị giả lập, UI phải gắn nhãn (OSD-18)
    }

    /// <summary>
    /// Thông tin ô đất thật trả về từ GET /iot/plots/{physical_plot_id}/latest (DEC-20261216-04).
    /// </summary>
    [Serializable]
    public class PhysicalPlotInfoDto
    {
        public string physical_plot_id;  // UUID của ô thật
        public string plot_name;
        public int? active_batch_crop_id; // null nếu không có batch đang growing
        public string image_url;         // nullable theo Contract §14
        public string image_updated_at;  // ISO 8601 UTC, độc lập với measured_at của sensor
        public List<SensorReadingDto> readings = new List<SensorReadingDto>();
    }

    /// <summary>OSD-18: ô thật mà người chơi có thể kết nối.</summary>
    [Serializable]
    public class LinkablePlotDto
    {
        public string physical_plot_id;
        public string name;
    }

    /// <summary>
    /// Trạng thái một ô đất ảo (virtual_plots). Tách rõ slot_index (vị trí hiển thị) và virtual_plot_id (ID nghiệp vụ).
    /// </summary>
    [Serializable]
    public class VirtualPlotDto
    {
        public string virtual_plot_id;   // UUID nghiệp vụ từ BE
        public int slot_index;           // Vị trí hiển thị trên lưới (0..23 cho prototype 4x6)
        public VirtualPlotStatus status;

        public int? crop_id;
        public string crop_name;
        public int stage_no;             // BE quyết định theo start_pct
        public float progress_pct;       // 0..100
        public int health;               // 0..100
        public int water_level;          // 0..100 (nước ảo, tách biệt soil_moisture thật)

        public string planted_at;        // ISO 8601 UTC
        public string last_watered_at;   // ISO 8601 UTC
        public string harvest_ready_at;  // ISO 8601 UTC
        public int delay_minutes;        // Tổng delay tích lũy (<= growth_minutes theo GD-02)

        public string physical_plot_id;  // null = chế độ thường; khác null = chế độ liên kết IoT
    }

    /// <summary>
    /// Payload gửi ý định hành động lên POST /game/actions (Client chỉ gửi intent, không gửi coin/yield).
    /// </summary>
    [Serializable]
    public class FarmActionRequestDto
    {
        public string virtual_plot_id;
        public FarmActionType action_type;
        public int? crop_id;             // Chỉ dùng khi action_type == Plant
    }

    /// <summary>
    /// Kết quả phản hồi từ BE (hoặc Mock) sau khi thực thi hành động nông trại.
    /// </summary>
    [Serializable]
    public class FarmActionResultDto
    {
        public bool success;
        public string error_code;        // Khớp CronksErrorCodes khi success == false
        public string error_message;
        public bool is_replayed;         // true nếu trả về từ cache trùng Idempotency-Key

        public VirtualPlotDto updated_plot;
        public int yield_quantity;       // > 0 khi harvest thành công (số nguyên)
        public int remaining_seed_count;
        public int total_produce_count;
    }
}
