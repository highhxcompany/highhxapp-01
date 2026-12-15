"""Validation and execution contract for declarative community packages."""

from base64 import b64decode
import re

KINDS = {"plugin", "theme", "workflow", "template"}
PERMISSIONS = {"note:read", "note:write", "files:import", "files:export", "ui:theme", "ui:panel", "ui:canvas", "ui:database"}
OPERATIONS = {
    "word-count": {"note:read"}, "append": {"note:write"}, "template": {"note:write"},
    "report": {"note:read"}, "import-text": {"files:import", "note:write"},
    "export-text": {"files:export", "note:read"}, "theme": {"ui:theme"}, "panel": {"ui:panel"},
    "canvas-card": {"ui:canvas"}, "database-view": {"ui:database"},
}
ID = re.compile(r"[a-z0-9][a-z0-9_.-]{1,79}")
HEX = re.compile(r"#[A-Fa-f0-9]{6}")
VERSION = re.compile(r"(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})")


def version(value):
    if not isinstance(value, str) or not (match := VERSION.fullmatch(value)):
        raise ValueError("Use a major.minor.patch release version.")
    return tuple(map(int, match.groups()))


def identifier(value):
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ValueError("Invalid package, command, or publisher identifier.")
    return value


def text(value, limit, label):
    if not isinstance(value, str) or len(value) > limit or "\0" in value:
        raise ValueError(f"Invalid {label}.")
    return value


def keys(obj, allowed):
    if not isinstance(obj, dict) or set(obj) - set(allowed):
        raise ValueError("The package contains unsupported fields.")


def constraints(value):
    keys(value, {"min", "max"})
    lower = version(value.get("min", "0.0.0"))
    upper = version(value.get("max", "99999.99999.99999"))
    if lower > upper:
        raise ValueError("Version range is inverted.")
    return lower, upper


def allows(value, spec):
    lower, upper = constraints(spec)
    return lower <= version(value) <= upper


def analyze(document):
    keys(document, {"schema", "manifest", "commands", "settings", "screenshots"})
    if document.get("schema") != 1:
        raise ValueError("The package must use schema version 1.")
    manifest = document["manifest"]
    keys(manifest, {"id","name","publisher","version","kind","description","category","app","dependencies","permissions"})
    name = text(manifest["name"], 140, "package name").strip()
    if not name or manifest["kind"] not in KINDS:
        raise ValueError("Provide a package name and supported type.")
    identifier(manifest["id"]); identifier(manifest["publisher"]); version(manifest["version"])
    text(manifest.get("description", ""), 24000, "package description")
    text(manifest.get("category", "General"), 80, "category")
    constraints(manifest.get("app", {}))
    declared = manifest.get("permissions", [])
    if not isinstance(declared, list) or len(declared) > len(PERMISSIONS) or set(declared) - PERMISSIONS:
        raise ValueError("The package requests an unsupported permission.")
    dependencies = manifest.get("dependencies", {})
    if not isinstance(dependencies, dict) or len(dependencies) > 25:
        raise ValueError("Declare up to 25 package dependencies.")
    for dependency, limits in dependencies.items():
        identifier(dependency)
        if dependency == manifest["id"]:
            raise ValueError("A package cannot depend on itself.")
        constraints(limits)
    settings = document.get("settings", {})
    if not isinstance(settings, dict) or len(settings) > 25:
        raise ValueError("Declare up to 25 package settings.")
    for key, setting in settings.items():
        identifier(key)
        keys(setting, {"label", "default"})
        text(setting["label"], 140, "setting label")
        text(setting.get("default", ""), 2000, "setting default")
    commands = document.get("commands", [])
    if not isinstance(commands, list) or not 1 <= len(commands) <= 48:
        raise ValueError("Provide between 1 and 48 declarative commands.")
    used, seen = set(), set()
    for command in commands:
        keys(command, {"id","label","operation","text","accent","mode","extension","folder","sort","shortcut","surfaces","event"})
        cid = identifier(command["id"])
        operation = command["operation"]
        if cid in seen or operation not in OPERATIONS or not text(command["label"], 160, "command label").strip():
            raise ValueError("Invalid or duplicate command.")
        seen.add(cid);used |= OPERATIONS[operation]
        text(command.get("text", ""), 50000, "command text")
        text(command.get("folder", ""), 500, "database folder")
        if operation == "theme" and (command.get("mode") not in ("light","dark","system") or not HEX.fullmatch(command.get("accent", ""))):
            raise ValueError("Themes must declare a color and light, dark, or system mode.")
        if command.get("extension", "md") not in ("txt","md","csv","json"):
            raise ValueError("Unsupported text file extension.")
        if command.get("sort", "name") not in ("name","date"):
            raise ValueError("Unsupported database sort mode.")
        shortcut = text(command.get("shortcut",""),80,"keyboard shortcut")
        if shortcut and not re.fullmatch(r"Mod\+Alt\+(?:Shift\+)?[A-Z0-9]", shortcut):
            raise ValueError("Package shortcuts use Mod+Alt+letter or number.")
        surfaces = command.get("surfaces", [])
        if not isinstance(surfaces,list) or set(surfaces)-{"menu","sidebar","dashboard","editor","palette"}:
            raise ValueError("An unknown UI contribution was declared.")
        event = command.get("event")
        if event and (event not in ("activate","deactivate","note-saved") or operation not in ("panel","word-count","report")):
            raise ValueError("Lifecycle and note events support read-only panel and report commands.")
    if used - set(declared):
        raise ValueError("A command requires an undeclared permission.")
    screenshots = document.get("screenshots", [])
    if not isinstance(screenshots, list) or len(screenshots)>4:
        raise ValueError("Provide up to four PNG screenshots.")
    for image in screenshots:
        keys(image, {"name","png"})
        text(image["name"], 140, "screenshot name")
        blob = b64decode(text(image["png"],700000,"screenshot"),validate=True)
        if len(blob)<26 or not blob.startswith(b"\x89PNG\r\n\x1a\n") or blob[12:16]!=b"IHDR":
            raise ValueError("Package screenshots must be PNG images.")
        width,height = (int.from_bytes(blob[x:x+4],"big") for x in (16,20))
        if not 1<=width<=1600 or not 1<=height<=1200:
            raise ValueError("Package screenshots must fit 1600×1200 pixels.")
    warnings = ["Unsigned local packages require explicit approval."]
    if "note:write" in used:
        warnings.append("Note changes run only after you invoke a command.")
    if declared and set(declared)-used:
        warnings.append("Some declared permissions are unused by the package.")
    return {"manifest":manifest,"settings":settings,"commands":commands,"screenshots":screenshots,"warnings":warnings}


def invoke(command, granted, settings, supplied):
    operation = command["operation"]
    if not OPERATIONS[operation] <= set(granted):
        raise ValueError("This package command is missing an approved permission.")
    data = text(supplied.get("text",""),400000,"selected content")
    snippet = re.sub(r"{{setting:([a-z0-9_.-]+)}}",lambda m:settings.get(m[1],""),command.get("text",""))
    if operation=="word-count":
        return {"operation":"message","text":f"{len(data.split())} words"}
    if operation=="report":
        return {"operation":"report","text":f"{snippet}\n\nWords: {len(data.split())}\nCharacters: {len(data)}\nLines: {len(data.splitlines())}"}
    if operation=="import-text":
        return {"operation":"append","text":snippet+data}
    if operation=="export-text":
        return {"operation":"download","text":snippet+data,"extension":command.get("extension","md")}
    if operation in ("template","append","panel","canvas-card"):
        return {"operation":operation,"text":snippet}
    if operation=="theme":
        return {"operation":"theme","accent":command["accent"],"mode":command["mode"]}
    return {"operation":"database-view","folder":command.get("folder",""),"sort":command.get("sort","name")}
