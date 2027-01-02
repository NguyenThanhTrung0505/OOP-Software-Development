using System.Collections.Generic;
using Cronks.Data;
using Cronks.Gameplay;
using Cronks.Network;
using UnityEngine;
using UnityEngine.UI;

namespace Cronks.UI
{
    /// <summary>
    /// OSD-18: hàng nút trong khối IoT. Ô chưa nối thì chọn ô thật rồi kết nối,
    /// ô đã nối thì ngắt. Máy chủ chỉ cho đổi khi ô ảo đang trống.
    /// </summary>
    public class PlotLinkRowUI : MonoBehaviour
    {
        private FarmGameplayController controller;
        private Button previous;
        private Button next;
        private Button apply;
        private List<LinkablePlotDto> options;
        private int index;
        private bool loading;
        private bool loadFailed;
        private VirtualPlotDto plot;

        public static PlotLinkRowUI Create(Transform parent, FarmGameplayController controller)
        {
            RectTransform root = CronksUiFactory.CreatePanel("PlotLinkRow", parent, Color.clear, false);
            root.gameObject.AddComponent<LayoutElement>().preferredHeight = 44f;
            var layout = root.gameObject.AddComponent<HorizontalLayoutGroup>();
            layout.spacing = 8f;
            layout.childControlWidth = true;
            layout.childControlHeight = true;
            layout.childForceExpandWidth = false;

            var row = root.gameObject.AddComponent<PlotLinkRowUI>();
            row.controller = controller;
            var blue = new Color(0.16f, 0.45f, 0.72f, 1f);
            row.previous = row.Arrow("PreviousPlotBtn", "<", -1, blue);
            row.apply = CronksUiFactory.CreateButton("LinkPlotBtn", root, "", blue, Color.white, 16, 42f, row.Apply);
            row.next = row.Arrow("NextPlotBtn", ">", 1, blue);
            return row;
        }

        private Button Arrow(string name, string label, int step, Color color)
        {
            Button button = CronksUiFactory.CreateButton(name, transform, label, color, Color.white, 18, 42f, () =>
            {
                index = (index + step + options.Count) % options.Count;
                Render();
            });
            var layout = button.GetComponent<LayoutElement>();
            layout.flexibleWidth = 0f;
            layout.preferredWidth = 44f;
            return button;
        }

        public void Show(VirtualPlotDto selected)
        {
            gameObject.SetActive(controller.CanLinkPlots);
            if (!controller.CanLinkPlots) return;
            if (plot?.virtual_plot_id != selected.virtual_plot_id) loadFailed = false;
            plot = selected;
            if (string.IsNullOrEmpty(plot.physical_plot_id) && options == null && !loading && !loadFailed)
                LoadOptions();
            Render();
        }

        private async void LoadOptions()
        {
            loading = true;
            try
            {
                options = await controller.GetLinkablePlotsAsync();
            }
            catch (ApiException e)
            {
                loadFailed = true;
                Debug.LogWarning($"[OSD-18] Không tải được danh sách ô thật: {e.Message}");
            }
            finally
            {
                loading = false;
            }
            if (this != null) Render();
        }

        private void Render()
        {
            bool linked = !string.IsNullOrEmpty(plot.physical_plot_id);
            bool canChange = plot.status == VirtualPlotStatus.Empty && !controller.IsRequestPending;
            bool hasOptions = options != null && options.Count > 0;

            previous.gameObject.SetActive(!linked && hasOptions && options.Count > 1);
            next.gameObject.SetActive(previous.gameObject.activeSelf);
            apply.interactable = canChange && (linked || hasOptions || loadFailed);

            string label;
            if (plot.status != VirtualPlotStatus.Empty)
                label = linked ? "Ô phải trống mới ngắt được" : "Ô phải trống mới kết nối được";
            else if (linked) label = "Ngắt kết nối ô thật";
            else if (loading) label = "Đang tải danh sách ô thật...";
            else if (loadFailed) label = "Tải lại danh sách ô thật";
            else if (!hasOptions) label = "Chưa có ô thật để kết nối";
            else label = $"Kết nối: {options[index].name}";
            CronksUiFactory.SetButtonLabel(apply, label);
        }

        private void Apply()
        {
            if (!string.IsNullOrEmpty(plot.physical_plot_id))
                _ = controller.SetSelectedPlotLinkAsync(null);
            else if (options == null)
            {
                loadFailed = false;
                LoadOptions();
                Render();
            }
            else
                _ = controller.SetSelectedPlotLinkAsync(options[index].physical_plot_id);
        }
    }
}
