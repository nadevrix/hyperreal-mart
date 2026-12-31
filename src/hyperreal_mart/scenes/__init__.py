"""Every file in this folder that defines SCENE is part of the exam."""

from importlib import import_module
from pathlib import Path

from .base import Scene

SCENES: dict[str, Scene] = {}
for _f in sorted(Path(__file__).parent.glob("*.py")):
    if _f.stem not in ("__init__", "base"):
        _scene = import_module(f"{__name__}.{_f.stem}").SCENE
        SCENES[_scene.id] = _scene
ORDER = sorted(SCENES, key=lambda i: (["easy", "normal", "hard"].index(SCENES[i].level), i))
