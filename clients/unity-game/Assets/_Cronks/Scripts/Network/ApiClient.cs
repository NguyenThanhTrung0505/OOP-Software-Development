using System;
using System.Threading;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Networking;

namespace Cronks.Network
{
    /// <summary>
    /// HTTP client dùng chung: ghép URL, gắn JWT, đọc envelope, đổi lỗi thành
    /// ApiException và tự làm mới access token khi gặp 401.
    /// Chỉ gọi từ main thread của Unity.
    /// </summary>
    public class ApiClient
    {
        private readonly IHttpTransport transport;
        private readonly string baseUrl;
        private readonly int timeoutSeconds;

        private Task refreshing;

        public TokenSession Session { get; }

        public ApiClient(
            IHttpTransport transport,
            TokenSession session,
            string baseUrl,
            int timeoutSeconds = 15)
        {
            this.transport = transport;
            this.baseUrl = baseUrl.TrimEnd('/');
            this.timeoutSeconds = timeoutSeconds;
            Session = session;
        }

        public Task<T> GetAsync<T>(
            string path, CancellationToken cancellation = default) =>
            SendAuthorizedAsync<T>(
                UnityWebRequest.kHttpVerbGET, path, null, cancellation);

        public Task<T> PostAsync<T>(
            string path, object body, CancellationToken cancellation = default) =>
            SendAuthorizedAsync<T>(
                UnityWebRequest.kHttpVerbPOST, path, body, cancellation);

        public Task<T> PutAsync<T>(
            string path, object body, CancellationToken cancellation = default) =>
            SendAuthorizedAsync<T>(
                UnityWebRequest.kHttpVerbPUT, path, body, cancellation);

        /// <summary>POST hoặc DELETE có header Idempotency-Key. Gửi lại phải giữ nguyên key.</summary>
        public Task<T> SendWithKeyAsync<T>(
            string method, string path, object body, string idempotencyKey,
            CancellationToken cancellation = default) =>
            SendAuthorizedAsync<T>(method, path, body, cancellation, idempotencyKey);

        /// <summary>Gọi endpoint công khai, không gắn token.</summary>
        public Task<T> PostPublicAsync<T>(
            string path, object body, CancellationToken cancellation = default) =>
            SendAsync<T>(
                UnityWebRequest.kHttpVerbPOST, path, body, null, cancellation);

        /// <summary>
        /// Đổi refresh token lấy cặp token mới. Các request cùng gặp 401 dùng chung
        /// một lần refresh, vì Gateway thu hồi cả phiên nếu token cũ bị dùng lại.
        /// </summary>
        public Task RefreshAsync()
        {
            if (refreshing == null || refreshing.IsCompleted)
                refreshing = RefreshCoreAsync();
            return refreshing;
        }

        /// <summary>
        /// Thu hồi một refresh token bằng access token truyền vào, vì lúc này phiên
        /// trên máy đã bị xóa.
        /// </summary>
        public Task RevokeAsync(string refreshToken, string accessToken) =>
            SendAsync<UserSummary>(
                UnityWebRequest.kHttpVerbPOST,
                ApiEndpoints.Logout,
                new RefreshRequest { refreshToken = refreshToken },
                accessToken,
                default);

        private async Task<T> SendAuthorizedAsync<T>(
            string method, string path, object body, CancellationToken cancellation,
            string idempotencyKey = null)
        {
            if (!Session.HasSession)
                throw new ApiException(401);

            int version = Session.Version;

            // Sau khi mở lại game chỉ còn refresh token, chưa có access token.
            if (string.IsNullOrEmpty(Session.AccessToken))
                await RefreshAsync();

            cancellation.ThrowIfCancellationRequested();
            EnsureSameSession(version);
            string usedToken = Session.AccessToken;

            try
            {
                return await SendAsync<T>(
                    method, path, body, usedToken, cancellation, idempotencyKey);
            }
            catch (ApiException e) when (e.StatusCode == 401)
            {
                EnsureSameSession(version);
            }

            // Một request khác có thể đã làm mới token trong lúc chờ.
            if (Session.AccessToken == usedToken)
                await RefreshAsync();

            cancellation.ThrowIfCancellationRequested();
            EnsureSameSession(version);

            try
            {
                return await SendAsync<T>(
                    method, path, body, Session.AccessToken, cancellation, idempotencyKey);
            }
            catch (ApiException e) when (e.StatusCode == 401)
            {
                if (Session.Version == version)
                    Session.Expire();
                throw;
            }
        }

        private async Task RefreshCoreAsync()
        {
            int version = Session.Version;
            var body = new RefreshRequest { refreshToken = Session.RefreshToken };

            AuthTokens tokens;
            try
            {
                tokens = await PostPublicAsync<AuthTokens>(ApiEndpoints.Refresh, body);
            }
            catch (ApiException e) when (
                e.StatusCode == 400 || e.StatusCode == 401 || e.StatusCode == 403)
            {
                // Chỉ kết thúc phiên khi máy chủ từ chối token. Mất mạng, 429 hay
                // 5xx thì giữ phiên để người chơi thử lại.
                if (Session.Version == version)
                    Session.Expire();
                throw new ApiException(401);
            }

            EnsureSameSession(version);
            Session.Rotate(tokens);
        }

        // Đăng xuất hoặc đổi tài khoản trong lúc chờ thì bỏ kết quả của phiên cũ.
        private void EnsureSameSession(int version)
        {
            if (Session.Version != version)
                throw new ApiException(401);
        }

        private async Task<T> SendAsync<T>(
            string method,
            string path,
            object body,
            string bearer,
            CancellationToken cancellation,
            string idempotencyKey = null)
        {
            HttpResponse response = await transport.SendAsync(
                new HttpRequest
                {
                    Method = method,
                    Url = baseUrl + path,
                    JsonBody = body == null ? null : JsonUtility.ToJson(body),
                    BearerToken = bearer,
                    IdempotencyKey = idempotencyKey,
                    TimeoutSeconds = timeoutSeconds
                },
                cancellation);

            if (response.StatusCode < 200 || response.StatusCode >= 300)
            {
                throw new ApiException(
                    response.StatusCode,
                    Parse<ApiErrorBody>(response.Body)?.message);
            }

            if (response.StatusCode == 204)
                return default;

            ApiEnvelope<T> envelope = Parse<ApiEnvelope<T>>(response.Body);
            if (envelope == null || envelope.data == null)
                throw new ApiException(502);

            return envelope.data;
        }

        private static T Parse<T>(string json) where T : class
        {
            if (string.IsNullOrWhiteSpace(json))
                return null;

            try
            {
                return JsonUtility.FromJson<T>(json);
            }
            catch (ArgumentException)
            {
                return null;
            }
        }
    }
}
