using System;
using System.Collections.Generic;

namespace Cronks.Network
{
    // OSD-18: model của nhóm /game, /catalog và /iot theo contracts/openapi.yaml.
    // JsonUtility đổi null thành giá trị mặc định (chuỗi rỗng, 0, object rỗng), nên
    // nơi sử dụng phải dựa vào status/availability chứ không dựa vào số 0.

    [Serializable]
    public class GameStateData
    {
        public PlayerProfileData profile;
        public List<GamePlotData> plots;
        public List<InventoryItemData> inventory;
    }

    [Serializable]
    public class PlayerProfileData
    {
        public string displayName;
        public int level;
    }

    [Serializable]
    public class GamePlotData
    {
        public string id;
        public int slotIndex;
        public string physicalPlotId;
        public int cropId;
        public string status;
        public string plantedAt;
        public int stageNo;

        // Cột numeric của Postgres: Core trả chuỗi "80.00", hợp đồng ghi number.
        // Kiểu string đọc được cả hai.
        public string waterLevel;
        public string health;

        public int delayMinutes;
        public string lastWateredAt;
        public string harvestReadyAt;
        public CropData crop;
    }

    [Serializable]
    public class CropData
    {
        public int id;
        public string name;
        public int growthMinutes;
        public int waterIntervalMin;
        public int yieldMin;
        public int yieldMax;
        public int unlockLevel;
    }

    [Serializable]
    public class InventoryItemData
    {
        public string kind;
        public int cropId;
        public int quantity;
        public CropData crop;
    }

    [Serializable]
    public class PlantCropRequest
    {
        public string plotId;
        public int cropId;
        public string idempotencyKey;
    }

    /// <summary>Body chung của harvest-crop, water-crop và clear-crop.</summary>
    [Serializable]
    public class PlotActionRequest
    {
        public string plotId;
        public string idempotencyKey;
    }

    /// <summary>Chỉ có quantity khi thu hoạch, gieo hạt thì bằng 0.</summary>
    [Serializable]
    public class GameActionData
    {
        public int quantity;
    }

    [Serializable]
    public class LinkPlotRequest
    {
        public string physicalPlotId;
    }

    [Serializable]
    public class PhysicalPlotData
    {
        public string id;
        public string code;
        public string name;
    }

    [Serializable]
    public class GameProgressData
    {
        public int version;
        public ProgressContent data;
    }

    /// <summary>Unity chỉ đọc và ghi khoá của mình, máy chủ giữ nguyên các khoá khác.</summary>
    [Serializable]
    public class ProgressContent
    {
        public UnityProgress unityGame;
    }

    [Serializable]
    public class UnityProgress
    {
        public string selectedPlotId;
    }

    [Serializable]
    public class SaveProgressRequest
    {
        public int version;
        public ProgressContent data;
        public string clientTime;
    }

    [Serializable]
    public class PlotLatestData
    {
        public string physicalPlotId;
        public string imageUrl;
        public string imageUpdatedAt;
        public List<PlotReadingData> readings;
    }

    [Serializable]
    public class PlotReadingData
    {
        public string metric;
        public double value;
        public string unit;
        public string measuredAt;
        public string availability;
        public string alertLevel; // rỗng khi máy chủ chưa đánh giá được
        public bool simulated;
    }
}
