# Gói tin MQTT v1

Tên trường, đơn vị và khoảng hợp lệ theo mục 9 "Hợp đồng kỹ thuật chung". Code kiểm tra: `parseTelemetry` trong [`src/mqtt/telemetry.contract.js`](../src/mqtt/telemetry.contract.js).

Nền tảng IoT thật chưa được xác nhận. Nếu họ gửi định dạng khác, viết adapter đổi sang gói tin này.

## Topic

| Topic | QoS | Retain | Nội dung |
| --- | --- | --- | --- |
| `cronks/v1/devices/{device_code}/telemetry` | 1 | không | Số đo |
| `cronks/v1/devices/{device_code}/status` | 1 | có | `online` / `offline`, đồng thời là Last Will |

Unity và web không kết nối broker.

## Telemetry

```json
{
  "msg_id": "7d9f3c1e-3a52-4c0e-9f0b-0a4b7a5f1c11",
  "device_code": "MOCK-A1-01",
  "time": "2026-12-24T08:00:00.000Z",
  "readings": [
    { "metric": "temperature", "value": 28.1, "unit": "C", "quality": "good" },
    { "metric": "soil_moisture", "value": 43, "unit": "%" }
  ]
}
```

| Trường | Ghi chú |
| --- | --- |
| `msg_id` | Chuỗi, giữ nguyên khi gửi lại |
| `device_code` | Khớp `iot_devices.device_code` và khớp topic |
| `time` | Giờ **đo**, UTC, kết thúc bằng `Z` |
| `readings[]` | Mỗi metric một lần. Bên nhận tách mỗi phần tử thành một dòng `sensor_readings` |
| `readings[].quality` | Không bắt buộc: `good` (mặc định), `suspect`, `estimated` |

| Metric | Đơn vị | Khoảng hợp lệ |
| --- | --- | --- |
| `temperature` | `C` | −10 đến 60 |
| `humidity` | `%` | 0 đến 100 |
| `soil_moisture` | `%` | 0 đến 100 |
| `light` | `lux` | 0 đến 200000 |
| `ph` | `pH` | 0 đến 14 |
| `ec` | `mS/cm` | 0 đến 20 |

Ô thật không nằm trong tin: tra từ `iot_devices.physical_plot_id`. Dữ liệu giả nhận biết qua `iot_devices.settings.simulated`.

## Status

```json
{ "device_code": "MOCK-A1-01", "status": "offline" }
```

Tin không có thời gian vì Last Will được soạn từ lúc kết nối; bên nhận dùng giờ nhận. Thiết bị `online` vẫn có thể có số đo cũ.

## Bên nhận xử lý thế nào

| Tình huống | Kết quả (`ingestion_errors.error_type`) |
| --- | --- |
| JSON hỏng | Bỏ cả tin, `invalid_json` |
| Sai schema, `device_code` khác topic | Bỏ cả tin, `schema_error` |
| `time` vượt giờ máy chủ quá 60 giây | Bỏ cả tin, `other` |
| Một số đo ngoài khoảng / sai đơn vị / lặp metric | Chỉ bỏ số đo đó, `out_of_range` / `schema_error` / `duplicate` |
| Không có `device_code` trong DB | Bỏ cả tin, `unknown_device` |
| Thiết bị chưa gắn ô thật | Bỏ cả tin, `unmapped_plot` |
| Trùng (thiết bị, metric, `time`) | Giữ bản đầu tiên |
| Tin đến muộn | Ghi lịch sử, không ghi đè `sensor_latest` |

`parseTelemetry` xử lý bốn dòng đầu. Phần còn lại cần DB và thuộc worker ingest, chưa làm trong OSD-10. Worker dùng hai câu dưới đây trong cùng transaction.

Tham số `time, device_id, physical_plot_id, metric, value, unit, quality, msg_id`:

```sql
INSERT INTO cronks_iot.sensor_readings
  (time, device_id, physical_plot_id, metric, value, unit, quality, msg_id)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
ON CONFLICT (device_id, metric, time) DO NOTHING
```

Tham số `time, device_id, physical_plot_id, metric, value, unit`:

```sql
INSERT INTO cronks_iot.sensor_latest AS l
  (measured_at, device_id, physical_plot_id, metric, value, unit)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (device_id, metric) DO UPDATE SET
  measured_at = EXCLUDED.measured_at, physical_plot_id = EXCLUDED.physical_plot_id,
  value = EXCLUDED.value, unit = EXCLUDED.unit, received_at = now()
WHERE EXCLUDED.measured_at > l.measured_at
```

## Cần nhóm chốt

- Phần thêm so với mục 9: tên topic, `quality`, và việc gom nhiều số đo vào `readings`.
- Chống lặp bằng khoá chính. `msg_id` được lưu nhưng chưa có ràng buộc riêng (Q-20).
- Lệch giờ tương lai tối đa 60 giây (Q-20).
- `suspect` và `estimated` có tác động lên cây hay không (Q-21). `sensor_latest` hiện không có cột `quality` (Q-35).
