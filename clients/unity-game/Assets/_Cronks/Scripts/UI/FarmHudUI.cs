using Cronks.Gameplay;
using UnityEngine;
using UnityEngine.UI;

namespace Cronks.UI
{
    /// <summary>
    /// HUD thanh trên: tên/cấp người chơi, kho hạt giống & nông sản, trạng thái đồng bộ (pending/syncing),
    /// banner lỗi tiếng Việt và nút bật/tắt Dev Tools.
    /// </summary>
    public class FarmHudUI : MonoBehaviour
    {
        [SerializeField] private FarmGameplayController gameplayController;

        private Text _playerText;
        private Text _inventoryText;
        private Text _syncBadgeText;
        private Image _syncBadgeBg;
        private Image _toastBg;
        private Text _toastText;
        private Button _devToolsButton;

        private void Awake()
        {
            if (gameplayController == null)
            {
                gameplayController = FindFirstObjectByType<FarmGameplayController>();
            }

            BuildHud();
        }

        private void OnEnable()
        {
            if (gameplayController != null)
            {
                gameplayController.OnStateChanged += RefreshView;
            }
            RefreshView();
        }

        private void OnDisable()
        {
            if (gameplayController != null)
            {
                gameplayController.OnStateChanged -= RefreshView;
            }
        }

        private void BuildHud()
        {
            // Top bar (cao 72px, full width)
            RectTransform bar = CronksUiFactory.CreatePanel("TopHudBar", transform, new Color(0.08f, 0.12f, 0.10f, 0.92f), true);
            bar.anchorMin = new Vector2(0f, 1f);
            bar.anchorMax = new Vector2(1f, 1f);
            bar.pivot = new Vector2(0.5f, 1f);
            bar.anchoredPosition = Vector2.zero;
            bar.sizeDelta = new Vector2(0f, 72f);

            var hlg = bar.gameObject.AddComponent<HorizontalLayoutGroup>();
            hlg.padding = new RectOffset(20, 20, 10, 10);
            hlg.spacing = 18f;
            hlg.childAlignment = TextAnchor.MiddleLeft;
            hlg.childControlWidth = true;
            hlg.childControlHeight = true;
            hlg.childForceExpandWidth = false;
            hlg.childForceExpandHeight = true;

            _playerText = CronksUiFactory.CreateText("PlayerInfo", bar, "Nông dân Cronks  |  Cấp 1", 22, new Color(0.98f, 0.95f, 0.80f), FontStyle.Bold);
            var playerLe = _playerText.gameObject.AddComponent<LayoutElement>();
            playerLe.preferredWidth = 360f;

            _inventoryText = CronksUiFactory.CreateText("InventoryInfo", bar, "Hạt: Cà rốt 0 · Cà chua 0   |   Nông sản: Cà rốt 0 · Cà chua 0", 21, Color.white);
            var invLe = _inventoryText.gameObject.AddComponent<LayoutElement>();
            invLe.flexibleWidth = 1f;

            // Sync status badge
            RectTransform syncBadge = CronksUiFactory.CreatePanel("SyncBadge", bar, new Color(0.14f, 0.45f, 0.25f, 1f), false);
            var syncLe = syncBadge.gameObject.AddComponent<LayoutElement>();
            syncLe.preferredWidth = 220f;
            _syncBadgeBg = syncBadge.GetComponent<Image>();

            _syncBadgeText = CronksUiFactory.CreateText("SyncText", syncBadge, "Sẵn sàng", 19, Color.white, FontStyle.Bold, TextAnchor.MiddleCenter);
            _syncBadgeText.rectTransform.anchorMin = Vector2.zero;
            _syncBadgeText.rectTransform.anchorMax = Vector2.one;
            _syncBadgeText.rectTransform.offsetMin = Vector2.zero;
            _syncBadgeText.rectTransform.offsetMax = Vector2.zero;

            // Toggle Dev Tools button
            _devToolsButton = CronksUiFactory.CreateButton(
                "DevToolsButton",
                bar,
                "Dev Tools: TẮT",
                new Color(0.24f, 0.28f, 0.34f, 1f),
                Color.white,
                18,
                46f,
                ToggleDevTools);
            var devLe = _devToolsButton.GetComponent<LayoutElement>();
            devLe.flexibleWidth = 0f;
            devLe.preferredWidth = 185f;

            // Status / Error Toast bar ngay dưới HUD (bên trái, không đè panel chi tiết bên phải)
            RectTransform toast = CronksUiFactory.CreatePanel("StatusToast", transform, new Color(0.10f, 0.16f, 0.12f, 0.88f), true);
            toast.anchorMin = new Vector2(0f, 1f);
            toast.anchorMax = new Vector2(0f, 1f);
            toast.pivot = new Vector2(0f, 1f);
            toast.anchoredPosition = new Vector2(16f, -84f);
            toast.sizeDelta = new Vector2(980f, 48f);
            _toastBg = toast.GetComponent<Image>();

            _toastText = CronksUiFactory.CreateText("ToastText", toast, "Chạm một ô đất để xem chi tiết.", 19, new Color(0.92f, 0.96f, 0.92f));
            _toastText.rectTransform.anchorMin = Vector2.zero;
            _toastText.rectTransform.anchorMax = Vector2.one;
            _toastText.rectTransform.offsetMin = new Vector2(14f, 4f);
            _toastText.rectTransform.offsetMax = new Vector2(-14f, -4f);
        }

        private void ToggleDevTools()
        {
            if (gameplayController == null) return;
            gameplayController.ShowDay3DebugHud = !gameplayController.ShowDay3DebugHud;
        }

        private void RefreshView()
        {
            if (gameplayController == null) return;

            _playerText.text = $"{gameplayController.PlayerName}  |  Cấp {gameplayController.PlayerLevel}";
            string crop1 = gameplayController.CropName(1, "Cà rốt");
            string crop2 = gameplayController.CropName(2, "Cà chua");
            _inventoryText.text =
                $"Hạt giống: {crop1} {gameplayController.CarrotSeeds} · {crop2} {gameplayController.TomatoSeeds}   |   " +
                $"Nông sản: {crop1} {gameplayController.CarrotProduce} · {crop2} {gameplayController.TomatoProduce}";

            if (gameplayController.IsRequestPending)
            {
                _syncBadgeBg.color = new Color(0.75f, 0.52f, 0.08f, 1f);
                _syncBadgeText.text = "Đang đồng bộ...";
            }
            else if (gameplayController.IsOffline)
            {
                _syncBadgeBg.color = new Color(0.55f, 0.14f, 0.14f, 1f);
                _syncBadgeText.text = "Mất kết nối";
            }
            else
            {
                _syncBadgeBg.color = new Color(0.14f, 0.48f, 0.26f, 1f);
                _syncBadgeText.text = "Đã đồng bộ";
            }

            CronksUiFactory.SetButtonLabel(_devToolsButton, gameplayController.ShowDay3DebugHud ? "Dev Tools: BẬT" : "Dev Tools: TẮT");

            _toastText.text = gameplayController.LastStatusMessage;
            _toastBg.color = gameplayController.LastActionFailed
                ? new Color(0.55f, 0.14f, 0.14f, 0.94f)
                : new Color(0.10f, 0.16f, 0.12f, 0.88f);
        }
    }
}
