// Install in Assets/_Cronks/Editor/CronksTerrainBaker.cs.
// Unity Editor-only: no runtime component or external package.
// Menu: Tools > Cronks > Terrain Baker
using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Tilemaps;

public sealed class CronksTerrainBaker : EditorWindow
{
    const string Root = "Assets/_Cronks/Art/Tiles";
    const string Output = Root + "/GeneratedTerrain";
    const int Size = 256;
    static readonly Vector2Int[] Directions = {
        new Vector2Int(0,1), new Vector2Int(1,0),
        new Vector2Int(0,-1), new Vector2Int(-1,0),
        new Vector2Int(1,1), new Vector2Int(1,-1),
        new Vector2Int(-1,-1), new Vector2Int(-1,1)
    };
    Tilemap ground, paths;
    int seed = 42;
    float grassDetail = 0.20f, stones = 0.15f;
    bool randomizeGrass = true;
    int margin = 24;

    [MenuItem("Tools/Cronks/Terrain Baker")]
    static void Open() => GetWindow<CronksTerrainBaker>("Terrain Baker");

    void OnGUI()
    {
        EditorGUILayout.HelpBox("Bake the existing Paths footprint. Ground stays underneath the transparent path edges. Only the selected tilemaps are changed; original PNGs are untouched.", MessageType.Info);
        ground = (Tilemap)EditorGUILayout.ObjectField("Ground", ground, typeof(Tilemap), true);
        paths = (Tilemap)EditorGUILayout.ObjectField("Paths", paths, typeof(Tilemap), true);
        seed = EditorGUILayout.IntField("Seed", seed);
        randomizeGrass = EditorGUILayout.Toggle("Randomize grass", randomizeGrass);
        grassDetail = EditorGUILayout.Slider("Grass detail fraction", grassDetail, 0f, 1f);
        stones = EditorGUILayout.Slider("Stone tile fraction", stones, 0f, 1f);
        margin = EditorGUILayout.IntSlider("Edge inset (px)", margin, 12, 48);
        EditorGUILayout.LabelField("Materials", "Existing 256 px PNGs");
        using (new EditorGUI.DisabledScope(!ground || !paths || EditorApplication.isPlaying))
        {
            if (GUILayout.Button("Bake existing terrain"))
            {
                if (EditorUtility.DisplayDialog("Bake terrain", "Replace tiles in the two assigned tilemaps? Path coordinates stay unchanged. Save a scene backup first. Generated assets remain on disk after Undo.", "Bake", "Cancel"))
                {
                    try { Bake(); }
                    catch (Exception e) { Debug.LogException(e); EditorUtility.DisplayDialog("Bake failed", e.Message, "OK"); }
                    finally { EditorUtility.ClearProgressBar(); }
                }
            }
        }
    }

    static List<Vector3Int> Occupied(Tilemap map)
    {
        var result = new List<Vector3Int>();
        foreach (var pos in map.cellBounds.allPositionsWithin)
            if (map.HasTile(pos)) result.Add(pos);
        return result;
    }

    static uint Hash(Vector3Int p, int s)
    {
        unchecked
        {
            uint v = (uint)(p.x * 73856093 ^ p.y * 19349663 ^ p.z * 83492791 ^ s);
            v ^= v >> 16; v *= 0x7feb352du;
            v ^= v >> 15; v *= 0x846ca68bu;
            return v ^ (v >> 16);
        }
    }
    static float Unit(uint v) => (v & 0xffffffu) / 16777216f;
    static Vector3Int At(Vector3Int p, int i) => p + new Vector3Int(Directions[i].x, Directions[i].y, 0);

    static int MissingMask(Vector3Int p, HashSet<Vector3Int> footprint)
    {
        int mask = 0;
        for (int i = 0; i < 4; i++)
            if (!footprint.Contains(At(p, i))) mask |= 1 << i;
        // Diagonal cuts only matter when both adjacent cardinal neighbors are present.
        for (int i = 0; i < 4; i++)
            if ((mask & (1 << i)) == 0 && (mask & (1 << ((i + 1) % 4))) == 0 &&
                !footprint.Contains(At(p, 4 + i))) mask |= 1 << (4 + i);
        return mask;
    }

    static void Folder(string path)
    {
        if (AssetDatabase.IsValidFolder(path)) return;
        string parent = Path.GetDirectoryName(path).Replace('\\','/');
        Folder(parent);
        AssetDatabase.CreateFolder(parent, Path.GetFileName(path));
    }

    static Sprite SourceSprite(string name)
    {
        var sprite = AssetDatabase.LoadAssetAtPath<Sprite>(Root + "/" + name + ".png");
        if (!sprite || sprite.rect.width != Size || sprite.rect.height != Size ||
            !Mathf.Approximately(sprite.pixelsPerUnit, Size))
            throw new InvalidOperationException(name + ": expected Single Sprite, 256x256, PPU 256 at " + Root);
        return sprite;
    }

    static byte[] SourceBytes(string name) => File.ReadAllBytes(Root + "/" + name + ".png");

    static Color32[] Pixels(byte[] bytes)
    {
        var tex = new Texture2D(2, 2, TextureFormat.RGBA32, false);
        try
        {
            if (!ImageConversion.LoadImage(tex, bytes) || tex.width != Size || tex.height != Size)
                throw new InvalidOperationException("Source PNG must be exactly 256x256.");
            return tex.GetPixels32();
        }
        finally { DestroyImmediate(tex); }
    }

    static Tile GetTile(string folder, string name, Sprite sprite)
    {
        string file = folder + "/" + name + ".asset";
        var tile = AssetDatabase.LoadAssetAtPath<Tile>(file);
        if (tile) return tile;
        tile = CreateInstance<Tile>();
        tile.sprite = sprite;
        tile.colliderType = Tile.ColliderType.None;
        AssetDatabase.CreateAsset(tile, file);
        return tile;
    }

    static string Version(byte[] dirt, byte[] stone, int inset)
    {
        using (var sha = SHA256.Create())
        {
            var data = new byte[dirt.Length + stone.Length + 2];
            Buffer.BlockCopy(dirt, 0, data, 0, dirt.Length);
            Buffer.BlockCopy(stone, 0, data, dirt.Length, stone.Length);
            data[data.Length-2] = (byte)inset;
            data[data.Length-1] = 1; // mask algorithm version
            return BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "").Substring(0, 12);
        }
    }

    static float NeighborDistance(int x, int y, int mask)
    {
        float d = 10000f;
        // Half-pixel convention keeps the two sides of a shared border symmetric.
        for (int i = 0; i < 8; i++)
        {
            if ((mask & (1 << i)) == 0) continue;
            var n = Directions[i];
            float dx = n.x > 0 ? Size - x - .5f : n.x < 0 ? x + .5f : 0;
            float dy = n.y > 0 ? Size - y - .5f : n.y < 0 ? y + .5f : 0;
            d = Mathf.Min(d, Mathf.Sqrt(dx * dx + dy * dy));
        }
        return d;
    }

    static Sprite EdgeSprite(string folder, string name, Color32[] source, int mask, int variant, int inset)
    {
        string file = folder + "/" + name + ".png";
        var existing = AssetDatabase.LoadAssetAtPath<Sprite>(file);
        if (existing) return existing;
        var pixels = (Color32[])source.Clone();
        for (int y = 0; y < Size; y++)
        for (int x = 0; x < Size; x++)
        {
            // 4 px steps, broad undulations, no smoothed alpha. Variation fades
            // at cell borders so adjacent masks meet at compatible positions.
            int qx = (x / 4) * 4 + 2, qy = (y / 4) * 4 + 2;
            float fade = Mathf.Clamp01(Mathf.Min(Mathf.Min(qx, Size-qx), Mathf.Min(qy, Size-qy)) / 20f);
            float wave = 7f * Mathf.Sin(qx * .054f + qy * .031f + variant * 2.19f)
                       + 4f * Mathf.Sin(qx * .091f - qy * .079f + variant * 3.11f);
            float threshold = Mathf.Round((inset + wave * fade) / 4f) * 4f;
            float distance = NeighborDistance(qx, qy, mask);
            // Match exact inset near shared borders, including the edge of the tile.
            if (Mathf.Min(Mathf.Min(qx, Size-qx), Mathf.Min(qy, Size-qy)) <= 4)
                threshold = Mathf.Round(inset / 4f) * 4f;
            if (distance < threshold)
            {
                int index = y * Size + x;
                Color32 c = pixels[index];
                c.a = 0;
                pixels[index] = c;
            }
        }
        var texture = new Texture2D(Size, Size, TextureFormat.RGBA32, false);
        try
        {
            texture.SetPixels32(pixels);
            texture.Apply();
            File.WriteAllBytes(file, texture.EncodeToPNG());
        }
        finally { DestroyImmediate(texture); }
        AssetDatabase.ImportAsset(file, ImportAssetOptions.ForceSynchronousImport);
        var importer = (TextureImporter)AssetImporter.GetAtPath(file);
        importer.textureType = TextureImporterType.Sprite;
        importer.spriteImportMode = SpriteImportMode.Single;
        importer.spritePixelsPerUnit = Size;
        importer.mipmapEnabled = false;
        importer.filterMode = FilterMode.Point;
        importer.wrapMode = TextureWrapMode.Clamp;
        importer.textureCompression = TextureImporterCompression.Uncompressed;
        importer.maxTextureSize = Size;
        importer.alphaSource = TextureImporterAlphaSource.FromInput;
        importer.alphaIsTransparency = true;
        var settings = new TextureImporterSettings();
        importer.ReadTextureSettings(settings);
        settings.spriteMeshType = SpriteMeshType.FullRect;
        settings.spriteAlignment = (int)SpriteAlignment.Center;
        importer.SetTextureSettings(settings);
        importer.SaveAndReimport();
        var result = AssetDatabase.LoadAssetAtPath<Sprite>(file);
        if (!result) throw new InvalidOperationException("Sprite import failed: " + file);
        return result;
    }

    void Bake()
    {
        if (ground == paths || ground.gameObject.scene != paths.gameObject.scene || ground.layoutGrid != paths.layoutGrid)
            throw new InvalidOperationException("Ground and Paths must be different tilemaps in the same scene and Grid.");
        var gc = Occupied(ground);
        var pc = Occupied(paths);
        if (gc.Count == 0 || pc.Count == 0) throw new InvalidOperationException("Both tilemaps must contain tiles.");
        var grassSet = new HashSet<Vector3Int>(gc);
        foreach (var p in pc)
            if (!grassSet.Contains(p)) throw new InvalidOperationException("Ground is missing under Paths at " + p + ". Fill Ground first.");

        var grassPlain = SourceSprite("grass_plain");
        var grassBase = SourceSprite("grass_base");
        var dirtPlain = SourceSprite("dirt_path_plain");
        var dirtBase = SourceSprite("dirt_path_base");
        byte[] plainBytes = SourceBytes("dirt_path_plain"), stoneBytes = SourceBytes("dirt_path_base");
        var plainPixels = Pixels(plainBytes);
        var stonePixels = Pixels(stoneBytes);
        string folder = Output + "/v_" + Version(plainBytes, stoneBytes, margin);
        Folder(folder);

        // Build assets and plan every tile before editing either scene tilemap.
        var gp = GetTile(folder, "grass_plain", grassPlain);
        var gd = GetTile(folder, "grass_detail", grassBase);
        var dp = GetTile(folder, "dirt_plain", dirtPlain);
        var ds = GetTile(folder, "dirt_stones", dirtBase);
        var footprint = new HashSet<Vector3Int>(pc);
        var replacements = new TileBase[pc.Count];
        var cached = new Dictionary<string, Tile>();
        int stoneCount = 0, edgeCount = 0, detailCount = 0;
        for (int i = 0; i < pc.Count; i++)
        {
            var p = pc[i];
            if (i % 20 == 0) EditorUtility.DisplayProgressBar("Cronks terrain", "Preparing path tiles", (float)i / pc.Count);
            uint h = Hash(p, seed);
            bool withStone = Unit(h) < stones;
            if (withStone) stoneCount++;
            int mask = MissingMask(p, footprint);
            if (mask == 0) { replacements[i] = withStone ? ds : dp; continue; }
            edgeCount++;
            int variant = (int)(Hash(p, seed ^ 0x1234abcd) % 3u);
            string name = "edge_" + mask.ToString("X2") + "_v" + variant + (withStone ? "_stones" : "_plain");
            if (!cached.TryGetValue(name, out var tile))
            {
                var sprite = EdgeSprite(folder, name, withStone ? stonePixels : plainPixels, mask, variant, margin);
                tile = GetTile(folder, name, sprite);
                cached.Add(name, tile);
            }
            replacements[i] = tile;
        }
        var grassTiles = new TileBase[gc.Count];
        if (randomizeGrass)
            for (int i = 0; i < gc.Count; i++)
            {
                bool detailed = Unit(Hash(gc[i], seed ^ 0x37fa54a1)) < grassDetail;
                if (detailed) detailCount++;
                grassTiles[i] = detailed ? gd : gp;
            }
        Undo.IncrementCurrentGroup();
        int undoGroup = Undo.GetCurrentGroup();
        Undo.SetCurrentGroupName("Bake Cronks Terrain");
        Undo.RegisterCompleteObjectUndo(new UnityEngine.Object[] {ground, paths}, "Bake Cronks Terrain");
        if (randomizeGrass) ground.SetTiles(gc.ToArray(), grassTiles);
        paths.SetTiles(pc.ToArray(), replacements);
        ground.RefreshAllTiles();
        paths.RefreshAllTiles();
        EditorUtility.SetDirty(ground);
        EditorUtility.SetDirty(paths);
        EditorSceneManager.MarkSceneDirty(paths.gameObject.scene);
        Undo.CollapseUndoOperations(undoGroup);
        AssetDatabase.SaveAssets();
        Debug.Log($"Cronks terrain baked: {gc.Count} ground cells, {pc.Count} path cells, {edgeCount} edge cells, {stoneCount} stone tiles, {cached.Count} edge variants, {detailCount} grass detail cells (if randomized). Seed={seed}. Save scene after review.");
    }
}
