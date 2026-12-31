using System.Collections.Generic;
using System.Threading.Tasks;
using Cronks.Data;
using Cronks.Network;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Cronks.Services
{
    /// <summary>
    /// OSD-18: chọn nguồn dữ liệu theo Resources/ApiConfig. Gateway dùng API thật.
    /// Mock giữ giả lập trong máy, vì Prism chỉ trả dữ liệu mẫu cố định, không chơi được.
    /// </summary>
    public static class FarmServiceFactory
    {
        public static IFarmActionService Create(int slotCount)
        {
            if (ApiConfig.Load().Environment == ApiEnvironment.Gateway)
                return new ApiFarmActionService(CronksApp.Api, slotCount);
            return new MockFarmActionService(slotCount);
        }

        /// <summary>
        /// Trả null khi chưa tải được, FarmRealtimeSync sẽ báo lỗi và tự thử lại.
        /// </summary>
        public static async Task<List<VirtualPlotDto>> LoadInitialPlotsAsync(IFarmActionService service)
        {
            if (service is ApiFarmActionService && !CronksApp.Api.Session.HasSession)
            {
                SceneManager.LoadScene(CronksApp.LoginScene);
                return null;
            }

            try
            {
                return await service.GetPlotsAsync();
            }
            catch (ApiException e)
            {
                Debug.LogWarning($"[OSD-18] Chưa tải được tiến trình: {e.Message}");
                return null;
            }
        }
    }
}
