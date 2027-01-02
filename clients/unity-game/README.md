# Cronks - Unity Farming Game

## Development Environment

- Unity 6.3 LTS (6000.3.31f1)
- C#
- Universal Render Pipeline (URP 2D)
- Unity Tilemap

## OSD-11 - Farm Scene Foundation

Implemented features:

- Base farming scene.
- Grass terrain and dirt paths using Tilemaps.
- 24 farming plots arranged in a 6 x 4 grid.
- Reusable FarmPlot prefab.
- Reusable CropSample prefab.
- Eight sample carrot instances.
- Editor utilities for terrain generation and plot layout.

## OSD-12 - API Client and Login

Implemented features:

- HTTP client wrapper with JSON envelope parsing and
  user-facing error messages.
- JWT session: the access token is kept in memory only.
  The refresh token is saved only when
  "Ghi nhớ đăng nhập" is checked.
- Automatic token refresh on 401. Parallel requests share
  a single refresh.
- LoginScene (UI Toolkit): login, session restore,
  account switching. FarmScene opens after login.

### Run with the Mock API

1. From the repository root:
   `docker compose --profile mock up -d mock-api`
2. Open Assets/_Cronks/Scenes/LoginScene.unity.
3. Enter Play Mode and log in with any valid username
   (for example player01) and any password.

The mock server accepts every password.

On an Android device, run
`adb reverse tcp:4010 tcp:4010` first so that localhost
points to the development machine.

### Switch to the API Gateway

Select Assets/_Cronks/Resources/ApiConfig.asset and change
Environment from Mock to Gateway. The Gateway URL includes
/api/v1. The mock URL does not.

Plain HTTP works in the Editor and Development Builds only.
Release builds require HTTPS.

### Call an API from gameplay code

```csharp
var state = await CronksApp.Api.GetAsync<GameState>(
    ApiEndpoints.GameState);
```

GameState is an example of a [Serializable] class whose
field names match contracts/openapi.yaml. Failed calls throw
ApiException. Its Message can be shown to the player.
When the session is rejected, the game returns to LoginScene.

The API list used by Unity is in
Scripts/Network/ApiEndpoints.cs.

### Automated tests

Window > General > Test Runner > EditMode.

MockApiTests are explicit: start the Mock API, then
select and run them manually.

### Limitations

- PlayerPrefs is not encrypted. Implement ITokenStore
  to use Android Keystore.
- Registration, OTP, password reset and Google login
  are not included.

## OSD-15 - Crop Lifecycle, IoT Detail Panel & AI Merchant NPC

Implemented features (using `MockFarmActionService` behind `IFarmActionService` so `OSD-18`/`OSD-71` can swap in the real Backend API without changing UI or scene scripts):

- **Direct-touch plot selection (`GD-01`):** `PlotInputController` detects taps/clicks via the New Input System (`Physics2D.OverlapPoint`) with UI raycast blocking so clicking panels never clicks through to plots underneath.
- **Crop lifecycle & authoritative contract rules (`GD-02`, `GD-03`, `GD-04`, `GD-06`, `GD-07`):**
  - Supports all 4 `vplot_status` states (`empty`, `growing`, `harvestable`, `withered`) and `farm_action_type` actions (`plant`, `water`, `harvest`, `clear`).
  - `plant` checks seed stock, unlock level, and active physical batch crop match (`BATCH_CROP_MISMATCH`), initializes `Water = 100`.
  - `water` is allowed on both `growing` and `harvestable` plots without losing harvest eligibility.
  - `CRITICAL` IoT alerts apply delay without regressing `progress_pct` (`delay_minutes <= growth_minutes`); `Health == 0` prioritizes `withered` over `harvestable`.
  - `STALE` and `NO_DATA` pause IoT bonuses/penalties while keeping virtual `dry_penalty` independent.
  - Both `harvest` and `clear` return the plot to `empty` while preserving `physical_plot_id` (`IoT-Linked`).
  - Every write action generates a fresh UUID `Idempotency-Key`; replaying the same key returns the cached result without double-consuming seeds or double-granting produce.
- **Farm HUD, Plot Detail Panel & Error Mapper (Contract §6 & §9):**
  - `FarmHudUI` displays player name/level, seed & produce counts, sync status, `Dev Tools` toggle, and Vietnamese error/status toast banners mapped strictly by `error.code` (`CronksErrorMapper`).
  - `PlotDetailPanelUI` separates **Virtual Crop State** (`vplot_status`, `progress_pct`, `stage_no`, `delay_minutes`, `Health`, `Water`) from **Real-World IoT Sensor Data** (4 required fields: `value`, `unit`, UTC `measured_at`, `availability` = `live`/`stale`/`no_data`, without fabricating `0` on `no_data`).
- **AI Merchant NPC placeholder (Contract §10):**
  - `NpcMerchantInteractable` + `MerchantDialogPanelUI` with 16-bit pixel-art character sprite (`32x64`) and portrait (`128x128`), providing mock `crop_recommendation` and `farming_tip` tabs labeled `MOCK · Chờ OSD-20`.

### Test OSD-15 in Play Mode

1. Open `Assets/_Cronks/Scenes/FarmScene.unity` and set Game View to `1920x1080` Landscape.
2. Enter Play Mode and click **`Dev Tools`** on the top-right HUD to open the Tick & IoT Simulator.
3. Click **`Slot #0`** (`IoT-Linked`, Carrot Batch #01) or **`Slot #2`** (Normal mode) to test `plant`, `water`, `harvest`, `clear`, `IoT OK / WARN / CRIT / STALE / NO_DATA`, `+1 / +10 / +30 Ticks`, and **`Replay Last Key`** (idempotency).
4. Click the **AI Merchant NPC** above the dirt path to open the recommendation/tip dialog.

## OSD-18 - Progress Sync & Realtime IoT on Plots

- `FarmServiceFactory` picks the data source from `Resources/ApiConfig`: `Gateway` uses `ApiFarmActionService` (real API), `Mock` keeps the in-memory `MockFarmActionService`.
- The server owns the progress: `plant`, `water`, `harvest` and `clear` are saved through `/game/actions/*`, then `/game/state` is reloaded. `FarmRealtimeSync` also reloads it every 30 seconds.
- Every IoT-linked plot shows air temperature, air humidity and the last measured time (local time), refreshed every 15 seconds. Grey text means `stale`, `no_data` or offline; `*` marks a simulated device.
- When the connection drops, the last readings stay visible as stale and syncing resumes automatically.

- A new account gets 6 empty plots and starter seeds on its first `/game/state` call.

- The selected plot is saved through `/game/progress` (key `unityGame`) and selected again on the next start. The server merges top-level keys, so the web portal's `webPortal` key is kept.
- An empty plot can be linked to a real plot, or unlinked, from the IoT card in the plot panel. A linked plot only accepts the crop growing on the real plot.
- Alert levels come from `alertLevel` in `/iot/plots/{id}/latest`. "Chưa đánh giá" means the real plot has no growing batch, no thresholds or no live data.

Limitations: the server does not run crop ticks yet, so water and health do not drop over time and alerts do not change crop growth.

To test, run this at the repository root, then play from `LoginScene` with `player_dev` / `Cronks@123`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\dev-osd18.ps1
```

Set `Environment` to `Mock` in `Resources/ApiConfig` to play without a backend.

## OSD-71 - Live Auth & Game Save (Unity)

- If the network drops or the server returns 5xx, pressing the same action again reuses its `Idempotency-Key` (`ActionKeyTracker`), so an action that was already saved is not applied twice.
- The HUD shows the player name from `/game/state`.
- `GatewayApiTests` (EditMode) and `LoginToFarmTests` (PlayMode) call the real Gateway. They are explicit: run `scripts\dev-osd18.ps1`, then select and run them manually.
- These tests plant real crops. They use `player_dev`, or the account in the `CRONKS_TEST_USER` environment variable (password `Cronks@123`).

## Getting Started

1. Open Unity Hub.
2. Select Add project from disk.
3. Select the clients/unity-game directory.
4. Open with Unity 6000.3.31f1.
5. Wait for package and asset imports.
6. Open Assets/_Cronks/Scenes/FarmScene.unity.
7. Enter Play Mode.

On Windows, consider using a shorter project path
if package imports encounter directory errors.

## Project Structure

- Assets/_Cronks/Art/Sprites: terrain and crop sprites.
- Assets/_Cronks/Art/Tiles: terrain tiles and palettes.
- Assets/_Cronks/Editor: editor-only utilities.
- Assets/_Cronks/Prefabs/Crops: crop prefabs.
- Assets/_Cronks/Prefabs/Farm: farming plot prefabs.
- Assets/_Cronks/Resources: runtime configuration (ApiConfig).
- Assets/_Cronks/Scenes: game scenes.
- Assets/_Cronks/Scripts: runtime code (Network, Auth, UI).
- Assets/_Cronks/Tests: automated tests.
- Assets/_Cronks/UI: UI Toolkit layouts and styles.

## Testing Results

Manual testing was performed in the development project
and a clean project exported from the Git index.

- FarmScene loads successfully: PASS.
- Grass and dirt paths render correctly: PASS.
- All 24 farming plots are visible: PASS.
- All eight sample crops are visible: PASS.
- Play Mode starts successfully: PASS.
- Console errors and warnings at inspection: 0.

## Current Scope

OSD-11 provides the visual and structural foundation
for the farming game.

Planting, watering, harvesting, crop growth,
crop animation, backend integration and IoT integration
are not implemented in this deliverable.

The sample plot and crop counts are not gameplay rules.

## Version Control

Commit Unity metadata (.meta files) together with
their corresponding assets.

Do not commit generated Unity caches such as
Library, Temp and Logs.


## Editor Utilities

### Terrain Baker

Menu: Tools > Cronks > Terrain Baker

Generates terrain tiles and transition variants
for the Ground and Paths tilemaps.

The generated terrain assets referenced by FarmScene
must be preserved in version control.

### Farm Plot Layout

Menu: Tools > Cronks > Farm Plot Layout

Arranges existing farming plot instances
using configurable columns, spacing and origin.

Current demonstration layout:

- Columns: 6
- Rows: 4
- Spacing X: 1.5
- Spacing Y: 1.2
- Origin: (-6.2, -0.65)

Both utilities are editor-only tools.

## Asset Sources

Terrain textures, tilled soil and the sample carrot
sprite were created using AI-assisted image generation
for the Cronks project.

Image preparation included Python and Pillow
for resizing and pixel-art processing.

Terrain transition variants were generated using
the custom CronksTerrainBaker editor utility.

Asset licensing and redistribution permissions
have not been independently verified.
