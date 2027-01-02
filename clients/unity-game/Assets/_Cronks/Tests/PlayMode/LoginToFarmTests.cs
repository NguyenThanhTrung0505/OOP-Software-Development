using System;
using System.Collections;
using System.Linq;
using Cronks.Data;
using Cronks.Gameplay;
using Cronks.Network;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UIElements;

namespace Cronks.Tests
{
    /// <summary>
    /// OSD-71: chạy game thật từ màn hình đăng nhập tới lúc gieo cây, qua Gateway.
    /// Chạy trước scripts/dev-osd18.ps1.
    /// </summary>
    [Category("Gateway")]
    [Explicit("Cần backend thật ở cổng 3000")]
    public class LoginToFarmTests
    {
        private static readonly string User =
            Environment.GetEnvironmentVariable("CRONKS_TEST_USER") ?? "player_dev";

        private PlayerPrefsTokenStore store;
        private string savedToken;

        [SetUp]
        public void SetUp()
        {
            // Cất phiên người dùng đã ghi nhớ trên máy, trả lại sau khi test.
            store = new PlayerPrefsTokenStore(ApiConfig.Load().BaseUrl);
            savedToken = store.Load();
            store.Clear();
        }

        [TearDown]
        public void TearDown()
        {
            if (string.IsNullOrEmpty(savedToken)) store.Clear();
            else store.Save(savedToken);
        }

        private static IEnumerator Until(Func<bool> done, string what)
        {
            float limit = Time.realtimeSinceStartup + 20f;
            while (!done())
            {
                Assert.Less(Time.realtimeSinceStartup, limit, "Quá thời gian chờ: " + what);
                yield return null;
            }
        }

        private static void Press(VisualElement root, string button)
        {
            Button target = root.Q<Button>(button);
            using (NavigationSubmitEvent submit = NavigationSubmitEvent.GetPooled())
            {
                submit.target = target;
                target.SendEvent(submit);
            }
        }

        [UnityTest]
        public IEnumerator Login_OpensFarm_PlantsAndSaves()
        {
            Assert.AreEqual(ApiEnvironment.Gateway, ApiConfig.Load().Environment);
            SceneManager.LoadScene(CronksApp.LoginScene);
            yield return null;
            yield return null;

            VisualElement root = UnityEngine.Object.FindFirstObjectByType<UIDocument>().rootVisualElement;
            root.Q<TextField>("identifier").value = User;
            root.Q<TextField>("password").value = "Cronks@123";
            root.Q<Toggle>("remember").value = false;
            Press(root, "login");

            yield return Until(
                () => SceneManager.GetActiveScene().name == CronksApp.FarmScene, "vào FarmScene");
            FarmGameplayController farm = null;
            yield return Until(() =>
            {
                farm = UnityEngine.Object.FindFirstObjectByType<FarmGameplayController>();
                return farm != null && farm.SceneBinder.IsBound &&
                       farm.SceneBinder.PlotViews.Any(v => v.CurrentData != null);
            }, "tải nông trại");
            yield return null;

            var name = GameObject.Find("PlayerInfo").GetComponent<UnityEngine.UI.Text>();
            StringAssert.StartsWith(farm.PlayerName + "  |", name.text);
            Assert.AreNotEqual("Nông dân Cronks", farm.PlayerName);

            PlotView plot = farm.SceneBinder.PlotViews.FirstOrDefault(v =>
                v.CurrentData != null && v.CurrentData.status == VirtualPlotStatus.Empty &&
                v.CurrentData.physical_plot_id == null);
            int seeds = farm.CarrotSeeds;
            if (plot == null || seeds == 0)
                Assert.Inconclusive("Tài khoản dev hết ô trống hoặc hết hạt giống.");

            farm.InputController.SelectPlot(plot);
            var action = farm.ExecuteSelectedPlotActionAsync(FarmActionType.Plant, 1);
            yield return Until(() => action.IsCompleted, "gieo cây");
            Assert.IsFalse(farm.LastActionFailed, farm.LastStatusMessage);
            Assert.AreEqual(VirtualPlotStatus.Growing, plot.CurrentData.status);
            Assert.AreEqual(seeds - 1, farm.CarrotSeeds);

            // FarmProgressSync lưu ô đang chọn sau vài giây.
            string plotId = plot.VirtualPlotId;
            yield return new WaitForSecondsRealtime(4f);
            var load = CronksApp.Api.GetAsync<GameProgressData>(ApiEndpoints.GameProgress);
            yield return Until(() => load.IsCompleted, "đọc tiến trình");
            Assert.AreEqual(plotId, load.Result.data.unityGame.selectedPlotId);

            var logout = CronksApp.Auth.LogoutAsync();
            yield return Until(() => logout.IsCompleted, "đăng xuất");
        }
    }
}
