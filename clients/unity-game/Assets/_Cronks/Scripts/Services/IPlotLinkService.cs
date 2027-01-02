using System.Collections.Generic;
using System.Threading.Tasks;
using Cronks.Data;

namespace Cronks.Services
{
    /// <summary>
    /// OSD-18: kết nối ô ảo với ô thật. Tách khỏi IFarmActionService vì bản Mock
    /// gắn sẵn ô thật và không có danh sách để chọn.
    /// </summary>
    public interface IPlotLinkService
    {
        Task<List<LinkablePlotDto>> GetLinkablePlotsAsync();

        /// <param name="physicalPlotId">null để ngắt kết nối.</param>
        Task<FarmActionResultDto> SetPlotLinkAsync(
            string virtualPlotId, string physicalPlotId, string idempotencyKey);
    }
}
