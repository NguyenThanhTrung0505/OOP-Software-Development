using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Tilemaps;

namespace Cronks.EditorTools
{
    public sealed class CronksCustomTerrainApplier : EditorWindow
    {
        private const string TilesRoot = "Assets/_Cronks/Art/Tiles";
        private const string EdgesRoot = "Assets/_Cronks/Art/Tiles/Edges";
        private const string OutputRoot = "Assets/_Cronks/Art/Tiles/CustomTerrain";
        private const int TargetPpu = 256;

        private Tilemap _ground;
        private Tilemap _paths;
        private int _seed = 42;
        private float _grassDetailChance = 0.40f;
        private float _stoneChance = 0.30f;

        [MenuItem("Tools/Cronks/Apply Custom Pixel Terrain")]
        public static void Open()
        {
            var win = GetWindow<CronksCustomTerrainApplier>("Custom Pixel Terrain");
            win.minSize = new Vector2(360, 230);
            win.AutoFindTilemaps();
        }

        private void OnEnable()
        {
            AutoFindTilemaps();
        }

        private void AutoFindTilemaps()
        {
            var maps = FindObjectsByType<Tilemap>(FindObjectsSortMode.None);
            if (_ground == null)
                _ground = maps.FirstOrDefault(m => string.Equals(m.name, "Ground", StringComparison.OrdinalIgnoreCase));
            if (_paths == null)
                _paths = maps.FirstOrDefault(m => string.Equals(m.name, "Paths", StringComparison.OrdinalIgnoreCase));
        }

        private void OnGUI()
        {
            EditorGUILayout.HelpBox(
                "Ap dung bo tile pixel art trong Art/Tiles/ va Art/Tiles/Edges/, tu dong rai da cuoi xam tu dirt_path_base & dirt_path_var* len mat duong.",
                MessageType.Info);

            _ground = (Tilemap)EditorGUILayout.ObjectField("Ground Tilemap", _ground, typeof(Tilemap), true);
            _paths = (Tilemap)EditorGUILayout.ObjectField("Paths Tilemap", _paths, typeof(Tilemap), true);
            _seed = EditorGUILayout.IntField("Random Seed", _seed);
            _grassDetailChance = EditorGUILayout.Slider("Grass Variant Chance", _grassDetailChance, 0f, 1f);
            _stoneChance = EditorGUILayout.Slider("Road Stone Chance", _stoneChance, 0f, 1f);

            EditorGUILayout.Space(8);
            using (new EditorGUI.DisabledScope(_ground == null || _paths == null || _ground == _paths))
            {
                if (GUILayout.Button("Apply Custom Pixel Terrain", GUILayout.Height(34)))
                    ApplyTerrain();
            }
        }

        private sealed class TileEntry
        {
            public string PngPath;
            public Tile Tile;
            public Tile StoneTile;
        }

        private sealed class StoneStamp
        {
            public List<(int x, int y, Color32 c)> Pixels = new List<(int, int, Color32)>();
        }

        private void ApplyTerrain()
        {
            EnsureFolder(OutputRoot);

            var allTilePngs = FindPngAssetPaths(TilesRoot);
            var allEdgePngs = FindPngAssetPaths(EdgesRoot);

            var grassPlain = LoadTileByExactName(allTilePngs, "grass_plain");
            var grassVariants = allTilePngs
                .Where(p =>
                {
                    var n = Path.GetFileNameWithoutExtension(p).ToLowerInvariant();
                    return n.StartsWith("grass_") && n != "grass_plain" && !n.StartsWith("grass_dirt_");
                })
                .Select(CreateOrUpdateTile)
                .Where(t => t != null)
                .ToList();

            var dirtPlainPath = allTilePngs.FirstOrDefault(p =>
                string.Equals(Path.GetFileNameWithoutExtension(p), "dirt_path_plain", StringComparison.OrdinalIgnoreCase));
            var dirtPlain = dirtPlainPath != null ? CreateOrUpdateTile(dirtPlainPath) : null;

            var dirtVariantPaths = allTilePngs
                .Where(p =>
                {
                    var n = Path.GetFileNameWithoutExtension(p).ToLowerInvariant();
                    return n.StartsWith("dirt_path_") && n != "dirt_path_plain";
                })
                .ToList();
            var dirtVariants = dirtVariantPaths.Select(CreateOrUpdateTile).Where(t => t != null).ToList();

            if (grassPlain == null || dirtPlain == null)
            {
                EditorUtility.DisplayDialog("Thieu file goc",
                    "Khong tim thay grass_plain.png hoac dirt_path_plain.png trong Assets/_Cronks/Art/Tiles/.",
                    "OK");
                return;
            }

            Color32 dirtBg = SampleMedianColor(dirtPlainPath);
            var baseStoneOnly = dirtVariantPaths
                .Where(p => string.Equals(Path.GetFileNameWithoutExtension(p), "dirt_path_base", StringComparison.OrdinalIgnoreCase))
                .ToList();
            var stoneStamps = ExtractStoneStamps(baseStoneOnly, dirtBg);

            var edgeTop = LoadEntriesByPrefix(allEdgePngs, "grass_dirt_edge_top");
            if (edgeTop.Count == 0)
            {
                var fb = allTilePngs.FirstOrDefault(p =>
                    string.Equals(Path.GetFileNameWithoutExtension(p), "grass_dirt_edge_top", StringComparison.OrdinalIgnoreCase));
                if (fb != null) edgeTop.Add(new TileEntry { PngPath = fb, Tile = CreateOrUpdateTile(fb) });
            }
            var edgeBottom = LoadEntriesByPrefix(allEdgePngs, "grass_dirt_edge_bottom");
            var edgeLeft = LoadEntriesByPrefix(allEdgePngs, "grass_dirt_edge_left");
            var edgeRight = LoadEntriesByPrefix(allEdgePngs, "grass_dirt_edge_right");
            var cornerBL = allEdgePngs
                .Where(p => { var n = Path.GetFileNameWithoutExtension(p).ToLowerInvariant(); return n.Contains("corner") && n.Contains("bl"); })
                .Select(p => new TileEntry { PngPath = p, Tile = CreateOrUpdateTile(p) })
                .Where(e => e.Tile != null)
                .ToList();
            var cornerBR = allEdgePngs
                .Where(p => { var n = Path.GetFileNameWithoutExtension(p).ToLowerInvariant(); return n.Contains("corner") && n.Contains("br"); })
                .Select(p => new TileEntry { PngPath = p, Tile = CreateOrUpdateTile(p) })
                .Where(e => e.Tile != null)
                .ToList();

            int stampedCount = 0;
            var allEntries = edgeTop.Concat(edgeBottom).Concat(edgeLeft).Concat(edgeRight).Concat(cornerBL).Concat(cornerBR);
            foreach (var entry in allEntries)
            {
                entry.StoneTile = BuildStoneVariantTile(entry.PngPath, stoneStamps, dirtBg);
                if (entry.StoneTile != null) stampedCount++;
            }

            AssetDatabase.SaveAssets();

            var groundCells = GetOccupiedCells(_ground);
            var pathCells = GetOccupiedCells(_paths);
            var groundSet = new HashSet<Vector3Int>(groundCells);
            var pathSet = new HashSet<Vector3Int>(pathCells);

            foreach (var p in pathCells)
                if (groundSet.Add(p)) groundCells.Add(p);

            Undo.RecordObjects(new UnityEngine.Object[] { _ground, _paths }, "Apply Custom Pixel Terrain");

            var groundTiles = new TileBase[groundCells.Count];
            for (int i = 0; i < groundCells.Count; i++)
            {
                var cell = groundCells[i];
                float r = UnitHash(cell, _seed ^ 0x10293847);
                groundTiles[i] = (grassVariants.Count > 0 && r < _grassDetailChance)
                    ? Pick(grassVariants, cell, _seed ^ 0x55AA1234)
                    : grassPlain;
            }
            _ground.SetTiles(groundCells.ToArray(), groundTiles);
            _ground.RefreshAllTiles();

            var pathTiles = new TileBase[pathCells.Count];
            int roadStonesPlaced = 0;
            for (int i = 0; i < pathCells.Count; i++)
            {
                var c = pathCells[i];
                bool hasN = HasPathOrOutOfBounds(c + Vector3Int.up, pathSet, groundSet);
                bool hasS = HasPathOrOutOfBounds(c + Vector3Int.down, pathSet, groundSet);
                bool hasW = HasPathOrOutOfBounds(c + Vector3Int.left, pathSet, groundSet);
                bool hasE = HasPathOrOutOfBounds(c + Vector3Int.right, pathSet, groundSet);
                bool hasSW = HasPathOrOutOfBounds(c + new Vector3Int(-1, -1, 0), pathSet, groundSet);
                bool hasSE = HasPathOrOutOfBounds(c + new Vector3Int(1, -1, 0), pathSet, groundSet);

                TileEntry picked = null;
                if (!hasN && edgeTop.Count > 0) picked = Pick(edgeTop, c, _seed ^ 0x1111);
                else if (!hasS && edgeBottom.Count > 0) picked = Pick(edgeBottom, c, _seed ^ 0x2222);
                else if (!hasW && edgeLeft.Count > 0) picked = Pick(edgeLeft, c, _seed ^ 0x3333);
                else if (!hasE && edgeRight.Count > 0) picked = Pick(edgeRight, c, _seed ^ 0x4444);
                else if (hasS && hasW && !hasSW && cornerBL.Count > 0) picked = Pick(cornerBL, c, _seed ^ 0x5555);
                else if (hasS && hasE && !hasSE && cornerBR.Count > 0) picked = Pick(cornerBR, c, _seed ^ 0x6666);

                Tile chosen = null;
                float sr = UnitHash(c, _seed ^ 0x7777);
                if (picked != null)
                {
                    if (picked.StoneTile != null && sr < _stoneChance)
                    {
                        chosen = picked.StoneTile;
                        roadStonesPlaced++;
                    }
                    else
                    {
                        chosen = picked.Tile;
                    }
                }
                else
                {
                    chosen = (dirtVariants.Count > 0 && sr < _stoneChance)
                        ? Pick(dirtVariants, c, _seed ^ 0x8888)
                        : dirtPlain;
                }

                pathTiles[i] = chosen;
            }
            _paths.SetTiles(pathCells.ToArray(), pathTiles);
            _paths.RefreshAllTiles();

            EditorSceneManager.MarkSceneDirty(_paths.gameObject.scene);

            EditorUtility.DisplayDialog(
                "Da ap dung Custom Pixel Terrain + Da cuoi xam",
                $"Ground: {groundCells.Count} o (plain + {grassVariants.Count} bien the)\n" +
                $"Paths: {pathCells.Count} o (da cuoi xam tren {roadStonesPlaced} o duong, loc duoc {stoneStamps.Count} vien da xam that, tao {stampedCount} tile vien-da)\n\n" +
                "Hay nhan Ctrl+S de luu FarmScene.unity!",
                "OK");
        }

        private static Color32 SampleMedianColor(string pngPath)
        {
            var tex = LoadRawTexture(pngPath);
            var px = tex.GetPixels32();
            DestroyImmediate(tex);
            var rs = new byte[px.Length];
            var gs = new byte[px.Length];
            var bs = new byte[px.Length];
            for (int i = 0; i < px.Length; i++) { rs[i] = px[i].r; gs[i] = px[i].g; bs[i] = px[i].b; }
            Array.Sort(rs); Array.Sort(gs); Array.Sort(bs);
            int mid = px.Length / 2;
            return new Color32(rs[mid], gs[mid], bs[mid], 255);
        }

        private static List<StoneStamp> ExtractStoneStamps(List<string> dirtVariantPaths, Color32 dirtBg)
        {
            var stamps = new List<StoneStamp>();
            foreach (var path in dirtVariantPaths)
            {
                var tex = LoadRawTexture(path);
                int w = tex.width, h = tex.height;
                var px = tex.GetPixels32();
                DestroyImmediate(tex);

                var visited = new bool[w * h];
                var q = new Queue<int>();
                for (int y = 0; y < h; y++)
                {
                    for (int x = 0; x < w; x++)
                    {
                        int idx = y * w + x;
                        if (visited[idx] || !IsStonePixel(px[idx], dirtBg)) continue;

                        var stamp = new StoneStamp();
                        int greyCount = 0;
                        visited[idx] = true;
                        q.Enqueue(idx);
                        while (q.Count > 0)
                        {
                            int cur = q.Dequeue();
                            int cx = cur % w, cy = cur / w;
                            var col = px[cur];
                            stamp.Pixels.Add((cx, cy, col));
                            if (Math.Abs(col.r - col.b) <= 35 && col.r >= 105) greyCount++;

                            int[] dx = { -1, 1, 0, 0 };
                            int[] dy = { 0, 0, -1, 1 };
                            for (int d = 0; d < 4; d++)
                            {
                                int nx = cx + dx[d], ny = cy + dy[d];
                                if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                                int nIdx = ny * w + nx;
                                if (!visited[nIdx] && IsStonePixel(px[nIdx], dirtBg))
                                {
                                    visited[nIdx] = true;
                                    q.Enqueue(nIdx);
                                }
                            }
                        }

                        // Only keep REAL grey stepping stones / pebbles (ignore tiny brown dirt specks)
                        if (stamp.Pixels.Count >= 220 && greyCount >= 80)
                            stamps.Add(stamp);
                    }
                }
            }
            return stamps.OrderByDescending(s => s.Pixels.Count).ToList();
        }

        private static Tile BuildStoneVariantTile(string edgePngPath, List<StoneStamp> stamps, Color32 dirtBg)
        {
            if (stamps.Count == 0) return null;

            var tex = LoadRawTexture(edgePngPath);
            int w = tex.width, h = tex.height;
            var px = tex.GetPixels32();
            DestroyImmediate(tex);

            string baseName = Path.GetFileNameWithoutExtension(edgePngPath);
            int seed = Math.Abs(baseName.GetHashCode());

            // Pick a stone deterministically per edge file, normalize its coords to (0,0), and scan full tile in 8px steps
            var ordered = new List<StoneStamp>();
            for (int i = 0; i < stamps.Count; i++)
                ordered.Add(stamps[(i + seed) % stamps.Count]);

            bool applied = false;
            foreach (var stamp in ordered)
            {
                int minX = int.MaxValue, maxX = int.MinValue, minY = int.MaxValue, maxY = int.MinValue;
                foreach (var (sx, sy, _) in stamp.Pixels)
                {
                    if (sx < minX) minX = sx;
                    if (sx > maxX) maxX = sx;
                    if (sy < minY) minY = sy;
                    if (sy > maxY) maxY = sy;
                }
                int sw = maxX - minX + 1;
                int sh = maxY - minY + 1;

                var validSpots = new List<(int ox, int oy)>();
                for (int oy = 8; oy <= h - sh - 8; oy += 8)
                {
                    for (int ox = 8; ox <= w - sw - 8; ox += 8)
                    {
                        bool fits = true;
                        foreach (var (sx, sy, _) in stamp.Pixels)
                        {
                            int tx = ox + (sx - minX);
                            int ty = oy + (sy - minY);
                            if (!IsSafeDirt(px[ty * w + tx], dirtBg)) { fits = false; break; }
                        }
                        if (fits) validSpots.Add((ox, oy));
                    }
                }

                if (validSpots.Count == 0) continue;

                var spot = validSpots[seed % validSpots.Count];
                bool flipX = (seed % 2) == 1;
                foreach (var (sx, sy, sc) in stamp.Pixels)
                {
                    int lx = sx - minX;
                    int tx = spot.ox + (flipX ? (sw - 1 - lx) : lx);
                    int ty = spot.oy + (sy - minY);
                    px[ty * w + tx] = sc;
                }
                applied = true;
                break;
            }

            if (!applied) return null;

            var outTex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            outTex.SetPixels32(px);
            outTex.Apply();

            string outPngPath = $"{OutputRoot}/{baseName}_stones.png";
            File.WriteAllBytes(outPngPath, outTex.EncodeToPNG());
            DestroyImmediate(outTex);
            AssetDatabase.ImportAsset(outPngPath, ImportAssetOptions.ForceUpdate);

            return CreateOrUpdateTile(outPngPath);
        }

        private static bool IsStonePixel(Color32 c, Color32 dirtBg)
        {
            if (c.a < 128) return false;
            int dr = Math.Abs(c.r - dirtBg.r);
            int dg = Math.Abs(c.g - dirtBg.g);
            int db = Math.Abs(c.b - dirtBg.b);
            return (dr + dg + db) > 55;
        }

        private static bool IsSafeDirt(Color32 c, Color32 dirtBg)
        {
            if (c.a < 200) return false;
            int dr = Math.Abs(c.r - dirtBg.r);
            int dg = Math.Abs(c.g - dirtBg.g);
            int db = Math.Abs(c.b - dirtBg.b);
            return (dr + dg + db) <= 48;
        }

        private static Texture2D LoadRawTexture(string assetPath)
        {
            var tex = new Texture2D(2, 2, TextureFormat.RGBA32, false);
            tex.LoadImage(File.ReadAllBytes(assetPath));
            return tex;
        }

        private static bool HasPathOrOutOfBounds(Vector3Int pos, HashSet<Vector3Int> pathSet, HashSet<Vector3Int> groundSet)
        {
            return pathSet.Contains(pos) || !groundSet.Contains(pos);
        }

        private static List<string> FindPngAssetPaths(string folderAssetPath)
        {
            if (!Directory.Exists(folderAssetPath)) return new List<string>();
            return Directory.GetFiles(folderAssetPath, "*.png", SearchOption.TopDirectoryOnly)
                .Select(p => p.Replace('\\', '/'))
                .OrderBy(p => p, StringComparer.OrdinalIgnoreCase)
                .ToList();
        }

        private static Tile LoadTileByExactName(List<string> paths, string fileNameNoExt)
        {
            var match = paths.FirstOrDefault(p =>
                string.Equals(Path.GetFileNameWithoutExtension(p), fileNameNoExt, StringComparison.OrdinalIgnoreCase));
            return match != null ? CreateOrUpdateTile(match) : null;
        }

        private static List<TileEntry> LoadEntriesByPrefix(List<string> paths, string prefix)
        {
            return paths
                .Where(p => Path.GetFileNameWithoutExtension(p).StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                .Select(p => new TileEntry { PngPath = p, Tile = CreateOrUpdateTile(p) })
                .Where(e => e.Tile != null)
                .ToList();
        }

        private static Tile CreateOrUpdateTile(string pngAssetPath)
        {
            var importer = AssetImporter.GetAtPath(pngAssetPath) as TextureImporter;
            if (importer != null)
            {
                bool dirty = false;
                if (importer.textureType != TextureImporterType.Sprite) { importer.textureType = TextureImporterType.Sprite; dirty = true; }
                if (importer.spriteImportMode != SpriteImportMode.Single) { importer.spriteImportMode = SpriteImportMode.Single; dirty = true; }
                if (Math.Abs(importer.spritePixelsPerUnit - TargetPpu) > 0.01f) { importer.spritePixelsPerUnit = TargetPpu; dirty = true; }
                if (importer.filterMode != FilterMode.Point) { importer.filterMode = FilterMode.Point; dirty = true; }
                if (importer.mipmapEnabled) { importer.mipmapEnabled = false; dirty = true; }
                if (importer.wrapMode != TextureWrapMode.Clamp) { importer.wrapMode = TextureWrapMode.Clamp; dirty = true; }
                if (importer.textureCompression != TextureImporterCompression.Uncompressed) { importer.textureCompression = TextureImporterCompression.Uncompressed; dirty = true; }
                if (importer.maxTextureSize < TargetPpu) { importer.maxTextureSize = TargetPpu; dirty = true; }
                if (dirty) importer.SaveAndReimport();
            }

            var sprite = AssetDatabase.LoadAssetAtPath<Sprite>(pngAssetPath);
            if (sprite == null) return null;

            string name = Path.GetFileNameWithoutExtension(pngAssetPath);
            string tilePath = $"{OutputRoot}/{name}.asset";
            var tile = AssetDatabase.LoadAssetAtPath<Tile>(tilePath);
            if (tile == null)
            {
                tile = CreateInstance<Tile>();
                AssetDatabase.CreateAsset(tile, tilePath);
            }

            tile.sprite = sprite;
            tile.color = Color.white;
            tile.colliderType = Tile.ColliderType.None;
            EditorUtility.SetDirty(tile);
            return tile;
        }

        private static List<Vector3Int> GetOccupiedCells(Tilemap map)
        {
            var list = new List<Vector3Int>();
            var bounds = map.cellBounds;
            for (int y = bounds.yMin; y < bounds.yMax; y++)
                for (int x = bounds.xMin; x < bounds.xMax; x++)
                {
                    var pos = new Vector3Int(x, y, 0);
                    if (map.HasTile(pos)) list.Add(pos);
                }
            return list;
        }

        private static void EnsureFolder(string folderPath)
        {
            if (AssetDatabase.IsValidFolder(folderPath)) return;
            var parts = folderPath.Split('/');
            string current = parts[0];
            for (int i = 1; i < parts.Length; i++)
            {
                string next = $"{current}/{parts[i]}";
                if (!AssetDatabase.IsValidFolder(next))
                    AssetDatabase.CreateFolder(current, parts[i]);
                current = next;
            }
        }

        private static uint Hash(Vector3Int p, int seed)
        {
            unchecked
            {
                uint h = (uint)seed;
                h ^= (uint)p.x * 374761393u;
                h = (h << 13) | (h >> 19);
                h ^= (uint)p.y * 668265263u;
                h *= 2246822519u;
                h ^= h >> 13;
                h *= 3266489917u;
                h ^= h >> 16;
                return h;
            }
        }

        private static float UnitHash(Vector3Int p, int seed) => (Hash(p, seed) & 0x00FFFFFFu) / 16777216f;
        private static T Pick<T>(List<T> list, Vector3Int p, int seed) => list[(int)(Hash(p, seed) % (uint)list.Count)];
    }
}
