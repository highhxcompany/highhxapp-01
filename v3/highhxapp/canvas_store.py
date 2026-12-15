"""Validated JSON Canvas documents with atomic optimistic writes."""

from hashlib import sha256
import json
import math
from pathlib import Path
from threading import Lock

from .storage import clean_name, write_atomic


class CanvasStore:
    MAX_BYTES = 8 * 1024 * 1024
    MAX_NODES = 3000
    MAX_EDGES = 6000
    MAX_POINTS = 100000
    NODE_TYPES = {"text", "file", "link", "group"}
    SIDES = {"top", "right", "bottom", "left"}
    _write_lock = Lock()

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()
        self.directory = self.root / "Canvases"

    def _path(self, name: str) -> Path:
        if (not isinstance(name, str) or not name or len(name) > 160 or name.startswith(".")
                or "/" in name or "\\" in name or not name.endswith(".canvas")):
            raise ValueError("Choose a valid canvas filename.")
        target = self.directory / name
        if target.resolve() != target or self.directory.is_symlink():
            raise ValueError("Canvas files must be stored directly in the local Canvases folder.")
        return target

    @staticmethod
    def _identifier(value) -> bool:
        return isinstance(value, str) and 0 < len(value) <= 128

    @staticmethod
    def _number(value, *, minimum=-10000000, maximum=10000000) -> bool:
        return type(value) in (int, float) and minimum <= value <= maximum and math.isfinite(value)

    @staticmethod
    def vault_reference(value) -> bool:
        if not isinstance(value, str) or not value or len(value) > 1024:
            return False
        path = Path(value)
        return (not path.is_absolute() and bool(path.parts) and "\\" not in value
                and not any(part.startswith(".") for part in path.parts))

    def _node(self, node) -> None:
        if not isinstance(node, dict) or not self._identifier(node.get("id")):
            raise ValueError("Each canvas node needs an identifier.")
        node_type = node.get("type")
        if not isinstance(node_type, str) or node_type not in self.NODE_TYPES:
            raise ValueError("The canvas includes an unsupported node type.")
        for coordinate in ("x", "y"):
            if not self._number(node.get(coordinate)):
                raise ValueError("Canvas coordinates must be finite and within the supported range.")
        for dimension in ("width", "height"):
            if not self._number(node.get(dimension), minimum=1, maximum=100000):
                raise ValueError("Canvas dimensions are out of range.")
        if node_type == "text" and (not isinstance(node.get("text"), str) or len(node["text"]) > 60000):
            raise ValueError("Canvas text must be no longer than 60,000 characters.")
        if node_type == "file" and not self.vault_reference(node.get("file")):
            raise ValueError("Canvas file cards require vault-relative paths.")
        if node_type == "group" and ("label" in node and not isinstance(node["label"], str)):
            raise ValueError("Canvas group labels must be text.")
        if node_type == "link" and (not isinstance(node.get("url"), str) or len(node["url"]) > 3000):
            raise ValueError("A link card requires a URL.")
        extra = node.get("highhx", {})
        if not isinstance(extra, dict):
            raise ValueError("Invalid canvas node properties.")
        if "angle" in extra and not self._number(extra["angle"], minimum=-360, maximum=360):
            raise ValueError("Invalid rotation angle.")
        points = extra.get("points", [])
        if not isinstance(points, list) or len(points) > 12000:
            raise ValueError("A single stroke contains too many points.")
        for point in points:
            if (not isinstance(point, list) or len(point) != 3 or
                    not all(self._number(value, minimum=-100000, maximum=100000)
                            for value in point[:2]) or not self._number(point[2], minimum=0, maximum=1)):
                raise ValueError("Invalid stroke coordinates.")

    def validate(self, document) -> None:
        self._encode(document)

    def _encode(self, document) -> str:
        if not isinstance(document, dict):
            raise ValueError("Choose a JSON Canvas document.")
        nodes, edges = document.get("nodes"), document.get("edges")
        if not isinstance(nodes, list) or not isinstance(edges, list):
            raise ValueError("A canvas contains node and edge arrays.")
        if len(nodes) > self.MAX_NODES or len(edges) > self.MAX_EDGES:
            raise ValueError("This canvas exceeds the supported object limit.")
        ids = set()
        point_count = 0
        for node in nodes:
            self._node(node)
            if node["id"] in ids:
                raise ValueError("Canvas node identifiers must be unique.")
            ids.add(node["id"])
            point_count += len(node.get("highhx", {}).get("points", []))
        if point_count > self.MAX_POINTS:
            raise ValueError("This canvas contains too many drawing points.")
        edge_ids = set()
        for edge in edges:
            if not isinstance(edge, dict) or not self._identifier(edge.get("id")) or edge["id"] in edge_ids:
                raise ValueError("Canvas edge identifiers must be unique.")
            if any(not self._identifier(edge.get(field)) or edge[field] not in ids
                   for field in ("fromNode", "toNode")):
                raise ValueError("A connector references a missing node.")
            if "label" in edge and (not isinstance(edge["label"], str) or len(edge["label"]) > 3000):
                raise ValueError("Canvas connector labels must be text.")
            for field in ("fromSide", "toSide"):
                if field in edge and (not isinstance(edge[field], str) or edge[field] not in self.SIDES):
                    raise ValueError("Invalid connector direction.")
            edge_ids.add(edge["id"])
        encoded = json.dumps(document, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        if len(encoded.encode("utf-8")) > self.MAX_BYTES:
            raise ValueError("Canvas documents are limited to 8 MiB.")
        return encoded

    def list(self) -> list[str]:
        if not self.directory.exists() or self.directory.is_symlink():
            return []
        return sorted(path.name for path in self.directory.glob("*.canvas")
                      if not path.name.startswith(".") and not path.is_symlink() and path.is_file())

    def load(self, name: str) -> dict:
        path = self._path(name)
        if not path.is_file():
            raise ValueError("This canvas no longer exists.")
        with path.open("rb") as stream:
            raw = stream.read(self.MAX_BYTES + 1)
        if len(raw) > self.MAX_BYTES:
            raise ValueError("This canvas exceeds the supported file size.")
        try:
            document = json.loads(raw)
            self._encode(document)
        except (UnicodeError, json.JSONDecodeError, RecursionError) as error:
            raise ValueError("This canvas is not valid JSON Canvas.") from error
        return {"name": name, "document": document, "revision": sha256(raw).hexdigest()}

    def create(self, title: str, document=None) -> dict:
        if not isinstance(title, str):
            raise ValueError("Enter a canvas name.")
        title = clean_name(title, "Untitled canvas")
        encoded = self._encode({"nodes": [], "edges": []} if document is None else document)
        with self._write_lock:
            name = title + ".canvas"
            path = self._path(name)
            self.directory.mkdir(exist_ok=True)
            suffix = 2
            while path.exists():
                name = f"{title} {suffix}.canvas"
                path = self._path(name)
                suffix += 1
            write_atomic(path, encoded)
            return self.load(name)

    def save(self, name: str, revision: str, document) -> dict:
        encoded = self._encode(document)
        with self._write_lock:
            current = self.load(name)
            if revision != current["revision"]:
                raise ValueError("This canvas changed on disk. Export your draft before reopening it.")
            write_atomic(self._path(name), encoded)
        return {"revision": sha256(encoded.encode("utf-8")).hexdigest()}

    def asset_names(self) -> set[str]:
        """Keep attachments owned by canvases out of the orphan cleanup list."""
        names = set()
        for name in self.list():
            for node in self.load(name)["document"]["nodes"]:
                if node["type"] == "file":
                    path = Path(node["file"])
                    if len(path.parts) == 2 and path.parts[0] == "_assets":
                        names.add(path.parts[1])
        return names

    def attachment(self, relative: str) -> Path:
        if not self.vault_reference(relative):
            raise ValueError("Invalid canvas attachment path.")
        path = self.root / relative
        if path.resolve() != path or not path.is_file() or path.suffix.lower() in {".md", ".canvas"}:
            raise ValueError("Canvas attachment is unavailable.")
        return path
