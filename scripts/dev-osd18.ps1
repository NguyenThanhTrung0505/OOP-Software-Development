# OSD-18: dựng toàn bộ backend cho Unity trên máy dev (DB, Redis, MQTT, 3 service, cảm biến giả lập).
# Chạy:  powershell -ExecutionPolicy Bypass -File scripts\dev-osd18.ps1
# Thêm -SetupOnly để chỉ chuẩn bị .env và dữ liệu, không mở các service.
param([switch]$SetupOnly)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$dbUrl = 'postgresql://cronks:cronks_secret@localhost:5433/cronks_db'

function Assert-Ok($step) { if ($LASTEXITCODE -ne 0) { throw "Lỗi ở bước: $step" } }
function Write-EnvFile($path, $lines) {
    # Không ghi đè cấu hình có sẵn.
    if (Test-Path $path) { return }
    [IO.File]::WriteAllLines($path, [string[]]$lines)
    Write-Host "Đã tạo $path"
}
function Invoke-SqlFile($file) {
    docker cp "$root\db\$file" "cronks-db:/tmp/$file"; Assert-Ok "copy $file"
    docker exec cronks-db psql -q -U cronks -d cronks_db -v ON_ERROR_STOP=1 -o /dev/null -f "/tmp/$file"; Assert-Ok $file
}

$gateway = "$root\services\api-gateway"
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = -join ($bytes | ForEach-Object { $_.ToString('x2') })
$lines = Get-Content "$gateway\.env.example" -Encoding UTF8 | ForEach-Object {
    if ($_ -match '^DATABASE_URL=') { "DATABASE_URL=$dbUrl" }
    elseif ($_ -match '^ACCESS_TOKEN_SECRET=') { "ACCESS_TOKEN_SECRET=$secret" }
    else { $_ }
}
Write-EnvFile "$gateway\.env" $lines
Write-EnvFile "$root\services\core-market-service\.env" @('PORT=3001', "DATABASE_URL=$dbUrl")

foreach ($name in 'api-gateway', 'core-market-service', 'iot-service') {
    if (-not (Test-Path "$root\services\$name\node_modules\express")) {
        Push-Location "$root\services\$name"
        try { npm.cmd ci --no-audit --no-fund; Assert-Ok "npm ci $name" } finally { Pop-Location }
    }
}

Push-Location $root
try { docker compose up -d --wait db redis mosquitto; Assert-Ok 'docker compose' } finally { Pop-Location }

$crops = docker exec cronks-db psql -tA -U cronks -d cronks_db -c 'SELECT count(*) FROM cronks_core.crop_catalog'
Assert-Ok 'đọc database'
if ([int]$crops -eq 0) { Invoke-SqlFile 'database_data.sql' }
Push-Location "$root\services\iot-service"
try { npm.cmd run --silent seed:mock; Assert-Ok 'seed:mock' } finally { Pop-Location }
Invoke-SqlFile 'dev_player.sql'

if (-not $SetupOnly) {
    foreach ($job in @(
            @('core-market-service', 'npx tsx server.js'),
            @('iot-service', 'npm start'),
            @('api-gateway', 'npx tsx server.js'),
            @('iot-service', 'npm run mock'))) {
        Start-Process cmd.exe -ArgumentList '/k', "title $($job[0]) && $($job[1])" -WorkingDirectory "$root\services\$($job[0])"
    }
}
Write-Host 'Sẵn sàng. Mở LoginScene trong Unity, đăng nhập: player_dev / Cronks@123'
