# iot-service

OSD-10: gói tin MQTT, ánh xạ ô ảo-thật và script giả lập cảm biến. Hypertable nằm trong `db/database.sql`.

- [Gói tin MQTT](docs/mqtt-contract.md)
- [Ánh xạ ô đất ảo-thật](docs/plot-mapping.md)

## Chạy

Cần Docker và Node.js 20.12 trở lên. Ở thư mục gốc của repo:

```bash
docker compose up -d --wait db mosquitto
cd services/iot-service
npm ci
npm run seed:mock   # 3 ô thật và 3 thiết bị mẫu, khớp mock/devices.json
npm run mock        # mỗi 10 giây gửi một lượt, Ctrl+C để dừng
```

Xem tin đang gửi:

```bash
docker exec cronks-mosquitto mosquitto_sub -t "cronks/v1/#" -v
```

Mock chỉ gửi lên MQTT. Worker ghi số đo vào DB chưa có.

Nếu DB được tạo từ bản `database.sql` cũ, seed có thể báo thiếu bảng: Docker chỉ chạy file này khi volume còn trống.

## Tình huống giả lập

```bash
npm run mock -- --scenario drought --interval 2
npm run mock -- --scenario duplicate --count 1 --device MOCK-A1-01
npm run mock -- --help
```

Muốn thử dữ liệu cũ (stale) hoặc thiết bị mất kết nối thì dừng mock.

## Test

```bash
npm test            # cần DB; mọi thay đổi được rollback
npm run test:mqtt   # cần Mosquitto
```

CI chỉ chạy `npm test` vì job `iot-service-ci` chưa có Mosquitto.
