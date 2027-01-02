using System.Text;
using Cronks.Data;
using Cronks.Gameplay;
using UnityEngine;
using UnityEngine.UI;

namespace Cronks.UI
{
    /// <summary>
    /// Panel chi tiết ô đất bên phải:
    /// - Khối 1: Trạng thái cây ảo + chỉ bật nút hợp lệ theo vplot_status (khóa khi IsRequestPending).
    /// - Khối 2: Chỉ số IoT vườn thật tách biệt (đủ 4 trường Contract §9: value, unit, measured_at UTC, availability).
    /// </summary>
    public class PlotDetailPanelUI : MonoBehaviour
    {
        [SerializeField] private FarmGameplayController gameplayController;

        private GameObject _panelRoot;
        private Text _titleText;
        private Text _modeBadgeText;
        private Image _modeBadgeBg;

        // Khối cây ảo
        private Text _virtualCropInfoText;
        private Text _healthBarLabel;
        private RectTransform _healthFill;
        private Text _waterBarLabel;
        private RectTransform _waterFill;

        // Nút hành động
        private Button _plantCarrotBtn;
        private Button _plantTomatoBtn;
        private Button _waterBtn;
        private Button _harvestBtn;
        private Button _clearBtn;

        // Khối IoT thật
        private Text _iotHeaderText;
        private Text _iotAvailabilityText;
        private Text _iotReadingsText;
        private Image _iotCardBg;
        private PlotLinkRowUI _linkRow;

        private bool _isHiddenByUser;

        private void Awake()
        {
            if (gameplayController == null)
            {
                gameplayController = FindFirstObjectByType<FarmGameplayController>();
            }

            BuildPanel();
            _panelRoot.SetActive(false);
        }

        private void OnEnable()
        {
            if (gameplayController != null)
            {
                gameplayController.OnStateChanged += HandleStateChanged;
                if (gameplayController.InputController != null)
                {
                    gameplayController.InputController.OnPlotSelected += HandlePlotSelected;
                }
            }
        }

        private void OnDisable()
        {
            if (gameplayController != null)
            {
                gameplayController.OnStateChanged -= HandleStateChanged;
                if (gameplayController.InputController != null)
                {
                    gameplayController.InputController.OnPlotSelected -= HandlePlotSelected;
                }
            }
        }

        private void HandlePlotSelected(PlotView _)
        {
            _isHiddenByUser = false;
            RefreshViewAsync();
        }

        private void HandleStateChanged()
        {
            if (!_isHiddenByUser)
            {
                RefreshViewAsync();
            }
        }

        private void BuildPanel()
        {
            RectTransform root = CronksUiFactory.CreatePanel("PlotDetailPanel", transform, new Color(0.09f, 0.11f, 0.14f, 0.95f), true);
            root.anchorMin = new Vector2(1f, 0f);
            root.anchorMax = new Vector2(1f, 1f);
            root.pivot = new Vector2(1f, 0.5f);
            root.offsetMin = new Vector2(-520f, 16f);
            root.offsetMax = new Vector2(-16f, -84f);
            _panelRoot = root.gameObject;

            var vlg = root.gameObject.AddComponent<VerticalLayoutGroup>();
            vlg.padding = new RectOffset(18, 18, 16, 16);
            vlg.spacing = 12f;
            vlg.childAlignment = TextAnchor.UpperCenter;
            vlg.childControlWidth = true;
            vlg.childControlHeight = true;
            vlg.childForceExpandWidth = true;
            vlg.childForceExpandHeight = false;

            // --- Header row ---
            RectTransform headerRow = CronksUiFactory.CreatePanel("HeaderRow", root, Color.clear, false);
            var headerLe = headerRow.gameObject.AddComponent<LayoutElement>();
            headerLe.preferredHeight = 46f;
            var headerHlg = headerRow.gameObject.AddComponent<HorizontalLayoutGroup>();
            headerHlg.spacing = 10f;
            headerHlg.childAlignment = TextAnchor.MiddleLeft;
            headerHlg.childControlWidth = true;
            headerHlg.childControlHeight = true;
            headerHlg.childForceExpandWidth = false;

            _titleText = CronksUiFactory.CreateText("PlotTitle", headerRow, "Ô đất #1", 24, Color.white, FontStyle.Bold);
            _titleText.gameObject.AddComponent<LayoutElement>().flexibleWidth = 1f;

            RectTransform modeBadge = CronksUiFactory.CreatePanel("ModeBadge", headerRow, new Color(0.16f, 0.45f, 0.72f, 1f), false);
            modeBadge.gameObject.AddComponent<LayoutElement>().preferredWidth = 155f;
            _modeBadgeBg = modeBadge.GetComponent<Image>();
            _modeBadgeText = CronksUiFactory.CreateText("ModeText", modeBadge, "IoT-Linked", 17, Color.white, FontStyle.Bold, TextAnchor.MiddleCenter);
            _modeBadgeText.rectTransform.anchorMin = Vector2.zero;
            _modeBadgeText.rectTransform.anchorMax = Vector2.one;
            _modeBadgeText.rectTransform.offsetMin = Vector2.zero;
            _modeBadgeText.rectTransform.offsetMax = Vector2.zero;

            Button closeBtn = CronksUiFactory.CreateButton("CloseBtn", headerRow, "✕", new Color(0.35f, 0.18f, 0.18f, 1f), Color.white, 20, 40f, () =>
            {
                _isHiddenByUser = true;
                _panelRoot.SetActive(false);
            });
            var closeLe = closeBtn.GetComponent<LayoutElement>();
            closeLe.flexibleWidth = 0f;
            closeLe.preferredWidth = 44f;

            // --- KHỐI 1: TRẠNG THÁI CÂY ẢO ---
            RectTransform virtualCard = CronksUiFactory.CreatePanel("VirtualCropCard", root, new Color(0.12f, 0.18f, 0.14f, 1f), true);
            var vCardVlg = virtualCard.gameObject.AddComponent<VerticalLayoutGroup>();
            vCardVlg.padding = new RectOffset(14, 14, 12, 12);
            vCardVlg.spacing = 8f;
            vCardVlg.childControlWidth = true;
            vCardVlg.childControlHeight = true;
            vCardVlg.childForceExpandWidth = true;
            vCardVlg.childForceExpandHeight = false;

            Text vHeader = CronksUiFactory.CreateText("VirtualHeader", virtualCard, "CÂY TRỒNG ẢO (TRONG GAME)", 18, new Color(0.56f, 0.92f, 0.62f), FontStyle.Bold);
            vHeader.gameObject.AddComponent<LayoutElement>().preferredHeight = 26f;

            _virtualCropInfoText = CronksUiFactory.CreateText("VirtualInfo", virtualCard, "", 19, Color.white);
            _virtualCropInfoText.gameObject.AddComponent<LayoutElement>().preferredHeight = 105f;

            (_healthBarLabel, _healthFill) = CreateStatBar(virtualCard, "Sức khỏe (Health): 100/100", new Color(0.24f, 0.72f, 0.34f, 1f));
            (_waterBarLabel, _waterFill) = CreateStatBar(virtualCard, "Nước cây ảo (Water): 100/100", new Color(0.20f, 0.62f, 0.92f, 1f));

            Text waterNote = CronksUiFactory.CreateText("WaterNote", virtualCard, "* Tưới nước chỉ tác động cây ảo, không điều khiển thiết bị vườn thật.", 15, new Color(0.75f, 0.82f, 0.78f), FontStyle.Italic);
            waterNote.gameObject.AddComponent<LayoutElement>().preferredHeight = 24f;

            // --- Hàng nút Gieo hạt ---
            RectTransform plantRow = CronksUiFactory.CreatePanel("PlantRow", virtualCard, Color.clear, false);
            plantRow.gameObject.AddComponent<LayoutElement>().preferredHeight = 46f;
            var plantHlg = plantRow.gameObject.AddComponent<HorizontalLayoutGroup>();
            plantHlg.spacing = 10f;
            plantHlg.childControlWidth = true;
            plantHlg.childControlHeight = true;
            plantHlg.childForceExpandWidth = true;

            _plantCarrotBtn = CronksUiFactory.CreateButton("PlantCarrotBtn", plantRow, "Gieo Cà rốt (Lv1)", new Color(0.22f, 0.56f, 0.28f, 1f), Color.white, 17, 44f, () =>
            {
                _ = gameplayController.ExecuteSelectedPlotActionAsync(FarmActionType.Plant, 1);
            });
            _plantTomatoBtn = CronksUiFactory.CreateButton("PlantTomatoBtn", plantRow, "Gieo Cà chua (Lv2)", new Color(0.72f, 0.32f, 0.20f, 1f), Color.white, 17, 44f, () =>
            {
                _ = gameplayController.ExecuteSelectedPlotActionAsync(FarmActionType.Plant, 2);
            });

            // --- Hàng nút Chăm sóc / Thu hoạch / Dọn ---
            RectTransform actionRow = CronksUiFactory.CreatePanel("ActionRow", virtualCard, Color.clear, false);
            actionRow.gameObject.AddComponent<LayoutElement>().preferredHeight = 46f;
            var actHlg = actionRow.gameObject.AddComponent<HorizontalLayoutGroup>();
            actHlg.spacing = 8f;
            actHlg.childControlWidth = true;
            actHlg.childControlHeight = true;
            actHlg.childForceExpandWidth = true;

            _waterBtn = CronksUiFactory.CreateButton("WaterBtn", actionRow, "Tưới (Water)", new Color(0.16f, 0.50f, 0.78f, 1f), Color.white, 17, 44f, () =>
            {
                _ = gameplayController.ExecuteSelectedPlotActionAsync(FarmActionType.Water);
            });
            _harvestBtn = CronksUiFactory.CreateButton("HarvestBtn", actionRow, "Thu hoạch", new Color(0.80f, 0.58f, 0.12f, 1f), Color.white, 17, 44f, () =>
            {
                _ = gameplayController.ExecuteSelectedPlotActionAsync(FarmActionType.Harvest);
            });
            _clearBtn = CronksUiFactory.CreateButton("ClearBtn", actionRow, "Dọn cây héo", new Color(0.58f, 0.24f, 0.24f, 1f), Color.white, 17, 44f, () =>
            {
                _ = gameplayController.ExecuteSelectedPlotActionAsync(FarmActionType.Clear);
            });

            // --- KHỐI 2: CHỈ SỐ IoT VƯỜN THẬT (TÁCH BIỆT) ---
            RectTransform iotCard = CronksUiFactory.CreatePanel("RealIotCard", root, new Color(0.10f, 0.15f, 0.22f, 1f), true);
            iotCard.gameObject.AddComponent<LayoutElement>().flexibleHeight = 1f;
            _iotCardBg = iotCard.GetComponent<Image>();

            var iotVlg = iotCard.gameObject.AddComponent<VerticalLayoutGroup>();
            iotVlg.padding = new RectOffset(14, 14, 12, 12);
            iotVlg.spacing = 8f;
            iotVlg.childControlWidth = true;
            iotVlg.childControlHeight = true;
            iotVlg.childForceExpandWidth = true;
            iotVlg.childForceExpandHeight = false;

            _iotHeaderText = CronksUiFactory.CreateText("IotHeader", iotCard, "DỮ LIỆU CẢM BIẾN IoT VƯỜN THẬT", 18, new Color(0.48f, 0.80f, 1f), FontStyle.Bold);
            _iotHeaderText.gameObject.AddComponent<LayoutElement>().preferredHeight = 26f;

            _iotAvailabilityText = CronksUiFactory.CreateText("IotAvailability", iotCard, "", 17, new Color(0.95f, 0.90f, 0.55f), FontStyle.Bold);
            _iotAvailabilityText.gameObject.AddComponent<LayoutElement>().preferredHeight = 66f;

            _linkRow = PlotLinkRowUI.Create(iotCard, gameplayController);

            _iotReadingsText = CronksUiFactory.CreateText("IotReadings", iotCard, "", 17, new Color(0.90f, 0.94f, 0.98f), FontStyle.Normal, TextAnchor.UpperLeft);
            _iotReadingsText.gameObject.AddComponent<LayoutElement>().flexibleHeight = 1f;
        }

        private (Text label, RectTransform fill) CreateStatBar(Transform parent, string initialLabel, Color fillColor)
        {
            RectTransform container = CronksUiFactory.CreatePanel("StatBar", parent, new Color(0.06f, 0.08f, 0.07f, 1f), false);
            container.gameObject.AddComponent<LayoutElement>().preferredHeight = 32f;

            RectTransform fill = CronksUiFactory.CreatePanel("Fill", container, fillColor, false);
            fill.anchorMin = Vector2.zero;
            fill.anchorMax = new Vector2(1f, 1f);
            fill.offsetMin = Vector2.zero;
            fill.offsetMax = Vector2.zero;

            Text label = CronksUiFactory.CreateText("Label", container, initialLabel, 16, Color.white, FontStyle.Bold, TextAnchor.MiddleCenter);
            label.rectTransform.anchorMin = Vector2.zero;
            label.rectTransform.anchorMax = Vector2.one;
            label.rectTransform.offsetMin = Vector2.zero;
            label.rectTransform.offsetMax = Vector2.zero;

            return (label, fill);
        }

        private async void RefreshViewAsync()
        {
            if (gameplayController == null) return;
            PlotView selected = gameplayController.SelectedPlot;
            if (selected == null || selected.CurrentData == null)
            {
                _panelRoot.SetActive(false);
                return;
            }

            _panelRoot.SetActive(true);
            VirtualPlotDto d = selected.CurrentData;
            bool isLinked = !string.IsNullOrEmpty(d.physical_plot_id);
            bool busy = gameplayController.IsRequestPending;

            _titleText.text = $"Ô đất #{selected.SlotIndex + 1} (Slot #{selected.SlotIndex})";
            _modeBadgeText.text = isLinked ? "IoT-Linked" : "Chế độ Thường";
            _modeBadgeBg.color = isLinked ? new Color(0.14f, 0.48f, 0.78f, 1f) : new Color(0.32f, 0.36f, 0.40f, 1f);

            string cropName = string.IsNullOrEmpty(d.crop_name) ? "Chưa gieo" : d.crop_name;
            _virtualCropInfoText.text =
                $"• Giống cây: {cropName}\n" +
                $"• Trạng thái: {CronksErrorMapper.ToVietnameseStatus(d.status)}\n" +
                $"• Tiến độ: {d.progress_pct:0.0}%  |  Giai đoạn (stage_no): {d.stage_no}\n" +
                $"• Trễ do IoT (delay): {d.delay_minutes} phút";

            float hpNorm = Mathf.Clamp01(d.health / 100f);
            _healthFill.anchorMax = new Vector2(hpNorm, 1f);
            _healthBarLabel.text = $"Sức khỏe (Health): {d.health}/100";

            float waterNorm = Mathf.Clamp01(d.water_level / 100f);
            _waterFill.anchorMax = new Vector2(waterNorm, 1f);
            _waterBarLabel.text = $"Nước cây ảo (Water): {d.water_level}/100";

            // Bật/tắt nút đúng theo Action Availability Matrix (GDD §07, GD-03, GD-07) & khóa khi IsRequestPending
            bool canPlant = !busy && d.status == VirtualPlotStatus.Empty;
            bool canWater = !busy && (d.status == VirtualPlotStatus.Growing || d.status == VirtualPlotStatus.Harvestable);
            bool canHarvest = !busy && d.status == VirtualPlotStatus.Harvestable;
            bool canClear = !busy && d.status == VirtualPlotStatus.Withered;

            _plantCarrotBtn.interactable = canPlant;
            _plantTomatoBtn.interactable = canPlant;
            _waterBtn.interactable = canWater;
            _harvestBtn.interactable = canHarvest;
            _clearBtn.interactable = canClear;

            CronksUiFactory.SetButtonLabel(_plantCarrotBtn, $"Gieo {gameplayController.CropName(1, "Cà rốt")} ({gameplayController.CarrotSeeds})");
            CronksUiFactory.SetButtonLabel(_plantTomatoBtn, $"Gieo {gameplayController.CropName(2, "Cà chua")} ({gameplayController.TomatoSeeds})");

            // Khối 2: Dữ liệu IoT thật tách biệt
            _linkRow.Show(d);
            if (!isLinked)
            {
                _iotCardBg.color = new Color(0.13f, 0.14f, 0.16f, 1f);
                _iotAvailabilityText.text = "Không liên kết cảm biến IoT";
                _iotReadingsText.text =
                    "Ô đất này đang hoạt động ở Chế độ Thường (physical_plot_id = null).\n\n" +
                    "• Không chịu thưởng/phạt hay trễ sinh trưởng từ môi trường vườn thật.\n" +
                    "• Vẫn áp dụng quy luật tưới nước và sinh trưởng trong game.";
                return;
            }

            PhysicalPlotInfoDto phys = await gameplayController.GetSelectedPlotPhysicalInfoAsync();
            // Kiểm tra lại đề phòng người chơi đã bấm sang ô khác lúc đang chờ async
            if (gameplayController.SelectedPlot != selected) return;

            if (phys == null)
            {
                _iotCardBg.color = new Color(0.16f, 0.16f, 0.18f, 1f);
                _iotAvailabilityText.text = "Trạng thái dữ liệu: NO_DATA (Chưa có dữ liệu)";
                _iotReadingsText.text = $"Ô thật ID: {d.physical_plot_id}\nChưa nhận được số đo từ nền tảng IoT.";
                return;
            }

            // Xác định availability & alert nặng nhất để tô màu khối IoT
            DataAvailability overallAvail = DataAvailability.NoData;
            AlertLevel worstAlert = AlertLevel.None;
            if (phys.readings != null && phys.readings.Count > 0)
            {
                overallAvail = PlotIotLabel.Overall(phys.readings);
                foreach (var r in phys.readings)
                {
                    if (r.alert_level > worstAlert) worstAlert = r.alert_level;
                }
            }

            _iotCardBg.color = overallAvail != DataAvailability.Live
                ? new Color(0.18f, 0.18f, 0.20f, 1f)
                : worstAlert == AlertLevel.Critical
                    ? new Color(0.32f, 0.11f, 0.12f, 1f)
                    : worstAlert == AlertLevel.Warn
                        ? new Color(0.30f, 0.23f, 0.08f, 1f)
                        : new Color(0.10f, 0.16f, 0.24f, 1f);

            bool alertUnknown = phys.readings == null || phys.readings.TrueForAll(r => r.alert_unknown);
            _iotAvailabilityText.text =
                $"Ô thật: {phys.plot_name}\n" +
                $"Trạng thái: {CronksErrorMapper.ToVietnameseAvailability(overallAvail)}  |  Cảnh báo: {(alertUnknown ? "Chưa đánh giá" : CronksErrorMapper.ToVietnameseAlert(worstAlert))}";

            var sb = new StringBuilder();
            if (phys.readings == null || phys.readings.Count == 0)
            {
                sb.AppendLine("Chưa có số đo cảm biến nào.");
            }
            else
            {
                foreach (var r in phys.readings)
                {
                    string metricLabel = CronksErrorMapper.ToVietnameseMetric(r.metric);
                    // Contract §9 & GDD §12: Không điền 0 giả khi has_value == false
                    string valDisplay = r.has_value ? $"{r.value:0.#} {r.unit}" : "— (chưa có số đo)";
                    string timeDisplay = string.IsNullOrEmpty(r.measured_at) ? "—" : r.measured_at;
                    string alertTag = r.alert_unknown ? "—" : r.alert_level == AlertLevel.None ? "OK" : r.alert_level.ToApiString().ToUpperInvariant();
                    sb.AppendLine($"• {metricLabel}: {valDisplay} [{alertTag}]{(r.simulated ? " (giả lập)" : string.Empty)}");
                    sb.AppendLine($"  Đo lúc (UTC): {timeDisplay} | {r.availability.ToApiString()}");
                }
            }

            sb.AppendLine("* Độ ẩm đất vườn thật khác với Nước cây ảo.");
            _iotReadingsText.text = sb.ToString();
        }
    }
}

