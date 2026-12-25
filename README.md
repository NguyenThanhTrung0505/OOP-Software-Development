# Cronks

Cronks là hệ thống game nông trại kết hợp mô phỏng canh tác ảo, quản lý nông trại vật lý,
chỉ số cảm biến IoT, marketplace và AI merchant. Dự án gồm ứng dụng Unity, Web portal,
API Gateway và các dịch vụ nghiệp vụ.

## Nội dung

- [Kiến trúc](#kiến-trúc)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Yêu cầu môi trường](#yêu-cầu-môi-trường)
- [Chạy bằng Docker](#chạy-bằng-docker)
- [Chạy API Gateway](#chạy-api-gateway)
- [Biến môi trường](#biến-môi-trường)
- [API và OpenAPI](#api-và-openapi)
- [Cơ sở dữ liệu](#cơ-sở-dữ-liệu)
- [Xác thực và phân quyền](#xác-thực-và-phân-quyền)
- [Chạy tài liệu LaTeX](#chạy-tài-liệu-latex)
- [Kiểm tra dự án](#kiểm-tra-dự-án)
- [Trạng thái triển khai](#trạng-thái-triển-khai)

## Kiến trúc

```text
Unity / Web portal
        |
        v
API Gateway (/api/v1)
        |
        +--> Core/Market Service
        +--> IoT Service
        +--> AI Merchant Service
        |
PostgreSQL + TimescaleDB
Redis
Mosquitto MQTT
```

API Gateway chạy bằng Node.js/Express, chịu trách nhiệm xác thực, OTP, OAuth,
refresh token, RBAC mức vai trò, giới hạn request và truy vết request.
Luật nghiệp vụ game, thị trường, IoT và AI nằm trong các service tương ứng.

## Cấu trúc thư mục

```text
contracts/openapi.yaml       Hợp đồng REST API
db/database.sql              Lược đồ PostgreSQL và TimescaleDB
docker-compose.yml           DB, Redis, Mosquitto, Prism
docs-latex/                  Tài liệu kỹ thuật LaTeX
infra/mosquitto/config/      Cấu hình Mosquitto
services/api-gateway/        API Gateway Node.js/Express
services/core-market-service/
services/iot-service/
services/ai-merchant-service/
clients/unity-game/
clients/web-portal/
```

## Yêu cầu môi trường

- Node.js 20 hoặc mới hơn
- npm
- Docker Desktop hoặc Docker Engine
- PostgreSQL/TimescaleDB không bắt buộc nếu chạy qua Docker
- MiKTeX/TeX Live nếu muốn xuất tài liệu LaTeX

## Chạy bằng Docker

Docker Compose hiện có các service hạ tầng:

- PostgreSQL + TimescaleDB: cổng `5433`
- Redis: cổng `6379`
- Mosquitto MQTT: cổng `1883` và `9001`
- Prism mock API: cổng `4010`, chạy bằng profile `mock`

Khởi động cơ sở hạ tầng:

```powershell
docker compose up -d db redis mosquitto
```

Khởi động mock API:

```powershell
docker compose --profile mock up -d mock-api
```

Dừng các service:

```powershell
docker compose down
```

Xóa volume dữ liệu nếu muốn khởi tạo lại toàn bộ database:

```powershell
docker compose down -v
docker compose up -d db redis mosquitto
```

Lưu ý: Docker Compose trong trạng thái hiện tại chưa khai báo
`api-gateway`, `core-market-service`, `iot-service` hoặc
`ai-merchant-service`. Các service này phải chạy riêng cho đến khi
Docker Compose được bổ sung đầy đủ.

## Chạy API Gateway

```powershell
cd services/api-gateway
npm install
Copy-Item .env.example .env
npm run dev
```

Cổng mặc định được lấy từ `PORT` trong `.env`. Nếu `.env` đặt
`PORT=3000` thì Gateway chạy tại:

```text
http://localhost:3000/api/v1
```

Hợp đồng OpenAPI hiện khai báo server local là `http://localhost:3000/api/v1`.
Khi chạy thực tế, cần đặt `PORT` và server URL trùng nhau.

Ví dụ chạy bằng cổng 3000:

```dotenv
PORT=3000
```

```text
http://localhost:3000/api/v1
```

Chạy một lần bằng Node thay vì nodemon:

```powershell
npm start
```

## Biến môi trường

File mẫu Gateway nằm tại `services/api-gateway/.env.example`.

Các nhóm biến chính:

| Nhóm             | Biến                                                                      |
| ---------------- | ------------------------------------------------------------------------- |
| Server           | `PORT`, `CORS_ORIGINS`                                                    |
| PostgreSQL       | `DATABASE_URL`                                                            |
| Redis            | `REDIS_URL`                                                               |
| JWT              | `ACCESS_TOKEN_SECRET`, `ACCESS_TOKEN_EXPIRES`                             |
| Refresh          | `REFRESH_TOKEN_EXPIRES`                                                   |
| Mật khẩu         | `BCRYPT_ROUNDS`                                                           |
| OTP              | `OTP_LENGTH`, `OTP_EXPIRES_IN`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN` |
| Khóa đăng nhập   | `MAX_FAILED_LOGIN_ATTEMPTS`, `ACCOUNT_LOCK_DURATION`                      |
| Email            | `EMAIL_USER`, `EMAIL_PASS`                                                |
| Google OAuth     | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`         |
| Service proxy    | `CORE_SERVICE_URL`, `IOT_SERVICE_URL`, `AI_MERCHANT_URL`                  |
| Giới hạn request | `AUTH_RATE_MAX`, `WINDOWMS`, `GLOBAL_RATE_MAX`, `GLOBAL_TIME`             |

Đảm bảo mật khẩu trong `DATABASE_URL` của Gateway trùng với thông tin PostgreSQL
trong Docker Compose. Mặc định Docker Compose dùng:

```text
Database: cronks_db
User: cronks
Password: cronks_secret
Port: 5433
```

Ví dụ:

```dotenv
DATABASE_URL=postgresql://cronks:cronks_secret@localhost:5433/cronks_db
```

Không commit secret thực tế hoặc file `.env`.

## API và OpenAPI

Hợp đồng REST nằm tại:

```text
contracts/openapi.yaml
```

Phiên bản hiện tại: `0.2.0`, trạng thái `draft`.

Các nhóm endpoint chính:

| Nhóm                      | Endpoint                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------- |
| Hệ thống                  | `/health`                                                                          |
| Auth                      | `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`                   |
| OTP                       | `/auth/verify-email`, `/auth/resend-otp`                                           |
| Mật khẩu                  | `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password`           |
| Google OAuth              | `/auth/google`, `/auth/google/callback`                                            |
| User                      | `/auth/me`                                                                         |
| Game                      | `/game/state`, `/game/plots`, `/game/inventory`, `/game/progress`, `/game/actions` |
| Catalog                   | `/catalog/crops`                                                                   |
| Quest                     | `/quests/*`                                                                        |
| IoT                       | `/iot/physical-plots`, `/iot/plots/{plotId}/latest`                                |
| Marketplace/Redemption/AI | Khung `tbd`, chưa chốt schema chi tiết                                             |

Prefix chuẩn của Gateway:

```text
/api/v1
```

Mock API:

```text
http://localhost:4010
```

Prism mount OpenAPI trực tiếp ở gốc, không tự thêm `/api/v1`.

Xác thực Bearer:

```http
Authorization: Bearer <accessToken>
```

Envelope thành công của implementation hiện tại:

```json
{
    "status": "success",
    "message": "OK",
    "statusCode": 200,
    "data": {}
}
```

Envelope lỗi công khai:

```json
{
    "status": "error",
    "statusCode": 400,
    "message": "Dữ liệu không hợp lệ"
}
```

OpenAPI hiện khai báo cùng envelope này. Trường `stack` có thể xuất hiện
khi chạy/development nhưng không thuộc hợp đồng công khai.

## Cơ sở dữ liệu

Database được khởi tạo từ `db/database.sql`.

Các đặc điểm chính:

- PostgreSQL/TimescaleDB
- Hai schema: `cronks_core` và `cronks_iot`
- 44 bảng nghiệp vụ và dữ liệu cảm biến
- UUID cho thực thể chính
- Enum cho vai trò, trạng thái và loại giao dịch
- Ledger cho coin, XP và inventory
- Refresh token lưu SHA-256
- Hypertable cho dữ liệu đọc cảm biến

Nạp lại schema:

```powershell
docker compose down -v
docker compose up -d db
```

Kết nối database thủ công:

```powershell
docker exec -it cronks-db psql -U cronks -d cronks_db
```

## Xác thực và phân quyền

### Access token

- JWT HS256
- Claim `sub`: UUID người dùng
- Claim `role`: `player`, `farmer` hoặc `admin`
- Thời hạn cấu hình bằng `ACCESS_TOKEN_EXPIRES`

### Refresh token

- Chuỗi ngẫu nhiên được sinh bằng `crypto.randomBytes(64)`
- Database chỉ lưu SHA-256
- Một chuỗi session thuộc một `familyId`
- Refresh token cũ bị thu hồi và thay bằng token mới
- Dùng lại token đã thu hồi sẽ thu hồi toàn bộ family

### RBAC

Các vai trò hiện tại:

| Vai trò  | Quyền                                            |
| -------- | ------------------------------------------------ |
| `player` | Người chơi game, task, market và profile         |
| `farmer` | Khu đất, lô trồng và dữ liệu IoT được phép       |
| `admin`  | Tạo tài khoản quản trị và tài khoản được quản lý |

RBAC mức route hiện có ví dụ tại `/auth/admin/register`.
Quyền theo tài nguyên cụ thể phải do service nghiệp vụ kiểm tra.

### Google OAuth

Luồng Google hiện dùng PKCE:

```text
GET /api/v1/auth/google
    -> Redirect Google
    -> /api/v1/auth/google/callback
    -> Redirect về frontend
```

Cookie OAuth state và refresh token dùng HTTP-only.

## Chạy tài liệu LaTeX

Tài liệu nằm trong `docs-latex/`.

```powershell
cd docs-latex
pdflatex -interaction=nonstopmode -halt-on-error main.tex
pdflatex -interaction=nonstopmode -halt-on-error main.tex
```

File kết quả:

```text
docs-latex/main.pdf
```

## Kiểm tra dự án

Kiểm tra hợp đồng OpenAPI:

```powershell
npx --yes @apidevtools/swagger-cli validate contracts/openapi.yaml
```

Kiểm tra schema SQL bằng Docker:

```powershell
docker compose up -d db
docker exec -i cronks-db psql -U cronks -d cronks_db -v ON_ERROR_STOP=1 -f /dev/stdin < db/database.sql
```

API Gateway hiện chưa có test suite. Script `npm test` sẽ trả thông báo
chưa có test cho đến khi test được bổ sung.
