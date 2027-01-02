using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Cronks.Data;
using Cronks.Network;
using UnityEngine;

namespace Cronks.Services
{
    /// <summary>
    /// OSD-18: IFarmActionService gọi API thật. Máy chủ giữ tiến trình chơi, client
    /// chỉ gửi ý định rồi tải lại /game/state.
    /// </summary>
    public class ApiFarmActionService : IFarmActionService, IPlotLinkService
    {
        // Panel chi tiết và vòng đồng bộ cùng đọc một ô thì chỉ gọi API một lần.
        private static readonly TimeSpan SensorCacheTime = TimeSpan.FromSeconds(5);

        private class SensorEntry
        {
            public Task<PhysicalPlotInfoDto> Request;
            public DateTime RequestedAt;
            public PhysicalPlotInfoDto LastGood;
        }

        private readonly ApiClient api;
        private readonly int slotCount;
        private readonly Func<DateTime> utcNow;
        private readonly Dictionary<string, SensorEntry> sensors =
            new Dictionary<string, SensorEntry>();

        private GameStateData state;
        private int lastRequestNo;
        private int stateRequestNo;

        public ApiFarmActionService(ApiClient api, int slotCount, Func<DateTime> utcNow = null)
        {
            this.api = api;
            this.slotCount = slotCount;
            this.utcNow = utcNow ?? (() => DateTime.UtcNow);
        }

        /// <summary>
        /// Trả danh sách theo đúng slot. Slot người chơi chưa sở hữu là null.
        /// </summary>
        public async Task<List<VirtualPlotDto>> GetPlotsAsync()
        {
            await LoadStateAsync();
            DateTime now = utcNow();
            var slots = new VirtualPlotDto[slotCount];
            foreach (GamePlotData plot in state.plots)
            {
                if (plot.slotIndex >= 0 && plot.slotIndex < slotCount)
                    slots[plot.slotIndex] = GameApiMapper.ToPlot(plot, now);
            }
            return slots.ToList();
        }

        public async Task<List<CropCatalogItemDto>> GetCropCatalogAsync()
        {
            var crops = await api.GetAsync<List<CropData>>(ApiEndpoints.Crops);
            return crops.Select(c => new CropCatalogItemDto
            {
                crop_id = c.id,
                display_name = c.name,
                unlock_level = c.unlockLevel,
                growth_minutes = c.growthMinutes,
                water_interval_min = c.waterIntervalMin,
                yield_min = c.yieldMin,
                yield_max = c.yieldMax
            }).ToList();
        }

        // Ba hàm dưới đọc từ lần tải /game/state gần nhất, không gọi thêm API.
        public Task<int> GetPlayerLevelAsync() =>
            Task.FromResult(Mathf.Max(1, state?.profile?.level ?? 1));

        public Task<int> GetSeedCountAsync(int cropId) =>
            Task.FromResult(CountItem("seed", cropId));

        public Task<int> GetProduceCountAsync(int cropId) =>
            Task.FromResult(CountItem("produce", cropId));

        public async Task<FarmActionResultDto> ExecuteActionAsync(
            FarmActionRequestDto request, string idempotencyKey)
        {
            if (request == null || string.IsNullOrEmpty(request.virtual_plot_id) ||
                string.IsNullOrWhiteSpace(idempotencyKey) ||
                (request.action_type == FarmActionType.Plant && !request.crop_id.HasValue))
            {
                return Fail(CronksErrorCodes.ValidationError, "Thiếu dữ liệu hành động.");
            }

            GameActionData done;
            try
            {
                switch (request.action_type)
                {
                    case FarmActionType.Plant:
                        done = await api.PostAsync<GameActionData>(
                            ApiEndpoints.PlantCrop,
                            new PlantCropRequest
                            {
                                plotId = request.virtual_plot_id,
                                cropId = request.crop_id.Value,
                                idempotencyKey = idempotencyKey
                            });
                        break;
                    default:
                        done = await api.PostAsync<GameActionData>(
                            EndpointOf(request.action_type),
                            new PlotActionRequest
                            {
                                plotId = request.virtual_plot_id,
                                idempotencyKey = idempotencyKey
                            });
                        break;
                }
            }
            catch (ApiException e)
            {
                return Fail(GameApiMapper.ToErrorCode(e, request.action_type), e.Message);
            }

            FarmActionResultDto result = await ReloadPlotAsync(request.virtual_plot_id);
            result.yield_quantity = request.action_type == FarmActionType.Harvest ? done.quantity : 0;
            if (result.updated_plot != null && request.crop_id.HasValue)
                result.remaining_seed_count = CountItem("seed", request.crop_id.Value);
            return result;
        }

        public async Task<List<LinkablePlotDto>> GetLinkablePlotsAsync()
        {
            var plots = await api.GetAsync<List<PhysicalPlotData>>(ApiEndpoints.PhysicalPlots);
            return plots.Select(p => new LinkablePlotDto
            {
                physical_plot_id = p.id,
                name = string.IsNullOrEmpty(p.name) ? p.code : p.name
            }).ToList();
        }

        public async Task<FarmActionResultDto> SetPlotLinkAsync(
            string virtualPlotId, string physicalPlotId, string idempotencyKey)
        {
            bool link = !string.IsNullOrEmpty(physicalPlotId);
            try
            {
                await api.SendWithKeyAsync<GamePlotData>(
                    link ? "POST" : "DELETE",
                    ApiEndpoints.PlotLink(virtualPlotId),
                    link ? new LinkPlotRequest { physicalPlotId = physicalPlotId } : null,
                    idempotencyKey);
            }
            catch (ApiException e)
            {
                string code = e.StatusCode == 422
                    ? CronksErrorCodes.PlotNotReady
                    : GameApiMapper.ToErrorCode(e, FarmActionType.Clear);
                return Fail(code, e.Message);
            }
            return await ReloadPlotAsync(virtualPlotId);
        }

        /// <summary>Máy chủ đã lưu xong, tải lại /game/state để lấy ô vừa đổi.</summary>
        private async Task<FarmActionResultDto> ReloadPlotAsync(string virtualPlotId)
        {
            var result = new FarmActionResultDto { success = true };

            try
            {
                await LoadStateAsync();
            }
            catch (ApiException e)
            {
                // Hành động đã được lưu, lần đồng bộ sau sẽ cập nhật giao diện.
                Debug.LogWarning($"[OSD-18] Đã lưu nhưng chưa tải lại được state: {e.Message}");
                return result;
            }

            GamePlotData plot = state.plots.Find(p => p.id == virtualPlotId);
            if (plot != null)
                result.updated_plot = GameApiMapper.ToPlot(plot, utcNow());
            return result;
        }

        /// <summary>
        /// Không ném lỗi: mất kết nối thì trả số đo cũ dạng stale, chưa từng có thì null.
        /// </summary>
        public Task<PhysicalPlotInfoDto> GetPhysicalPlotLatestAsync(string physicalPlotId)
        {
            if (string.IsNullOrEmpty(physicalPlotId))
                return Task.FromResult<PhysicalPlotInfoDto>(null);

            if (!sensors.TryGetValue(physicalPlotId, out SensorEntry entry))
                sensors[physicalPlotId] = entry = new SensorEntry();

            DateTime now = utcNow();
            if (entry.Request == null ||
                (entry.Request.IsCompleted && now - entry.RequestedAt >= SensorCacheTime))
            {
                entry.RequestedAt = now;
                entry.Request = LoadSensorsAsync(physicalPlotId, entry);
            }
            return entry.Request;
        }

        private async Task<PhysicalPlotInfoDto> LoadSensorsAsync(string physicalPlotId, SensorEntry entry)
        {
            try
            {
                var data = await api.GetAsync<PlotLatestData>(ApiEndpoints.PlotSensors(physicalPlotId));
                entry.LastGood = GameApiMapper.ToPhysicalPlot(physicalPlotId, data);
                return entry.LastGood;
            }
            catch (ApiException e)
            {
                Debug.LogWarning($"[OSD-18] Không đọc được IoT của ô {physicalPlotId}: {e.Message}");
                // 403/404: ô không còn liên kết, không giữ số đo cũ.
                if (e.StatusCode == 403 || e.StatusCode == 404)
                    entry.LastGood = null;
                return entry.LastGood == null ? null : GameApiMapper.AsStale(entry.LastGood);
            }
        }

        // Response của request gửi trước mà về sau thì bỏ, để vòng đồng bộ không
        // ghi đè kết quả của hành động vừa thực hiện.
        private async Task LoadStateAsync()
        {
            int requestNo = ++lastRequestNo;
            GameStateData loaded = await api.GetAsync<GameStateData>(ApiEndpoints.GameState);
            if (requestNo < stateRequestNo)
                return;

            loaded.plots ??= new List<GamePlotData>();
            loaded.inventory ??= new List<InventoryItemData>();
            stateRequestNo = requestNo;
            state = loaded;
        }

        /// <summary>OSD-71: tên trong hồ sơ người chơi, null nếu chưa tải được.</summary>
        public string PlayerName
        {
            get
            {
                string name = state?.profile?.displayName;
                return string.IsNullOrWhiteSpace(name) ? null : name;
            }
        }

        /// <summary>Tên cây theo máy chủ, null nếu túi đồ chưa có cây này.</summary>
        public string GetCropName(int cropId)
        {
            string name = state?.inventory.Find(i => i.cropId == cropId)?.crop?.name;
            return string.IsNullOrEmpty(name) ? null : name;
        }

        private static string EndpointOf(FarmActionType action)
        {
            switch (action)
            {
                case FarmActionType.Water: return ApiEndpoints.WaterCrop;
                case FarmActionType.Clear: return ApiEndpoints.ClearCrop;
                case FarmActionType.Harvest: return ApiEndpoints.HarvestCrop;
                default: throw new ArgumentOutOfRangeException(nameof(action), action, null);
            }
        }

        private int CountItem(string kind, int cropId) =>
            state?.inventory.Find(i => i.kind == kind && i.cropId == cropId)?.quantity ?? 0;

        private static FarmActionResultDto Fail(string code, string message) =>
            new FarmActionResultDto { success = false, error_code = code, error_message = message };
    }
}
