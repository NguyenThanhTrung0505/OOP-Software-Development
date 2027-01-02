using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Cronks.Data;
using Cronks.Network;
using Cronks.Services;
using UnityEngine;

namespace Cronks.Gameplay
{
    /// <summary>
    /// OSD-18: định kỳ tải lại tiến trình chơi và số đo IoT, rồi hiển thị lên từng ô.
    /// FarmSceneBinder tự gắn component này nên không cần sửa scene.
    /// </summary>
    public class FarmRealtimeSync : MonoBehaviour
    {
        // Gateway giới hạn 120 request/phút nên không đặt chu kỳ quá ngắn.
        [SerializeField, Min(5f)] private float stateIntervalSeconds = 30f;
        [SerializeField, Min(5f)] private float iotIntervalSeconds = 15f;

        private readonly Dictionary<string, PhysicalPlotInfoDto> sensors =
            new Dictionary<string, PhysicalPlotInfoDto>();
        private readonly Dictionary<PlotView, PlotIotLabel> labels =
            new Dictionary<PlotView, PlotIotLabel>();

        private FarmSceneBinder binder;
        private FarmGameplayController controller;
        private float nextStateSync;
        private float nextIotSync;
        private bool stateBusy;
        private bool iotBusy;
        private bool offline;

        private void Awake()
        {
            binder = GetComponent<FarmSceneBinder>();
            controller = GetComponent<FarmGameplayController>();
            if (controller == null)
                controller = FindFirstObjectByType<FarmGameplayController>();
        }

        /// <summary>Đọc IoT ngay ở khung hình sau, dùng khi vừa đổi kết nối ô thật.</summary>
        public void RequestIotSync() => nextIotSync = 0f;

        private void OnEnable()
        {
            if (controller != null) controller.OnStateChanged += Render;
        }

        private void OnDisable()
        {
            if (controller != null) controller.OnStateChanged -= Render;
        }

        private void Update()
        {
            if (!binder.IsBound || controller == null)
                return;

            // Dữ liệu giả lập nằm sẵn trong máy, không cần tải lại tiến trình.
            if (!stateBusy && Time.unscaledTime >= nextStateSync &&
                !(binder.FarmService is MockFarmActionService))
                SyncState();

            if (!iotBusy && Time.unscaledTime >= nextIotSync)
                SyncIot();
        }

        private async void SyncState()
        {
            stateBusy = true;
            try
            {
                List<VirtualPlotDto> plots = await binder.FarmService.GetPlotsAsync();
                if (this == null) return;

                bool recovered = offline;
                offline = false;
                // Đang gửi hành động thì để kết quả của hành động đó cập nhật ô đất.
                if (!controller.IsRequestPending)
                    await controller.ApplySyncedPlotsAsync(plots);
                if (this == null) return;
                if (recovered)
                {
                    nextIotSync = 0f;
                    controller.ReportSync("Đã kết nối lại và đồng bộ tiến trình.", false);
                }
            }
            catch (ApiException e)
            {
                if (this == null) return;
                offline = true;
                controller.ReportSync($"Chưa đồng bộ được tiến trình. {e.Message}", true);
            }
            catch (Exception e)
            {
                Debug.LogException(e);
            }
            finally
            {
                stateBusy = false;
                nextStateSync = Time.unscaledTime + stateIntervalSeconds;
            }
        }

        private async void SyncIot()
        {
            iotBusy = true;
            try
            {
                // Nhiều ô ảo có thể nối cùng một ô thật, chỉ đọc mỗi ô thật một lần.
                List<string> ids = binder.PlotViews
                    .Select(v => v.CurrentData?.physical_plot_id)
                    .Where(id => !string.IsNullOrEmpty(id))
                    .Distinct()
                    .ToList();

                PhysicalPlotInfoDto[] results = await Task.WhenAll(
                    ids.Select(id => binder.FarmService.GetPhysicalPlotLatestAsync(id)));
                if (this == null) return;

                for (int i = 0; i < ids.Count; i++)
                    sensors[ids[i]] = results[i];

                // Cập nhật cả nhãn trên ô lẫn panel chi tiết đang mở.
                controller.RefreshViews();
            }
            catch (Exception e)
            {
                Debug.LogException(e);
            }
            finally
            {
                iotBusy = false;
                // Lúc mới vào game có thể chưa tải được ô nào thì thử lại sớm.
                bool loaded = binder != null && binder.PlotViews.Any(v => v.CurrentData != null);
                nextIotSync = Time.unscaledTime + (loaded ? iotIntervalSeconds : 1f);
            }
        }

        private void Render()
        {
            if (!binder.IsBound) return;

            foreach (PlotView view in binder.PlotViews)
            {
                if (!labels.TryGetValue(view, out PlotIotLabel label))
                    labels[view] = label = PlotIotLabel.Create(view.transform);

                VirtualPlotDto plot = view.CurrentData;
                if (plot == null)
                {
                    // Slot chưa sở hữu: ẩn cây mẫu đặt sẵn trong scene.
                    CropView crop = view.GetComponentInChildren<CropView>(true);
                    if (crop != null) crop.RenderState(VirtualPlotStatus.Empty, 0);
                }

                string physicalId = plot?.physical_plot_id;
                if (string.IsNullOrEmpty(physicalId))
                {
                    label.Hide();
                    continue;
                }

                // Chưa có kết quả lần đầu thì chờ, không vội báo thiếu số đo.
                if (!sensors.TryGetValue(physicalId, out PhysicalPlotInfoDto info))
                    continue;

                label.Show(info);
                List<SensorReadingDto> readings = info?.readings ?? new List<SensorReadingDto>();
                view.UpdateIotIndicator(
                    readings.Count == 0 ? AlertLevel.None : readings.Max(r => r.alert_level),
                    PlotIotLabel.Overall(readings));
            }
        }
    }
}
