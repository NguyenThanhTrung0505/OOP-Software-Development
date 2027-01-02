using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Cronks.Data;
using Cronks.Gameplay;
using Cronks.Network;
using Cronks.Services;
using NUnit.Framework;

namespace Cronks.Tests
{
    /// <summary>OSD-18: lưu tiến trình qua API và hiển thị IoT.</summary>
    public class FarmSyncTests
    {
        private const string PlotId = "30000000-0000-4000-8000-000000000001";
        private const string PhysicalId = "20000000-0000-4000-8000-000000000001";

        private static readonly DateTime Planted =
            new DateTime(2026, 12, 31, 8, 0, 0, DateTimeKind.Utc);

        private FakeTransport http;
        private DateTime now;
        private ApiFarmActionService service;

        [SetUp]
        public void SetUp()
        {
            http = new FakeTransport();
            now = Planted.AddMinutes(30);
            var session = new TokenSession(new MemoryTokenStore());
            session.Begin(new AuthTokens { accessToken = "a", refreshToken = "r" }, false);
            service = new ApiFarmActionService(
                new ApiClient(http, session, "http://test"), 4, () => now);
        }

        private static HttpResponse Ok(string data) => FakeTransport.Reply(
            200, "{\"status\":\"success\",\"statusCode\":200,\"message\":\"OK\",\"data\":" + data + "}");

        // Giống Core: numeric là chuỗi, trường trống là null.
        private static HttpResponse State(string status = "growing", int seeds = 4) => Ok(
            "{\"profile\":{\"displayName\":\"An\",\"level\":3,\"xp\":\"450\"},\"plots\":[" +
            (status == "empty"
                ? "{\"id\":\"" + PlotId + "\",\"slotIndex\":2,\"physicalPlotId\":null,\"cropId\":null," +
                  "\"status\":\"empty\",\"plantedAt\":null,\"stageNo\":null,\"waterLevel\":\"0.00\"," +
                  "\"health\":\"100.00\",\"delayMinutes\":0,\"harvestReadyAt\":null,\"crop\":null}"
                : "{\"id\":\"" + PlotId + "\",\"slotIndex\":2,\"physicalPlotId\":\"" + PhysicalId + "\"," +
                  "\"cropId\":1,\"status\":\"" + status + "\",\"plantedAt\":\"2026-12-31T08:00:00.000Z\"," +
                  "\"stageNo\":1,\"waterLevel\":\"80.00\",\"health\":98,\"delayMinutes\":0," +
                  "\"harvestReadyAt\":\"2026-12-31T09:00:00.000Z\",\"crop\":{\"id\":1,\"name\":\"Cải xanh\"}}") +
            "],\"inventory\":[{\"kind\":\"seed\",\"cropId\":1,\"quantity\":" + seeds + ",\"crop\":{\"id\":1,\"name\":\"Cải xanh\"}}," +
            "{\"kind\":\"produce\",\"cropId\":1,\"quantity\":7}]}");

        private static HttpResponse Sensors(string availability) => Ok(
            "{\"physicalPlotId\":\"" + PhysicalId + "\",\"imageUrl\":null,\"readings\":[" +
            "{\"metric\":\"temperature\",\"value\":27.5,\"unit\":\"C\"," +
            "\"measuredAt\":\"2026-12-31T08:29:50.000Z\",\"availability\":\"" + availability + "\",\"alertLevel\":\"warn\",\"simulated\":true}," +
            "{\"metric\":\"humidity\",\"value\":null,\"unit\":null,\"measuredAt\":null," +
            "\"availability\":\"no_data\",\"simulated\":false}," +
            "{\"metric\":\"metric_moi\",\"value\":1,\"unit\":\"x\",\"availability\":\"live\"}]}");

        private void Always(HttpResponse response) =>
            http.Handler = _ => Task.FromResult(response);

        private static FarmActionRequestDto Request(FarmActionType type, int? crop = null) =>
            new FarmActionRequestDto { virtual_plot_id = PlotId, action_type = type, crop_id = crop };

        [Test]
        public async Task GetPlots_MapsServerState_BySlot()
        {
            Always(State());
            List<VirtualPlotDto> plots = await service.GetPlotsAsync();

            Assert.AreEqual(4, plots.Count);
            Assert.IsNull(plots[0]);
            VirtualPlotDto plot = plots[2];
            Assert.AreEqual(PlotId, plot.virtual_plot_id);
            Assert.AreEqual(VirtualPlotStatus.Growing, plot.status);
            Assert.AreEqual("Cải xanh", plot.crop_name);
            Assert.AreEqual(80, plot.water_level);
            Assert.AreEqual(98, plot.health);
            Assert.AreEqual(50f, plot.progress_pct, 0.01f);
            Assert.AreEqual(2, plot.stage_no);
            Assert.AreEqual(PhysicalId, plot.physical_plot_id);
            Assert.AreEqual("Cải xanh", service.GetCropName(1));
            Assert.IsNull(service.GetCropName(9));
            Assert.AreEqual(3, await service.GetPlayerLevelAsync());
            Assert.AreEqual(4, await service.GetSeedCountAsync(1));
            Assert.AreEqual(7, await service.GetProduceCountAsync(1));
            Assert.AreEqual(0, await service.GetSeedCountAsync(2));
        }

        [Test]
        public async Task GetPlots_EmptyPlot_HasNoCropOrLink()
        {
            Always(State("empty"));
            VirtualPlotDto plot = (await service.GetPlotsAsync())[2];
            Assert.AreEqual(VirtualPlotStatus.Empty, plot.status);
            Assert.IsNull(plot.crop_id);
            Assert.IsNull(plot.physical_plot_id);
            Assert.IsNull(plot.planted_at);
        }

        [Test]
        public async Task GetPlots_GrowingPastReadyTime_IsHarvestable()
        {
            now = Planted.AddMinutes(60);
            Always(State());
            VirtualPlotDto plot = (await service.GetPlotsAsync())[2];
            Assert.AreEqual(VirtualPlotStatus.Harvestable, plot.status);
            Assert.AreEqual(4, plot.stage_no);
        }

        [Test]
        public async Task Plant_SendsContractBody_ThenReloadsState()
        {
            http.Handler = r => Task.FromResult(r.Method == "POST" ? Ok("{\"plot\":{}}") : State());
            FarmActionResultDto result = await service.ExecuteActionAsync(Request(FarmActionType.Plant, 1), "k1");

            Assert.IsTrue(result.success);
            Assert.AreEqual("http://test/game/actions/plant-crop", http.Requests[0].Url);
            Assert.AreEqual(
                "{\"plotId\":\"" + PlotId + "\",\"cropId\":1,\"idempotencyKey\":\"k1\"}",
                http.Requests[0].JsonBody);
            Assert.AreEqual(VirtualPlotStatus.Growing, result.updated_plot.status);
            Assert.AreEqual(4, result.remaining_seed_count);
        }

        [Test]
        public async Task Harvest_ReturnsQuantity_EvenIfReloadFails()
        {
            http.Handler = r => Task.FromResult(
                r.Method == "POST" ? Ok("{\"quantity\":3}") : FakeTransport.Reply(0));
            FarmActionResultDto result = await service.ExecuteActionAsync(Request(FarmActionType.Harvest), "k2");

            Assert.IsTrue(result.success);
            Assert.AreEqual(3, result.yield_quantity);
            Assert.IsNull(result.updated_plot);
            Assert.AreEqual(
                "{\"plotId\":\"" + PlotId + "\",\"idempotencyKey\":\"k2\"}", http.Requests[0].JsonBody);
        }

        [TestCase(FarmActionType.Water, "water-crop")]
        [TestCase(FarmActionType.Clear, "clear-crop")]
        public async Task WaterAndClear_AreSavedOnServer(FarmActionType type, string path)
        {
            http.Handler = r => Task.FromResult(r.Method == "POST" ? Ok("{\"status\":\"x\"}") : State());
            FarmActionResultDto result = await service.ExecuteActionAsync(Request(type), "k3");

            Assert.IsTrue(result.success);
            Assert.AreEqual(0, result.yield_quantity);
            Assert.AreEqual("http://test/game/actions/" + path, http.Requests[0].Url);
            Assert.AreEqual(
                "{\"plotId\":\"" + PlotId + "\",\"idempotencyKey\":\"k3\"}", http.Requests[0].JsonBody);
        }

        [TestCase(0, "", CronksErrorCodes.NetworkError)]
        [TestCase(400, "Không đủ hạt giống", CronksErrorCodes.NotEnoughItem)]
        [TestCase(400, "Ô đất không hợp lệ hoặc chưa trống", CronksErrorCodes.PlotNotReady)]
        [TestCase(400, "Loại cây trồng không tồn tại", CronksErrorCodes.ValidationError)]
        [TestCase(422, "Giống cây không khớp với lô trồng thật", CronksErrorCodes.BatchCropMismatch)]
        [TestCase(403, "", CronksErrorCodes.Forbidden)]
        [TestCase(500, "chi tiết nội bộ", CronksErrorCodes.ServerError)]
        public async Task Plant_MapsServerErrors(int status, string message, string expected)
        {
            Always(FakeTransport.Error(status, message));
            FarmActionResultDto result = await service.ExecuteActionAsync(Request(FarmActionType.Plant, 1), "k");
            Assert.IsFalse(result.success);
            Assert.AreEqual(expected, result.error_code);
        }

        [TestCase(CronksErrorCodes.NetworkError, true)]
        [TestCase(CronksErrorCodes.ServerError, true)]
        [TestCase(CronksErrorCodes.PlotNotReady, false)]
        public void Retry_ReusesKey_OnlyWhenResultIsUnknown(string errorCode, bool sameKey)
        {
            var keys = new ActionKeyTracker();
            string first = keys.KeyFor(Request(FarmActionType.Plant, 1));
            keys.Report(
                Request(FarmActionType.Plant, 1), first,
                new FarmActionResultDto { success = false, error_code = errorCode });

            Assert.AreEqual(sameKey, keys.KeyFor(Request(FarmActionType.Plant, 1)) == first);
            Assert.AreNotEqual(first, keys.KeyFor(Request(FarmActionType.Plant, 2)));
            Assert.AreNotEqual(first, keys.KeyFor(Request(FarmActionType.Water)));

            keys.Reset();
            Assert.AreNotEqual(first, keys.KeyFor(Request(FarmActionType.Plant, 1)));
        }

        [Test]
        public async Task PlayerName_ComesFromServerProfile()
        {
            Assert.IsNull(service.PlayerName);
            Always(State());
            await service.GetPlotsAsync();
            Assert.AreEqual("An", service.PlayerName);
        }

        [Test]
        public async Task LateOldState_DoesNotOverwriteNewerState()
        {
            var slow = new TaskCompletionSource<HttpResponse>();
            http.Handler = _ => slow.Task;
            Task<List<VirtualPlotDto>> oldPoll = service.GetPlotsAsync();
            Always(State("growing", 3));
            await service.GetPlotsAsync();

            slow.SetResult(State("empty", 4));
            Assert.AreEqual(VirtualPlotStatus.Growing, (await oldPoll)[2].status);
            Assert.AreEqual(3, await service.GetSeedCountAsync(1));
        }

        [Test]
        public async Task Sensors_KeepNoDataAndSimulated_AndSkipUnknownMetric()
        {
            Always(Sensors("live"));
            PhysicalPlotInfoDto info = await service.GetPhysicalPlotLatestAsync(PhysicalId);

            Assert.AreEqual(2, info.readings.Count);
            Assert.AreEqual(27.5, info.readings[0].value);
            Assert.AreEqual("2026-12-31T08:29:50.000Z", info.readings[0].measured_at);
            Assert.IsTrue(info.readings[0].simulated);
            Assert.AreEqual(AlertLevel.Warn, info.readings[0].alert_level);
            Assert.IsFalse(info.readings[0].alert_unknown);
            Assert.IsTrue(info.readings[1].alert_unknown);
            Assert.IsFalse(info.readings[1].has_value);
            Assert.AreEqual(DataAvailability.NoData, info.readings[1].availability);
        }

        [Test]
        public async Task Sensors_AreCached_ThenBecomeStaleWhenOffline()
        {
            Always(Sensors("live"));
            await service.GetPhysicalPlotLatestAsync(PhysicalId);
            await service.GetPhysicalPlotLatestAsync(PhysicalId);
            Assert.AreEqual(1, http.Requests.Count);

            now = now.AddSeconds(15);
            Always(FakeTransport.Reply(0));
            PhysicalPlotInfoDto info = await service.GetPhysicalPlotLatestAsync(PhysicalId);
            Assert.AreEqual(2, http.Requests.Count);
            Assert.AreEqual(DataAvailability.Stale, info.readings[0].availability);
            Assert.AreEqual(27.5, info.readings[0].value);
            Assert.IsTrue(info.readings[0].alert_unknown);

            now = now.AddSeconds(15);
            Always(FakeTransport.Error(403, ""));
            Assert.IsNull(await service.GetPhysicalPlotLatestAsync(PhysicalId));
        }

        [Test]
        public async Task Link_SendsKeyAndBody_ThenReloadsState()
        {
            http.Handler = r => Task.FromResult(r.Method == "GET" ? State() : Ok("{\"id\":\"x\"}"));
            FarmActionResultDto linked = await service.SetPlotLinkAsync(PlotId, PhysicalId, "k4");
            await service.SetPlotLinkAsync(PlotId, null, "k5");

            Assert.IsTrue(linked.success);
            Assert.AreEqual(PhysicalId, linked.updated_plot.physical_plot_id);
            Assert.AreEqual("POST", http.Requests[0].Method);
            Assert.AreEqual("http://test/game/plots/" + PlotId + "/link-iot", http.Requests[0].Url);
            Assert.AreEqual("{\"physicalPlotId\":\"" + PhysicalId + "\"}", http.Requests[0].JsonBody);
            Assert.AreEqual("k4", http.Requests[0].IdempotencyKey);
            Assert.AreEqual("DELETE", http.Requests[2].Method);
            Assert.IsNull(http.Requests[2].JsonBody);
            Assert.AreEqual("k5", http.Requests[2].IdempotencyKey);

            Always(FakeTransport.Error(422, "Ô thật này không cho phép kết nối"));
            Assert.AreEqual(
                CronksErrorCodes.PlotNotReady,
                (await service.SetPlotLinkAsync(PlotId, PhysicalId, "k6")).error_code);
        }

        [Test]
        public async Task LinkablePlots_AreReadFromList()
        {
            Always(Ok("[{\"id\":\"p1\",\"code\":\"A1\",\"name\":\"Luống A1\"},{\"id\":\"p2\",\"code\":\"A2\",\"name\":null}]"));
            List<LinkablePlotDto> plots = await service.GetLinkablePlotsAsync();
            Assert.AreEqual("Luống A1", plots[0].name);
            Assert.AreEqual("A2", plots[1].name);
        }

        private GameProgressService Progress()
        {
            var session = new TokenSession(new MemoryTokenStore());
            session.Begin(new AuthTokens { accessToken = "a", refreshToken = "r" }, false);
            return new GameProgressService(new ApiClient(http, session, "http://test"));
        }

        private static HttpResponse Saved(int version, string plotId) => Ok(
            "{\"version\":" + version + ",\"data\":{\"webPortal\":{}" +
            (plotId == null ? "" : ",\"unityGame\":{\"selectedPlotId\":\"" + plotId + "\"}") + "}}");

        [Test]
        public async Task Progress_FirstSave_SendsVersionZero_AndSkipsUnchanged()
        {
            http.Handler = r => Task.FromResult(r.Method == "GET" ? Saved(0, null) : Saved(1, PlotId));
            GameProgressService progress = Progress();
            await progress.LoadAsync();
            Assert.IsNull(progress.SavedPlotId);

            await progress.SaveSelectedPlotAsync(PlotId);
            Assert.AreEqual(PlotId, progress.SavedPlotId);
            StringAssert.StartsWith(
                "{\"version\":0,\"data\":{\"unityGame\":{\"selectedPlotId\":\"" + PlotId + "\"}},\"clientTime\":",
                http.Requests[1].JsonBody);

            await progress.SaveSelectedPlotAsync(PlotId);
            Assert.AreEqual(2, http.Requests.Count);
        }

        [Test]
        public async Task Progress_Conflict_ReloadsVersion_ThenRetriesOnce()
        {
            int version = 3;
            http.Handler = r =>
            {
                if (r.Method == "GET") return Task.FromResult(Saved(version++, null));
                return Task.FromResult(r.JsonBody.StartsWith("{\"version\":4,")
                    ? Saved(5, PlotId)
                    : FakeTransport.Error(409, "x"));
            };
            GameProgressService progress = Progress();
            await progress.SaveSelectedPlotAsync(PlotId);
            Assert.AreEqual(PlotId, progress.SavedPlotId);
            Assert.AreEqual(4, http.Requests.Count);
        }

        [Test]
        public void Label_ShowsValuesAndOldestMeasuredTime()
        {
            var readings = new List<SensorReadingDto>
            {
                Reading(SensorMetric.Temperature, 27.5, "2026-12-31T08:29:50Z"),
                Reading(SensorMetric.Humidity, 70, "2026-12-31T08:29:40Z")
            };
            DateTime measured = new DateTime(2026, 12, 31, 8, 29, 40, DateTimeKind.Utc).ToLocalTime();

            Assert.AreEqual($"27.5°C  70%\n{measured:HH\\:mm\\:ss}", PlotIotLabel.Format(readings, measured));
            Assert.AreEqual(
                "27.5°C  70%\n" + measured.ToString(
                    "dd/MM HH:mm", System.Globalization.CultureInfo.InvariantCulture),
                PlotIotLabel.Format(readings, measured.AddDays(1)));

            readings[1].has_value = false;
            readings[0].simulated = true;
            StringAssert.StartsWith("27.5°C  --*\n", PlotIotLabel.Format(readings, measured));
            Assert.AreEqual("Chưa có số đo", PlotIotLabel.Format(new List<SensorReadingDto>(), measured));
        }

        private static SensorReadingDto Reading(SensorMetric metric, double value, string at) =>
            new SensorReadingDto
            {
                metric = metric, has_value = true, value = value, measured_at = at,
                availability = DataAvailability.Live
            };
    }
}
