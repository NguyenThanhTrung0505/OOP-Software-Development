# iot-service

Nhận số đo cảm biến qua MQTT, lưu vào TimescaleDB, cung cấp API đọc và xuất dữ liệu. Hypertable nằm trong `db/database.sql`.

- [Gói tin MQTT](docs/mqtt-contract.md)
- [Ánh xạ ô đất ảo-thật](docs/plot-mapping.md)

## Chạy

Cần Docker và Node.js 20.12 trở lên. Ở thư mục gốc của repo:

```bash
docker compose up -d --wait db redis mosquitto
cd services/iot-service
npm ci
npm run seed:mock   # 3 ô thật và 3 thiết bị mẫu, khớp mock/devices.json
npm start           # API ở cổng 3002 và worker MQTT
npm run mock        # ở cửa sổ khác: mỗi 10 giây gửi một lượt, Ctrl+C để dừng
```

Xem tin đang gửi:

```bash
docker exec cronks-mosquitto mosquitto_sub -t "cronks/v1/#" -v
```

Tin bị từ chối nằm trong bảng `cronks_iot.ingestion_errors`.

Nếu DB được tạo từ bản `database.sql` cũ, seed có thể báo thiếu bảng: Docker chỉ chạy file này khi volume còn trống.

## API

Đường dẫn đầy đủ là `/api/v1/iot/...`, chi tiết trong `contracts/openapi.yaml`.

| GET | Ai dùng được |
| --- | --- |
| `/physical-plots?limit&cursor` | Mọi tài khoản |
| `/plots/{plotId}/latest` | Người chơi đã liên kết, nông dân phụ trách, admin |
| `/plots/{plotId}/readings?metric&from&to&bucket` | Như trên |
| `/export?format&from&to&plotId&metric` | Nông dân (ô mình phụ trách), admin |

Service tin header `x-user-id` và `x-user-role` do Gateway gửi, vì vậy không mở cổng này ra ngoài. Gọi thử khi chưa qua Gateway:

```bash
curl -H "x-user-id: 10000000-0000-4000-8000-000000000001" -H "x-user-role: admin" http://localhost:3002/api/v1/iot/physical-plots
```

Số đo cũ hơn `game_config.iot_stale_after_sec` giây (mặc định 600) được trả là `stale`.

`alertLevel` (`ok`, `warn`, `critical`) so số đo `live` với `sensor_thresholds` của giống đang trồng ở ô thật. Không đủ dữ liệu để đánh giá thì trả `null`. Ánh sáng dưới ngưỡng cũng trả `null`, vì không phân biệt được với ban đêm.

## Cấu hình

Đặt trong `services/iot-service/.env`, tất cả đều có mặc định.

| Biến | Mặc định |
| --- | --- |
| `PORT` | `3002`, khớp `IOT_SERVICE_URL` của Gateway |
| `DATABASE_URL`, `REDIS_URL`, `MQTT_BROKER_URL` | Khớp `docker-compose.yml` |
| `MQTT_USERNAME`, `MQTT_PASSWORD` | Trống |
| `MQTT_CLIENT_ID` | `cronks-iot-worker`. Hai worker cùng mã sẽ ngắt kết nối của nhau |
| `DEDUP_TTL_SEC` | `86400` |
| `PLOT_ID_KIND` | `physical` (hoặc `virtual`) |
| `EXPORT_MAX_ROWS` | `100000` |

## Tình huống giả lập

```bash
npm run mock -- --scenario drought --interval 2
npm run mock -- --scenario duplicate --count 1 --device MOCK-A1-01
npm run mock -- --help
```

Muốn thử dữ liệu cũ (stale) hoặc thiết bị mất kết nối thì dừng mock.

## Test

```bash
npm test            # cần DB và Redis
npm run test:mqtt   # cần thêm Mosquitto; tắt npm start và mock trước khi chạy
```

CI chỉ chạy `npm test` vì job `iot-service-ci` chưa có Mosquitto.
