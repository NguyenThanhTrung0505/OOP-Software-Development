using System;
using System.Collections.Generic;
using System.Globalization;
using Cronks.Data;
using Cronks.Network;
using UnityEngine;

namespace Cronks.Services
{
    /// <summary>OSD-18: đổi dữ liệu API sang DTO mà gameplay và UI đang dùng.</summary>
    public static class GameApiMapper
    {
        public static VirtualPlotDto ToPlot(GamePlotData src, DateTime utcNow)
        {
            VirtualPlotStatus status = ParseStatus(src.status);
            bool hasCrop = status != VirtualPlotStatus.Empty && src.cropId > 0;

            var dto = new VirtualPlotDto
            {
                virtual_plot_id = src.id,
                slot_index = src.slotIndex,
                status = status,
                crop_id = hasCrop ? src.cropId : (int?)null,
                crop_name = hasCrop && src.crop != null ? src.crop.name : string.Empty,
                health = ParsePercent(src.health),
                water_level = ParsePercent(src.waterLevel),
                planted_at = NullIfEmpty(src.plantedAt),
                last_watered_at = NullIfEmpty(src.lastWateredAt),
                harvest_ready_at = NullIfEmpty(src.harvestReadyAt),
                delay_minutes = src.delayMinutes,
                physical_plot_id = NullIfEmpty(src.physicalPlotId)
            };

            if (status == VirtualPlotStatus.Empty)
                return dto;

            // Core chỉ đổi growing sang harvestable ngay lúc thu hoạch và chưa cập
            // nhật stageNo, nên client suy ra từ plantedAt và harvestReadyAt.
            // Máy chủ vẫn là nơi quyết định khi người chơi bấm thu hoạch.
            dto.progress_pct = Progress(src.plantedAt, src.harvestReadyAt, utcNow);
            if (status == VirtualPlotStatus.Growing && dto.progress_pct >= 100f)
                dto.status = VirtualPlotStatus.Harvestable;
            if (dto.status == VirtualPlotStatus.Harvestable)
                dto.progress_pct = 100f;

            dto.stage_no = Mathf.Max(src.stageNo, StageOf(dto.progress_pct));
            return dto;
        }

        public static PhysicalPlotInfoDto ToPhysicalPlot(string physicalPlotId, PlotLatestData src)
        {
            var dto = new PhysicalPlotInfoDto
            {
                physical_plot_id = physicalPlotId,
                // API latest không trả tên ô thật.
                plot_name = "#" + physicalPlotId.Substring(0, Math.Min(8, physicalPlotId.Length)),
                image_url = NullIfEmpty(src.imageUrl),
                image_updated_at = NullIfEmpty(src.imageUpdatedAt)
            };

            foreach (PlotReadingData r in src.readings ?? new List<PlotReadingData>())
            {
                // Bỏ qua metric mới mà bản client này chưa biết.
                if (!TryParseMetric(r.metric, out SensorMetric metric))
                    continue;

                DataAvailability availability = ParseAvailability(r.availability);
                bool hasValue = availability != DataAvailability.NoData;
                dto.readings.Add(new SensorReadingDto
                {
                    metric = metric,
                    has_value = hasValue,
                    value = hasValue ? r.value : 0,
                    unit = NullIfEmpty(r.unit),
                    measured_at = hasValue ? NullIfEmpty(r.measuredAt) : null,
                    availability = availability,
                    alert_level = ParseAlert(r.alertLevel),
                    alert_unknown = string.IsNullOrEmpty(r.alertLevel),
                    simulated = r.simulated
                });
            }

            return dto;
        }

        /// <summary>Bản sao có mọi số đo live chuyển thành stale, dùng khi mất kết nối.</summary>
        public static PhysicalPlotInfoDto AsStale(PhysicalPlotInfoDto src)
        {
            var copy = new PhysicalPlotInfoDto
            {
                physical_plot_id = src.physical_plot_id,
                plot_name = src.plot_name,
                active_batch_crop_id = src.active_batch_crop_id,
                image_url = src.image_url,
                image_updated_at = src.image_updated_at
            };
            foreach (SensorReadingDto r in src.readings)
            {
                copy.readings.Add(new SensorReadingDto
                {
                    metric = r.metric,
                    has_value = r.has_value,
                    value = r.value,
                    unit = r.unit,
                    measured_at = r.measured_at,
                    availability = r.has_value ? DataAvailability.Stale : DataAvailability.NoData,
                    // Số đo cũ không dùng để cảnh báo (GD-06).
                    alert_level = AlertLevel.None,
                    alert_unknown = true,
                    simulated = r.simulated
                });
            }
            return copy;
        }

        /// <summary>
        /// Core chưa trả error.code nên phải suy ra từ mã HTTP và loại hành động.
        /// </summary>
        public static string ToErrorCode(ApiException e, FarmActionType action)
        {
            if (e.IsNetworkError) return CronksErrorCodes.NetworkError;
            if (e.StatusCode >= 500) return CronksErrorCodes.ServerError;

            switch (e.StatusCode)
            {
                case 401: return CronksErrorCodes.AuthInvalid;
                case 403: return CronksErrorCodes.Forbidden;
                case 409: return CronksErrorCodes.ConflictVersion;
                case 429: return CronksErrorCodes.LimitExceeded;
            }

            if (e.Message.Contains("lô trồng thật")) return CronksErrorCodes.BatchCropMismatch;
            if (e.Message.Contains("hạt giống")) return CronksErrorCodes.NotEnoughItem;
            if (e.Message.Contains("Ô đất") || action == FarmActionType.Harvest)
                return CronksErrorCodes.PlotNotReady;
            return CronksErrorCodes.ValidationError;
        }

        public static bool TryParseUtc(string iso, out DateTime utc) =>
            DateTime.TryParse(
                iso,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal,
                out utc);

        private static float Progress(string plantedAt, string readyAt, DateTime utcNow)
        {
            if (!TryParseUtc(plantedAt, out DateTime planted) ||
                !TryParseUtc(readyAt, out DateTime ready))
                return 0f;
            if (utcNow >= ready)
                return 100f;

            double total = (ready - planted).TotalSeconds;
            return total <= 0
                ? 0f
                : Mathf.Clamp((float)((utcNow - planted).TotalSeconds / total * 100.0), 0f, 99.9f);
        }

        // Mốc start_pct của crop_growth_stages, vì /game/state không kèm giai đoạn.
        private static int StageOf(float progress)
        {
            if (progress >= 100f) return 4;
            if (progress >= 60f) return 3;
            return progress >= 25f ? 2 : 1;
        }

        private static int ParsePercent(string value) =>
            float.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out float number)
                ? Mathf.Clamp(Mathf.RoundToInt(number), 0, 100)
                : 0;

        private static string NullIfEmpty(string value) =>
            string.IsNullOrEmpty(value) ? null : value;

        private static VirtualPlotStatus ParseStatus(string value)
        {
            switch (value)
            {
                case "growing": return VirtualPlotStatus.Growing;
                case "harvestable": return VirtualPlotStatus.Harvestable;
                case "withered": return VirtualPlotStatus.Withered;
                default: return VirtualPlotStatus.Empty;
            }
        }

        private static AlertLevel ParseAlert(string value)
        {
            switch (value)
            {
                case "warn": return AlertLevel.Warn;
                case "critical": return AlertLevel.Critical;
                default: return AlertLevel.None;
            }
        }

        private static DataAvailability ParseAvailability(string value)
        {
            switch (value)
            {
                case "live": return DataAvailability.Live;
                case "stale": return DataAvailability.Stale;
                default: return DataAvailability.NoData;
            }
        }

        private static bool TryParseMetric(string value, out SensorMetric metric)
        {
            foreach (SensorMetric candidate in Enum.GetValues(typeof(SensorMetric)))
            {
                if (candidate.ToApiString() != value) continue;
                metric = candidate;
                return true;
            }
            metric = default;
            return false;
        }
    }
}
