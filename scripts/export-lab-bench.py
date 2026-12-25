"""Re-export the authored laboratory bench from the Blender source file.

Run with the project's Blender 5.3 binary. The source file is intentionally kept
beside this script so the bench can be edited in Blender and exported offline.
"""
from pathlib import Path
import shutil
import bpy


PROJECT = Path(__file__).resolve().parents[1]
SOURCE = PROJECT / "scripts" / "lab-bench-source.blend"
OUTPUT = PROJECT / "src" / "assets" / "models" / "lab-bench.glb"
PUBLIC_COPY = PROJECT / "public" / "models" / "lab-bench.glb"


def main() -> None:
    if not bpy.app.background:
        raise RuntimeError("Use Blender in background mode to export the saved bench.")
    if not SOURCE.exists():
        raise FileNotFoundError(f"缺少 Blender 源文件: {SOURCE}")
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    PUBLIC_COPY.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    bench = bpy.data.collections.get("COL_LabBench_Final")
    if bench is None or not any(obj.type == "MESH" for obj in bench.all_objects):
        raise RuntimeError("Missing laboratory bench mesh collection.")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bench.all_objects:
        if obj.type == "MESH":
            obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
        export_lights=False,
        export_cameras=False,
    )
    shutil.copy2(OUTPUT, PUBLIC_COPY)
    print(f"已导出 {OUTPUT}，并同步到 {PUBLIC_COPY}")


if __name__ == "__main__":
    main()
