using System;
using Cronks.Data;

namespace Cronks.Services
{
    /// <summary>
    /// OSD-71: cấp Idempotency-Key cho hành động nông trại. Mất mạng hoặc lỗi 5xx thì chưa
    /// biết máy chủ đã lưu hay chưa, nên lần bấm lại cùng hành động phải dùng khóa cũ.
    /// </summary>
    public class ActionKeyTracker
    {
        private FarmActionRequestDto unconfirmed;
        private string unconfirmedKey;

        public string KeyFor(FarmActionRequestDto request)
        {
            bool isRetry = unconfirmed != null &&
                unconfirmed.virtual_plot_id == request.virtual_plot_id &&
                unconfirmed.action_type == request.action_type &&
                unconfirmed.crop_id == request.crop_id;
            return isRetry ? unconfirmedKey : Guid.NewGuid().ToString();
        }

        public void Report(FarmActionRequestDto request, string key, FarmActionResultDto result)
        {
            Reset();
            if (result.success ||
                (result.error_code != CronksErrorCodes.NetworkError &&
                 result.error_code != CronksErrorCodes.ServerError))
                return;

            unconfirmed = request;
            unconfirmedKey = key;
        }

        public void Reset()
        {
            unconfirmed = null;
            unconfirmedKey = null;
        }
    }
}
