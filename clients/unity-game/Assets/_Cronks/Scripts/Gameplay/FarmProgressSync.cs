using Cronks.Network;
using Cronks.Services;
using UnityEngine;

namespace Cronks.Gameplay
{
    /// <summary>
    /// OSD-18: mở lại đúng ô người chơi chọn ở lần trước và lưu khi họ đổi ô.
    /// FarmSceneBinder chỉ gắn component này khi dùng API thật.
    /// </summary>
    public class FarmProgressSync : MonoBehaviour
    {
        // Chờ người chơi dừng chuyển ô rồi mới lưu, tránh gửi mỗi lần chạm.
        private const float SaveDelay = 2f;
        private const float RetryDelay = 15f;

        private FarmSceneBinder binder;
        private PlotInputController input;
        private GameProgressService progress;
        private bool loaded;
        private bool restored;
        private bool busy;
        private bool dirty;
        private float nextTry;

        private void Awake()
        {
            binder = GetComponent<FarmSceneBinder>();
            input = GetComponent<PlotInputController>();
            if (input == null) input = FindFirstObjectByType<PlotInputController>();
            progress = new GameProgressService(CronksApp.Api);
            if (input != null) input.OnPlotSelected += HandleSelected;
        }

        private void OnDestroy()
        {
            if (input != null) input.OnPlotSelected -= HandleSelected;
        }

        private void HandleSelected(PlotView plot)
        {
            if (string.IsNullOrEmpty(plot?.VirtualPlotId)) return;
            restored = true; // Người chơi đã tự chọn thì không nhảy về ô cũ nữa.
            dirty = true;
            nextTry = Time.unscaledTime + SaveDelay;
        }

        private void Update()
        {
            if (input == null || busy) return;
            if (loaded && !restored) Restore();
            if ((!loaded || dirty) && Time.unscaledTime >= nextTry) Sync();
        }

        private void OnApplicationPause(bool paused)
        {
            if (paused && dirty && !busy) Sync();
        }

        // Ô đất có thể tải xong sau tiến trình nên thử lại mỗi khung hình cho đến khi có.
        private void Restore()
        {
            if (progress.SavedPlotId == null)
            {
                restored = true;
                return;
            }
            PlotView view = binder.FindViewByPlotId(progress.SavedPlotId);
            if (view == null) return;
            input.SelectPlot(view);
            restored = true;
            dirty = false; // Vừa đọc từ máy chủ, không cần ghi lại.
        }

        private async void Sync()
        {
            busy = true;
            string plotId = dirty ? input.SelectedPlot?.VirtualPlotId : null;
            dirty = false;
            try
            {
                if (!loaded) await progress.LoadAsync();
                loaded = true;
                if (!string.IsNullOrEmpty(plotId))
                    await progress.SaveSelectedPlotAsync(plotId);
            }
            catch (ApiException e)
            {
                // Không chặn việc chơi, lần sau thử lại.
                Debug.LogWarning($"[OSD-18] Chưa đồng bộ được /game/progress: {e.Message}");
                dirty |= plotId != null;
                nextTry = Time.unscaledTime + RetryDelay;
            }
            finally
            {
                busy = false;
            }
        }
    }
}
