using UnityEngine;
using UnityEditor;
using System.Linq;

public class CronksFarmPlotLayout : EditorWindow
{
    private int columns = 6;
    private float spacingX = 1.2f;
    private float spacingY = 1.2f;
    private Vector2 origin = new Vector2(-6.5f, -0.9f);

    [MenuItem("Tools/Cronks/Farm Plot Layout")]
    public static void Open()
    {
        GetWindow<CronksFarmPlotLayout>("Farm Plot Layout");
    }

    private void OnGUI()
    {
        EditorGUILayout.LabelField(
            "Farm Plot Layout",
            EditorStyles.boldLabel
        );

        columns = Mathf.Max(1,
            EditorGUILayout.IntField("Columns", columns));

        spacingX = EditorGUILayout.FloatField(
            "Spacing X", spacingX);

        spacingY = EditorGUILayout.FloatField(
            "Spacing Y", spacingY);

        origin = EditorGUILayout.Vector2Field(
            "Origin", origin);

        EditorGUILayout.Space();

        if (GUILayout.Button("Arrange Farm Plots"))
        {
            Arrange();
        }
    }

    private void Arrange()
    {
        GameObject parent = GameObject.Find("Farm/FarmPlots");

        if (parent == null)
        {
            Debug.LogError("Farm/FarmPlots not found.");
            return;
        }

        Transform[] plots = parent.transform
            .Cast<Transform>()
            .Where(t => t.name.StartsWith("Plot_"))
            .OrderBy(t => t.name)
            .ToArray();

        Undo.RecordObjects(plots, "Arrange Farm Plots");

        for (int i = 0; i < plots.Length; i++)
        {
            int col = i % columns;
            int row = i / columns;

            plots[i].localPosition = new Vector3(
                origin.x + col * spacingX,
                origin.y - row * spacingY,
                0f
            );

            PrefabUtility
                .RecordPrefabInstancePropertyModifications(
                    plots[i]
                );
        }

        UnityEditor.SceneManagement.EditorSceneManager
            .MarkSceneDirty(parent.scene);

        Debug.Log($"Arranged {plots.Length} farm plots.");
    }
}
