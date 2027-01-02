using System;
using System.Threading.Tasks;
using Cronks.Network;

namespace Cronks.Services
{
    /// <summary>
    /// OSD-18: lưu phần tiến trình không thuộc luật chơi (ô đang chọn) qua /game/progress.
    /// Cây, kho và coin do máy chủ giữ trong /game/state, không đưa vào đây.
    /// </summary>
    public class GameProgressService
    {
        private readonly ApiClient api;
        private GameProgressData current;

        public GameProgressService(ApiClient api)
        {
            this.api = api;
        }

        /// <summary>Ô đã lưu gần nhất, null nếu chưa lưu lần nào.</summary>
        public string SavedPlotId
        {
            get
            {
                string id = current?.data?.unityGame?.selectedPlotId;
                return string.IsNullOrEmpty(id) ? null : id;
            }
        }

        public async Task LoadAsync() =>
            current = await api.GetAsync<GameProgressData>(ApiEndpoints.GameProgress);

        public async Task SaveSelectedPlotAsync(string plotId)
        {
            if (current == null) await LoadAsync();
            if (SavedPlotId == plotId) return;

            try
            {
                await PutAsync(plotId);
            }
            catch (ApiException e) when (e.StatusCode == 409)
            {
                // Web vừa lưu phần của Web: lấy version mới rồi ghi lại một lần.
                await LoadAsync();
                await PutAsync(plotId);
            }
        }

        private async Task PutAsync(string plotId) =>
            current = await api.PutAsync<GameProgressData>(
                ApiEndpoints.GameProgress,
                new SaveProgressRequest
                {
                    version = current.version,
                    data = new ProgressContent
                    {
                        unityGame = new UnityProgress { selectedPlotId = plotId }
                    },
                    clientTime = DateTime.UtcNow.ToString(
                        "yyyy-MM-dd'T'HH:mm:ss'Z'",
                        System.Globalization.CultureInfo.InvariantCulture)
                });
    }
}
