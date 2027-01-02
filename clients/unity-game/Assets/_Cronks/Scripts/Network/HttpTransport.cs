using System;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using UnityEngine.Networking;

namespace Cronks.Network
{
    public class HttpRequest
    {
        public string Method;
        public string Url;
        public string JsonBody;
        public string BearerToken;
        public string IdempotencyKey;
        public int TimeoutSeconds;
    }

    public class HttpResponse
    {
        /// <summary>Bằng 0 khi không nhận được phản hồi từ máy chủ.</summary>
        public long StatusCode;
        public string Body;
    }

    /// <summary>Tách khỏi UnityWebRequest để test ApiClient không cần mạng.</summary>
    public interface IHttpTransport
    {
        Task<HttpResponse> SendAsync(HttpRequest request, CancellationToken cancellation);
    }

    public class UnityWebRequestTransport : IHttpTransport
    {
        public async Task<HttpResponse> SendAsync(
            HttpRequest request, CancellationToken cancellation)
        {
            cancellation.ThrowIfCancellationRequested();

            using (var web = new UnityWebRequest(request.Url, request.Method))
            {
                web.downloadHandler = new DownloadHandlerBuffer();
                web.timeout = request.TimeoutSeconds;
                // Không tự chuyển hướng để token không bị gửi sang máy chủ khác.
                web.redirectLimit = 0;
                web.SetRequestHeader("Accept", "application/json");

                if (request.JsonBody != null)
                {
                    web.uploadHandler = new UploadHandlerRaw(
                        Encoding.UTF8.GetBytes(request.JsonBody));
                    web.SetRequestHeader("Content-Type", "application/json");
                }

                if (!string.IsNullOrEmpty(request.BearerToken))
                {
                    web.SetRequestHeader(
                        "Authorization", "Bearer " + request.BearerToken);
                }

                if (!string.IsNullOrEmpty(request.IdempotencyKey))
                    web.SetRequestHeader("Idempotency-Key", request.IdempotencyKey);

                var done = new TaskCompletionSource<bool>();
                try
                {
                    web.SendWebRequest().completed += _ => done.TrySetResult(true);
                }
                catch (InvalidOperationException e)
                {
                    // Ví dụ: bản Release gọi HTTP không mã hóa.
                    UnityEngine.Debug.LogError(e.Message);
                    return new HttpResponse();
                }

                using (cancellation.Register(web.Abort))
                    await done.Task;

                cancellation.ThrowIfCancellationRequested();

                bool answered =
                    web.result == UnityWebRequest.Result.Success ||
                    web.result == UnityWebRequest.Result.ProtocolError;

                return new HttpResponse
                {
                    StatusCode = answered ? web.responseCode : 0,
                    Body = answered ? web.downloadHandler.text : null
                };
            }
        }
    }
}
