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
- Assets/_Cronks/Scenes: game scenes.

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
