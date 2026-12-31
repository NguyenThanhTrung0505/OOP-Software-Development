using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Cronks.Data;
using Cronks.Services;
using Cronks.UI;
using UnityEngine;

namespace Cronks.Gameplay
{
    /// <summary>
    /// OSD-18: nhãn nhiệt độ, độ ẩm và giờ đo cuối nằm ngay trên ô đất ảo.
    /// </summary>
    public class PlotIotLabel : MonoBehaviour
    {
        private static readonly Color LiveColor = Color.white;
        private static readonly Color OldColor = new Color(0.75f, 0.75f, 0.75f, 1f);

        private TextMesh text;

        public string Text => text.text;

        public static PlotIotLabel Create(Transform plot)
        {
            var root = new GameObject("IotLabel");
            root.transform.SetParent(plot, false);
            root.transform.localPosition = new Vector3(0f, -0.36f, 0f);
            var label = root.AddComponent<PlotIotLabel>();
            label.Build();
            label.Hide();
            return label;
        }

        public void Hide() => gameObject.SetActive(false);

        public void Show(PhysicalPlotInfoDto info)
        {
            List<SensorReadingDto> readings = info?.readings ?? new List<SensorReadingDto>();
            text.text = Format(readings, DateTime.Now);
            text.color = Overall(readings) == DataAvailability.Live ? LiveColor : OldColor;
            gameObject.SetActive(true);
        }

        /// <summary>Live chỉ khi mọi số đo hiện có đều live.</summary>
        public static DataAvailability Overall(List<SensorReadingDto> readings)
        {
            List<SensorReadingDto> measured = readings.Where(r => r.has_value).ToList();
            if (measured.Count == 0) return DataAvailability.NoData;
            return measured.All(r => r.availability == DataAvailability.Live)
                ? DataAvailability.Live
                : DataAvailability.Stale;
        }

        /// <summary>
        /// Dòng 1: nhiệt độ và độ ẩm không khí. Dòng 2: giờ đo theo giờ địa phương,
        /// kèm ngày nếu không phải hôm nay. Dấu * là số đo từ thiết bị giả lập.
        /// </summary>
        public static string Format(List<SensorReadingDto> readings, DateTime localNow)
        {
            SensorReadingDto temperature = Find(readings, SensorMetric.Temperature);
            SensorReadingDto humidity = Find(readings, SensorMetric.Humidity);
            if (temperature == null && humidity == null)
                return "Chưa có số đo";

            string first = $"{Value(temperature, "°C")}  {Value(humidity, "%")}";
            var shown = new[] { temperature, humidity }.Where(r => r != null).ToList();
            string mark = shown.Any(r => r.simulated) ? "*" : string.Empty;

            // Hai số đo lệch giờ nhau thì ghi giờ cũ hơn, để không nói quá độ mới.
            DateTime? measured = null;
            foreach (SensorReadingDto r in shown)
            {
                if (GameApiMapper.TryParseUtc(r.measured_at, out DateTime utc) &&
                    (measured == null || utc < measured))
                    measured = utc;
            }
            if (measured == null)
                return first + mark;

            DateTime local = measured.Value.ToLocalTime();
            string time = local.ToString(
                local.Date == localNow.Date ? "HH:mm:ss" : "dd/MM HH:mm",
                CultureInfo.InvariantCulture);
            return $"{first}{mark}\n{time}";
        }

        private static SensorReadingDto Find(List<SensorReadingDto> readings, SensorMetric metric) =>
            readings.Find(r => r.metric == metric && r.has_value);

        private static string Value(SensorReadingDto reading, string unit) =>
            reading == null
                ? "--"
                : reading.value.ToString("0.#", CultureInfo.InvariantCulture) + unit;

        private void Build()
        {
            var background = new GameObject("Background").AddComponent<SpriteRenderer>();
            background.transform.SetParent(transform, false);
            background.transform.localScale = new Vector3(1.04f, 0.4f, 1f);
            Texture2D pixel = Texture2D.whiteTexture;
            background.sprite = Sprite.Create(
                pixel, new Rect(0, 0, pixel.width, pixel.height), new Vector2(0.5f, 0.5f), pixel.width);
            background.color = new Color(0.05f, 0.09f, 0.14f, 0.78f);
            background.sortingOrder = 7;

            var textObject = new GameObject("Text");
            textObject.transform.SetParent(transform, false);
            textObject.transform.localPosition = new Vector3(0f, 0.03f, 0f);
            text = textObject.AddComponent<TextMesh>();
            text.font = CronksUiFactory.GetDefaultFont();
            text.fontSize = 48;
            text.characterSize = 0.032f;
            text.anchor = TextAnchor.MiddleCenter;
            text.alignment = TextAlignment.Center;
            var meshRenderer = textObject.GetComponent<MeshRenderer>();
            meshRenderer.sharedMaterial = text.font.material;
            meshRenderer.sortingOrder = 8;
        }
    }
}
