using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Cronks.Auth;
using Cronks.Data;
using Cronks.Network;
using Cronks.Services;
using NUnit.Framework;

namespace Cronks.Tests
{
    /// <summary>
    /// OSD-71: gọi API thật qua Gateway. Chạy trước scripts/dev-osd18.ps1.
    /// Chỉ dùng tài khoản dev vì test có gieo và tưới cây thật.
    /// </summary>
    [Category("Gateway")]
    [Explicit("Cần backend thật ở cổng 3000")]
    public class GatewayApiTests
    {
        private const string BaseUrl = "http://localhost:3000/api/v1";
        // Đổi tài khoản bằng biến môi trường để giữ nguyên tiến trình của player_dev.
        private static readonly string User =
            Environment.GetEnvironmentVariable("CRONKS_TEST_USER") ?? "player_dev";
        private const string Password = "Cronks@123";

        private MemoryTokenStore store;
        private ApiClient api;
        private AuthService auth;

        [SetUp]
        public void SetUp() => Connect(new MemoryTokenStore());

        private void Connect(MemoryTokenStore tokens)
        {
            store = tokens;
            api = new ApiClient(new UnityWebRequestTransport(), new TokenSession(store), BaseUrl);
            auth = new AuthService(api);
        }

        /// <summary>Gửi thật tới máy chủ nhưng làm rớt phản hồi khi Drop = true.</summary>
        private class LossyTransport : IHttpTransport
        {
            public bool Drop;
            private readonly UnityWebRequestTransport real = new UnityWebRequestTransport();

            public async Task<HttpResponse> SendAsync(HttpRequest request, CancellationToken cancellation)
            {
                HttpResponse response = await real.SendAsync(request, cancellation);
                return Drop ? new HttpResponse() : response;
            }
        }

        private static async Task<ApiException> Fails(Func<Task> action)
        {
            try
            {
                await action();
            }
            catch (ApiException e)
            {
                return e;
            }
            Assert.Fail("Phải báo lỗi");
            return null;
        }

        [Test]
        public async Task Login_Restore_Refresh_Logout()
        {
            UserSummary user = await auth.LoginAsync(User, Password, true);
            Assert.AreEqual(User, user.username);
            Assert.AreEqual("player", user.role);

            // Mở lại game: chỉ còn refresh token đã lưu.
            string saved = store.Value;
            Connect(store);
            Assert.AreEqual(User, (await auth.RestoreAsync()).username);
            Assert.AreNotEqual(saved, store.Value, "Refresh token phải được đổi mới");

            string last = store.Value;
            await auth.LogoutAsync();
            Assert.IsNull(store.Value);

            Connect(new MemoryTokenStore { Value = last });
            Assert.IsNull(await auth.RestoreAsync(), "Token đã đăng xuất không dùng lại được");
        }

        [Test]
        public async Task Login_UnknownAccount_Is401WithServerMessage()
        {
            // Dùng tài khoản không tồn tại để không làm khóa tài khoản dev.
            ApiException e = await Fails(() => auth.LoginAsync("khong_ton_tai", "sai-mat-khau", false));
            Assert.AreEqual(401, e.StatusCode);
            StringAssert.Contains("không chính xác", e.Message);
            Assert.IsFalse(auth.HasSession);
        }

        [Test]
        public async Task InvalidAccessToken_IsRefreshedAutomatically()
        {
            await auth.LoginAsync(User, Password, false);
            api.Session.Rotate(new AuthTokens
            {
                accessToken = "token.hong.roi",
                refreshToken = api.Session.RefreshToken
            });

            GameStateData[] states = await Task.WhenAll(
                api.GetAsync<GameStateData>(ApiEndpoints.GameState),
                api.GetAsync<GameStateData>(ApiEndpoints.GameState));
            Assert.IsTrue(states.All(s => s.plots.Count > 0));
            Assert.AreNotEqual("token.hong.roi", api.Session.AccessToken);
            await auth.LogoutAsync();
        }

        [Test]
        public async Task Game_PlantReplayWater_AndErrors()
        {
            await auth.LoginAsync(User, Password, false);
            var farm = new ApiFarmActionService(api, 24);
            List<VirtualPlotDto> plots = await farm.GetPlotsAsync();
            Assert.IsNotNull(farm.PlayerName);

            VirtualPlotDto empty = plots.Find(p =>
                p != null && p.status == VirtualPlotStatus.Empty && p.physical_plot_id == null);
            int crop = await farm.GetSeedCountAsync(1) > 0 ? 1 : 2;
            int seeds = await farm.GetSeedCountAsync(crop);
            if (empty == null || seeds == 0)
                Assert.Inconclusive("Tài khoản dev hết ô trống hoặc hết hạt giống.");

            var plant = new FarmActionRequestDto
            {
                virtual_plot_id = empty.virtual_plot_id,
                action_type = FarmActionType.Plant,
                crop_id = crop
            };
            string key = Guid.NewGuid().ToString();
            FarmActionResultDto planted = await farm.ExecuteActionAsync(plant, key);
            Assert.IsTrue(planted.success, planted.error_message);
            Assert.AreEqual(VirtualPlotStatus.Growing, planted.updated_plot.status);
            Assert.AreEqual(seeds - 1, planted.remaining_seed_count);

            FarmActionResultDto replayed = await farm.ExecuteActionAsync(plant, key);
            Assert.IsTrue(replayed.success, replayed.error_message);
            Assert.AreEqual(seeds - 1, replayed.remaining_seed_count, "Gửi lại không trừ hạt lần hai");

            FarmActionResultDto again = await farm.ExecuteActionAsync(plant, Guid.NewGuid().ToString());
            Assert.AreEqual(CronksErrorCodes.PlotNotReady, again.error_code);

            plant.action_type = FarmActionType.Harvest;
            FarmActionResultDto early = await farm.ExecuteActionAsync(plant, Guid.NewGuid().ToString());
            Assert.AreEqual(CronksErrorCodes.PlotNotReady, early.error_code);

            plant.action_type = FarmActionType.Water;
            FarmActionResultDto watered = await farm.ExecuteActionAsync(plant, Guid.NewGuid().ToString());
            Assert.IsTrue(watered.success, watered.error_message);

            // Phiên mới vẫn thấy cây vừa gieo, tức là đã lưu trên máy chủ.
            await auth.LogoutAsync();
            await auth.LoginAsync(User, Password, false);
            plots = await new ApiFarmActionService(api, 24).GetPlotsAsync();
            Assert.AreEqual(
                VirtualPlotStatus.Growing,
                plots.Find(p => p?.virtual_plot_id == empty.virtual_plot_id).status);
            await auth.LogoutAsync();
        }

        [Test]
        public async Task LostResponse_RetryWithSameKey_Succeeds()
        {
            var http = new LossyTransport();
            api = new ApiClient(http, new TokenSession(store), BaseUrl);
            auth = new AuthService(api);
            await auth.LoginAsync(User, Password, false);
            var farm = new ApiFarmActionService(api, 24);
            VirtualPlotDto empty = (await farm.GetPlotsAsync()).Find(p =>
                p != null && p.status == VirtualPlotStatus.Empty && p.physical_plot_id == null);
            int seeds = await farm.GetSeedCountAsync(1);
            if (empty == null || seeds == 0)
                Assert.Inconclusive("Tài khoản dev hết ô trống hoặc hết hạt giống.");

            var keys = new ActionKeyTracker();
            var plant = new FarmActionRequestDto
            {
                virtual_plot_id = empty.virtual_plot_id,
                action_type = FarmActionType.Plant,
                crop_id = 1
            };

            http.Drop = true;
            string key = keys.KeyFor(plant);
            FarmActionResultDto lost = await farm.ExecuteActionAsync(plant, key);
            keys.Report(plant, key, lost);
            Assert.AreEqual(CronksErrorCodes.NetworkError, lost.error_code);

            http.Drop = false;
            FarmActionResultDto retried = await farm.ExecuteActionAsync(plant, keys.KeyFor(plant));
            Assert.IsTrue(retried.success, retried.error_message);
            Assert.AreEqual(seeds - 1, retried.remaining_seed_count);
            await auth.LogoutAsync();
        }

        [Test]
        public async Task Progress_IsSaved_AndOldVersionIsRejected()
        {
            await auth.LoginAsync(User, Password, false);
            List<VirtualPlotDto> plots = await new ApiFarmActionService(api, 24).GetPlotsAsync();
            var progress = new GameProgressService(api);
            await progress.LoadAsync();
            string target = plots.First(p => p != null && p.virtual_plot_id != progress.SavedPlotId)
                .virtual_plot_id;
            await progress.SaveSelectedPlotAsync(target);

            var reopened = new GameProgressService(api);
            await reopened.LoadAsync();
            Assert.AreEqual(target, reopened.SavedPlotId);

            ApiException e = await Fails(() => api.PutAsync<GameProgressData>(
                ApiEndpoints.GameProgress,
                new SaveProgressRequest
                {
                    version = 0,
                    data = new ProgressContent { unityGame = new UnityProgress { selectedPlotId = target } },
                    clientTime = "2027-01-01T00:00:00Z"
                }));
            Assert.AreEqual(409, e.StatusCode);
            await auth.LogoutAsync();
        }
    }
}
