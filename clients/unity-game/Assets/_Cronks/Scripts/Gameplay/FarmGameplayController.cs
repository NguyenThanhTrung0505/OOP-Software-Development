using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Cronks.Data;
using Cronks.Services;
using UnityEngine;

namespace Cronks.Gameplay
{
    /// <summary>
    /// Điều phối hành động nông trại (plant/water/harvest/clear), khóa gửi lặp khi request đang chờ
    /// và đồng bộ kết quả từ IFarmActionService xuống các PlotView & Canvas UI.
    /// </summary>
    public class FarmGameplayController : MonoBehaviour
    {
        [Header("Scene References")]
        [SerializeField] private FarmSceneBinder sceneBinder;
        [SerializeField] private PlotInputController inputController;

        [Header("Dev Debug Harness (Mặc định tắt khi có Canvas UI)")]
        [SerializeField] private bool showDay3DebugHud = false;

        public event Action OnStateChanged;

        public FarmSceneBinder SceneBinder => sceneBinder;
        public PlotInputController InputController => inputController;
        public PlotView SelectedPlot => inputController != null ? inputController.SelectedPlot : null;

        public bool IsRequestPending { get; private set; }
        public bool LastActionFailed { get; private set; }
        public string LastErrorCode { get; private set; }
        public bool IsOffline { get; private set; } // OSD-18: lần đồng bộ nền gần nhất thất bại
        public string LastStatusMessage { get; private set; } = "Chạm một ô đất để xem chi tiết và canh tác.";

        public int PlayerLevel { get; private set; } = 1;
        public int CarrotSeeds => _carrotSeeds;
        public int TomatoSeeds => _tomatoSeeds;
        public int CarrotProduce => _carrotProduce;
        public int TomatoProduce => _tomatoProduce;

        public bool ShowDay3DebugHud
        {
            get => showDay3DebugHud;
            set
            {
                showDay3DebugHud = value;
                NotifyStateChanged();
            }
        }

        private int _carrotSeeds;
        private int _tomatoSeeds;
        private int _carrotProduce;
        private int _tomatoProduce;

        private FarmActionRequestDto _lastRequest;
        private string _lastIdempotencyKey;
        private readonly ActionKeyTracker _actionKeys = new ActionKeyTracker();

        private void Awake()
        {
            if (sceneBinder == null) sceneBinder = GetComponent<FarmSceneBinder>();
            if (inputController == null) inputController = GetComponent<PlotInputController>();
        }

        private void OnEnable()
        {
            if (sceneBinder != null) sceneBinder.OnBound += HandleSceneBound;
            if (inputController != null) inputController.OnPlotSelected += HandlePlotSelected;
        }

        private void OnDisable()
        {
            if (sceneBinder != null) sceneBinder.OnBound -= HandleSceneBound;
            if (inputController != null) inputController.OnPlotSelected -= HandlePlotSelected;
        }

        private async void HandleSceneBound()
        {
            await RefreshInventorySummaryAsync();
            RefreshIotIndicators();
            NotifyStateChanged();
        }

        private void HandlePlotSelected(PlotView plot)
        {
            if (plot == null || plot.CurrentData == null)
            {
                NotifyStateChanged();
                return;
            }

            var d = plot.CurrentData;
            string mode = string.IsNullOrEmpty(d.physical_plot_id) ? "Chế độ Thường" : "IoT-Linked";
            LastActionFailed = false;
            LastErrorCode = null;
            LastStatusMessage = $"Đang chọn Ô #{plot.SlotIndex + 1} ({mode}) — {CronksErrorMapper.ToVietnameseStatus(d.status)}";
            NotifyStateChanged();
        }

        public async Task<PhysicalPlotInfoDto> GetSelectedPlotPhysicalInfoAsync()
        {
            if (sceneBinder == null || !sceneBinder.IsBound || sceneBinder.FarmService == null) return null;
            PlotView selected = SelectedPlot;
            if (selected == null || selected.CurrentData == null) return null;

            string physicalPlotId = selected.CurrentData.physical_plot_id;
            if (string.IsNullOrEmpty(physicalPlotId)) return null;

            // DEC-20261216-04: Truy vấn latest IoT bằng physical_plot_id
            return await sceneBinder.FarmService.GetPhysicalPlotLatestAsync(physicalPlotId);
        }

        public async Task ExecuteSelectedPlotActionAsync(FarmActionType actionType, int? cropId = null)
        {
            if (IsRequestPending)
            {
                LastActionFailed = false;
                LastStatusMessage = "Đang đồng bộ yêu cầu trước, vui lòng chờ...";
                NotifyStateChanged();
                return;
            }

            if (sceneBinder == null || !sceneBinder.IsBound || inputController == null || inputController.SelectedPlot == null)
            {
                LastActionFailed = true;
                LastErrorCode = CronksErrorCodes.ValidationError;
                LastStatusMessage = "Hãy chạm chọn một ô đất trước.";
                NotifyStateChanged();
                return;
            }

            var req = new FarmActionRequestDto
            {
                virtual_plot_id = inputController.SelectedPlot.VirtualPlotId,
                action_type = actionType,
                crop_id = cropId
            };
            string key = _actionKeys.KeyFor(req);

            _lastRequest = req;
            _lastIdempotencyKey = key;

            await SendActionInternalAsync(req, key);
        }

        public async Task ReplayLastActionSameKeyAsync()
        {
            if (IsRequestPending) return;
            if (_lastRequest == null || string.IsNullOrEmpty(_lastIdempotencyKey))
            {
                LastActionFailed = false;
                LastStatusMessage = "Chưa có hành động nào trước đó để test replay.";
                NotifyStateChanged();
                return;
            }

            await SendActionInternalAsync(_lastRequest, _lastIdempotencyKey);
        }

        private async Task SendActionInternalAsync(FarmActionRequestDto req, string idempotencyKey)
        {
            IsRequestPending = true;
            LastActionFailed = false;
            LastErrorCode = null;
            LastStatusMessage = $"Đang đồng bộ ({req.action_type.ToApiString()})...";
            NotifyStateChanged();

            try
            {
                FarmActionResultDto result = await sceneBinder.FarmService.ExecuteActionAsync(req, idempotencyKey);
                _actionKeys.Report(req, idempotencyKey, result);

                if (!result.success)
                {
                    LastActionFailed = true;
                    LastErrorCode = result.error_code;
                    string viMessage = CronksErrorMapper.ToVietnameseError(result.error_code);
                    LastStatusMessage = $"[{result.error_code}] {viMessage}";
                    Debug.LogWarning($"[OSD-15] Action {req.action_type} failed: {result.error_code} - {result.error_message}");
                    return;
                }

                if (result.updated_plot != null)
                {
                    PlotView view = sceneBinder.FindViewByPlotId(result.updated_plot.virtual_plot_id);
                    if (view != null)
                    {
                        view.BindData(result.updated_plot);
                    }
                }

                await RefreshInventorySummaryAsync();
                RefreshIotIndicators();

                string replayTag = result.is_replayed ? " [REPLAYED — cùng Idempotency-Key]" : string.Empty;
                string yieldTag = result.yield_quantity > 0 ? $" (+{result.yield_quantity} nông sản)" : string.Empty;
                LastActionFailed = false;
                LastErrorCode = null;
                LastStatusMessage = $"Thành công: {req.action_type.ToApiString()}{yieldTag}{replayTag}";
                Debug.Log($"[OSD-15] {LastStatusMessage} | Plot={req.virtual_plot_id}");
            }
            finally
            {
                IsRequestPending = false;
                NotifyStateChanged();
            }
        }

        private async Task RefreshInventorySummaryAsync()
        {
            if (sceneBinder == null || sceneBinder.FarmService == null) return;
            PlayerLevel = await sceneBinder.FarmService.GetPlayerLevelAsync();
            _carrotSeeds = await sceneBinder.FarmService.GetSeedCountAsync(1);
            _tomatoSeeds = await sceneBinder.FarmService.GetSeedCountAsync(2);
            _carrotProduce = await sceneBinder.FarmService.GetProduceCountAsync(1);
            _tomatoProduce = await sceneBinder.FarmService.GetProduceCountAsync(2);
        }

        private void RefreshIotIndicators()
        {
            if (sceneBinder == null || !(sceneBinder.FarmService is MockFarmActionService mock)) return;

            foreach (var view in sceneBinder.PlotViews)
            {
                view.UpdateIotIndicator(mock.CurrentMockIotAlert, mock.CurrentMockIotAvailability);
            }
        }

        private void RunMockTicks(int ticks)
        {
            if (sceneBinder == null || !(sceneBinder.FarmService is MockFarmActionService mock)) return;
            List<VirtualPlotDto> updated = mock.AdvanceTicks(ticks);
            sceneBinder.ApplyPlotsToViews(updated);
            RefreshIotIndicators();
            LastActionFailed = false;
            LastErrorCode = null;
            LastStatusMessage = $"Đã chạy +{ticks} tick (mô phỏng {ticks} phút).";
            NotifyStateChanged();
        }

        private void SetMockIot(AlertLevel alert, DataAvailability availability, string label)
        {
            if (sceneBinder == null || !(sceneBinder.FarmService is MockFarmActionService mock)) return;
            mock.SetMockIotCondition(alert, availability);
            RefreshIotIndicators();
            LastActionFailed = false;
            LastErrorCode = null;
            LastStatusMessage = $"IoT vườn thật -> {label}";
            NotifyStateChanged();
        }

        /// <summary>OSD-18: áp dụng tiến trình vừa tải từ máy chủ.</summary>
        public async Task ApplySyncedPlotsAsync(List<VirtualPlotDto> plots)
        {
            IsOffline = false;
            _actionKeys.Reset(); // Đã thấy trạng thái thật, không cần gửi lại yêu cầu cũ.
            sceneBinder.ApplyPlotsToViews(plots);
            await RefreshInventorySummaryAsync();
            NotifyStateChanged();
        }

        /// <summary>OSD-18: báo kết quả đồng bộ nền lên thanh trạng thái.</summary>
        public void ReportSync(string message, bool failed)
        {
            IsOffline = failed;
            if (IsRequestPending) return;
            LastActionFailed = failed;
            LastErrorCode = null;
            LastStatusMessage = message;
            NotifyStateChanged();
        }

        /// <summary>OSD-18: chỉ API thật cho chọn ô thật để kết nối.</summary>
        public bool CanLinkPlots => sceneBinder != null && sceneBinder.FarmService is IPlotLinkService;

        public Task<List<LinkablePlotDto>> GetLinkablePlotsAsync() =>
            ((IPlotLinkService)sceneBinder.FarmService).GetLinkablePlotsAsync();

        /// <summary>OSD-18: nối ô đang chọn với ô thật, null để ngắt.</summary>
        public async Task SetSelectedPlotLinkAsync(string physicalPlotId)
        {
            PlotView selected = SelectedPlot;
            if (IsRequestPending || !CanLinkPlots || selected == null || selected.CurrentData == null) return;

            IsRequestPending = true;
            LastActionFailed = false;
            LastErrorCode = null;
            LastStatusMessage = "Đang đổi kết nối ô thật...";
            NotifyStateChanged();
            try
            {
                FarmActionResultDto result = await ((IPlotLinkService)sceneBinder.FarmService)
                    .SetPlotLinkAsync(selected.VirtualPlotId, physicalPlotId, Guid.NewGuid().ToString());
                if (!result.success)
                {
                    LastActionFailed = true;
                    LastErrorCode = result.error_code;
                    LastStatusMessage = $"[{result.error_code}] {CronksErrorMapper.ToVietnameseError(result.error_code)}";
                    Debug.LogWarning($"[OSD-18] Link failed: {result.error_code} - {result.error_message}");
                    return;
                }

                if (result.updated_plot != null) selected.BindData(result.updated_plot);
                LastStatusMessage = physicalPlotId == null ? "Đã ngắt kết nối ô thật." : "Đã kết nối ô thật.";
                var sync = sceneBinder.GetComponent<FarmRealtimeSync>();
                if (sync != null) sync.RequestIotSync();
            }
            finally
            {
                IsRequestPending = false;
                NotifyStateChanged();
            }
        }

        /// <summary>OSD-71: tên người chơi theo máy chủ, chế độ Mock dùng tên mặc định.</summary>
        public string PlayerName =>
            (sceneBinder != null ? sceneBinder.FarmService as ApiFarmActionService : null)
                ?.PlayerName ?? "Nông dân Cronks";

        /// <summary>OSD-18: tên cây theo máy chủ, chế độ Mock dùng tên mặc định.</summary>
        public string CropName(int cropId, string fallback) =>
            (sceneBinder != null ? sceneBinder.FarmService as ApiFarmActionService : null)
                ?.GetCropName(cropId) ?? fallback;

        /// <summary>OSD-18: vẽ lại UI sau khi có số đo IoT mới.</summary>
        public void RefreshViews() => NotifyStateChanged();

        private void NotifyStateChanged()
        {
            OnStateChanged?.Invoke();
        }

        private void OnGUI()
        {
            if (!showDay3DebugHud || sceneBinder == null || !sceneBinder.IsBound) return;

            const float width = 330f;
            const float height = 390f;
            float y = Mathf.Max(90f, Screen.height - height - 16f);
            GUILayout.BeginArea(new Rect(16f, y, width, height), "Dev Tools — Tick & IoT Simulator", GUI.skin.window);

            PlotView selected = inputController != null ? inputController.SelectedPlot : null;
            VirtualPlotDto d = selected != null ? selected.CurrentData : null;

            GUI.enabled = !IsRequestPending;
            if (GUILayout.Button("Replay Last Key (Test Idempotency)"))
            {
                _ = ReplayLastActionSameKeyAsync();
            }

            GUILayout.Space(6);
            GUILayout.Label("--- Mô phỏng Tick & IoT (Mock) ---");
            if (sceneBinder.FarmService is MockFarmActionService mock)
            {
                GUILayout.Label($"IoT hiện tại: {mock.CurrentMockIotAvailability.ToApiString()} / {mock.CurrentMockIotAlert}");

                GUILayout.BeginHorizontal();
                if (GUILayout.Button("+1 Tick")) RunMockTicks(1);
                if (GUILayout.Button("+10 Ticks")) RunMockTicks(10);
                if (GUILayout.Button("+30 Ticks")) RunMockTicks(30);
                GUILayout.EndHorizontal();

                GUILayout.BeginHorizontal();
                if (GUILayout.Button("IoT OK")) SetMockIot(AlertLevel.None, DataAvailability.Live, "Live OK (+1 HP)");
                if (GUILayout.Button("IoT WARN")) SetMockIot(AlertLevel.Warn, DataAvailability.Live, "Live WARN (-1 HP)");
                if (GUILayout.Button("IoT CRIT")) SetMockIot(AlertLevel.Critical, DataAvailability.Live, "Live CRITICAL (-3 HP + delay)");
                GUILayout.EndHorizontal();

                GUILayout.BeginHorizontal();
                if (GUILayout.Button("IoT STALE")) SetMockIot(AlertLevel.None, DataAvailability.Stale, "STALE (GD-06: bỏ qua IoT)");
                if (GUILayout.Button("IoT NO_DATA")) SetMockIot(AlertLevel.None, DataAvailability.NoData, "NO_DATA (GD-06: bỏ qua IoT)");
                GUILayout.EndHorizontal();

                GUI.enabled = !IsRequestPending && d != null && d.status == VirtualPlotStatus.Growing;
                if (GUILayout.Button("Ép GD-03 (Health=1, còn 1m chín)"))
                {
                    if (mock.ForceNearHarvestLowHealthForTest(d.virtual_plot_id))
                    {
                        sceneBinder.ApplyPlotsToViews(mock.GetPlotsSnapshotSync());
                        LastActionFailed = false;
                        LastStatusMessage = "Đã set Health=1 & còn 1m chín. Bấm '+1 Tick' để kiểm chứng GD-03!";
                        NotifyStateChanged();
                    }
                }
            }

            GUI.enabled = true;
            GUILayout.Space(6);
            GUILayout.Label($"Log: {LastStatusMessage}");
            GUILayout.EndArea();
        }
    }
}
