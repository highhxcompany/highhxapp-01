"""macOS application review. No privileged helper, force quit, or direct launch database edits."""
from hashlib import sha256
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess

from .desktop_platform import DESKTOP

RUNNING = """
ObjC.import('AppKit')
function run(args) {
    const live=$.NSWorkspace.sharedWorkspace.runningApplications;
    const rows=[];
    for(let i=0;i<live.count;i++){
        const app=live.objectAtIndex(i);
        const path=ObjC.unwrap(app.bundleURL.path);
        if(!path || app.isTerminated)continue;
        const token=[app.processIdentifier,app.launchDate.timeIntervalSince1970,path].join(':');
        if(args.length && args[0]===token){
            if(!app.terminate)throw Error('Application refused the quit request.');
            return JSON.stringify({requested:true});
        }
        rows.push({pid:app.processIdentifier,path:path,token:token,background:app.activationPolicy!==0});
    }
    if(args.length)throw Error('The running application changed. Refresh before trying again.');
    return JSON.stringify(rows);
}
"""
LOGIN = """
on run argv
    set operation to item 1 of argv
    tell application "System Events"
        if operation is "list" then
            set resultPaths to {}
            repeat with entry in login items
                try
                    set end of resultPaths to (path of entry as text)
                end try
            end repeat
            set AppleScript's text item delimiters to linefeed
            return resultPaths as text
        end if
        set targetPath to item 2 of argv
        repeat with entry in login items
            if path of entry is targetPath then
                if operation is "remove" then
                    delete entry
                    return "removed"
                end if
                error "Already in Login Items."
            end if
        end repeat
        if operation is "add" then
            make login item at end with properties {path:targetPath, hidden:false}
            return "added"
        end if
        error "Login item changed. Refresh and try again."
    end tell
end run
"""


def run_script(script, *args):
    command = ["/usr/bin/osascript"]
    if script == RUNNING:
        command += ["-l", "JavaScript"]
    try:
        proc = subprocess.run([*command, "-e", script, *args], stdin=subprocess.DEVNULL,
                              capture_output=True, text=True, timeout=45)
    except subprocess.TimeoutExpired as exc:
        raise ValueError("macOS timed out. Check permissions and refresh before retrying.") from exc
    if proc.returncode:
        raise ValueError(proc.stderr.strip()[:400] or "macOS denied the operation.")
    return proc.stdout.rstrip("\n")


def allowed_install_folder(folder):
    return folder in (Path("/Applications"), Path.home().resolve() / "Applications")


def bundle(path):
    if (not allowed_install_folder(path.parent) or path.suffix != ".app" or not path.is_dir()
            or path.resolve(strict=True) != path or any(c in str(path) for c in "\n\r")
            or path.stem.casefold() in {"highhxapp", "jot"}):
        raise ValueError("Select an installed, non-system application.")
    source = path / "Contents/Info.plist"
    if source.resolve(strict=True) != source or not source.is_file() or source.stat().st_size > 4194304:
        raise ValueError("Invalid bundle metadata.")
    raw = source.read_bytes()
    meta = plistlib.loads(raw)
    identifier = meta.get("CFBundleIdentifier", "")
    if (not isinstance(identifier, str) or not re.fullmatch(r"[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+", identifier)
            or identifier.lower().startswith(("com.apple.", "com.highhx.")) or
            meta.get("CFBundlePackageType") != "APPL"):
        raise ValueError("Protected or unsupported application.")
    info = path.stat()
    stamp = f"{info.st_dev}:{info.st_ino}:{info.st_mtime_ns}:{sha256(raw).hexdigest()}"
    return {"name": path.stem, "path": str(path), "identifier": identifier,
            "version": str(meta.get("CFBundleShortVersionString", "")), "stamp": stamp}


def applications():
    result = []
    for entry in DESKTOP.applications({}):
        try:
            result.append(bundle(Path(entry["path"])))
        except (OSError, ValueError, plistlib.InvalidFileException, AttributeError):
            continue
    return sorted(result, key=lambda row: row["name"].casefold())


def leftovers(app):
    library = Path.home().resolve() / "Library"
    identifier = app["identifier"]
    entries = []
    for category, names in (
        ("Caches", [identifier, app["name"]]), ("Logs", [identifier, app["name"]]),
        ("Preferences", [identifier + ".plist"]), ("Application Support", [identifier, app["name"]]),
        ("Saved Application State", [identifier + ".savedState"]), ("HTTPStorages", [identifier]),
        ("WebKit", [identifier]), ("Containers", [identifier]),
    ):
        for name in dict.fromkeys(names):
            candidate = library / category / name
            try:
                if candidate.exists() and candidate.resolve(strict=True) == candidate:
                    entries.append({"path":str(candidate), "category":category,
                                    "scan":category in ("Caches", "Logs") and candidate.is_dir()})
            except OSError:
                continue
    return entries


def running():
    rows = json.loads(run_script(RUNNING))
    if not rows:
        raise ValueError("macOS did not expose a running application session. Open HIGHHXAPP in your desktop session.")
    return rows


def app_action(cleaner, data):
    action = data["action"]
    if action == "tools":
        return background_tools()
    if action == "stop-tool":
        return stop_tool(data)
    if action == "apps":
        return applications()
    if action == "login-settings":
        DESKTOP.execute(["/usr/bin/open", "x-apple.systempreferences:com.apple.LoginItems-Settings.extension"])
        return {"ok": True}
    if action == "login-list":
        return run_script(LOGIN, "list").splitlines()
    if action == "running":
        installed = {app["path"]:app for app in applications()}
        return [dict(row, name=installed[row["path"]]["name"], stamp=installed[row["path"]]["stamp"]) for row in running() if row["path"] in installed]
    app = bundle(Path(data["path"]))
    if data.get("stamp") != app["stamp"]:
        raise ValueError("The app changed. Refresh the application list.")
    if action == "review-app":
        return leftovers(app)
    if action == "reveal-leftover":
        if data["item"] not in [row["path"] for row in leftovers(app)]:
            raise ValueError("No matching application data found.")
        DESKTOP.reveal(Path(data["item"]))
        return {"ok":True}
    if data.get("confirm") is not True:
        raise ValueError("Explicit confirmation is required.")
    if action in ("login-add", "login-remove"):
        operation = action.split("-")[1]
        result = run_script(LOGIN, operation, app["path"])
        if result not in ("added", "removed"):
            raise ValueError("Check Login Items in System Settings.")
        return {"result":result}
    processes = [row for row in running() if row["path"] == app["path"]]
    if action == "quit":
        if not any(row["token"] == data["token"] for row in processes):
            raise ValueError("Process changed. Refresh before requesting quit.")
        return json.loads(run_script(RUNNING, data["token"]))
    if action == "uninstall":
        if processes:
            raise ValueError("Quit the application first.")
        with cleaner.guard:
            path = Path(app["path"])
            if bundle(path) != app:
                raise ValueError("The app changed. Review it again.")
            return cleaner.move(path, int(app["stamp"].split(":")[1]))
    raise ValueError("Unknown application operation.")


def background_tools():
    """Limit signal-based controls to the user's noninteractive, non-system tools."""
    from .system_monitor import system_command

    rows = {}
    for line in system_command("/bin/ps", "-axo", "pid=,ppid=,uid=,tty=,lstart=,comm=").splitlines():
        parts = line.split(None, 9)
        if len(parts) != 10 or not all(x.isdigit() for x in parts[:3]):
            continue
        rows[int(parts[0])] = parts
    protected = {0, 1}
    current = os.getpid()
    while current in rows and current not in protected:
        protected.add(current)
        current = int(rows[current][1])
    protected.add(os.getppid())
    home = Path.home().resolve()
    roots = (home / "bin", home / ".local/bin", Path("/usr/local"), Path("/opt/homebrew"))
    result = []
    for pid, parts in rows.items():
        path = Path(parts[9])
        if (pid in protected or int(parts[2]) != os.getuid() or not os.getuid()
                or parts[3] not in ("??", "?") or not any(path.is_relative_to(root) for root in roots)
                or not path.is_file() or path.resolve() != path):
            continue
        result.append({"pid":pid, "name":path.name, "path":str(path), "background":True,
                       "token":sha256("\0".join(parts).encode()).hexdigest()})
    return result


def stop_tool(data):
    import signal
    if data.get("confirm") is not True:
        raise ValueError("Confirm the background process first.")
    for row in background_tools():
        if row["token"] == data["token"] and row["path"] == data["path"]:
            os.kill(row["pid"], signal.SIGTERM)
            return {"requested":True}
    raise ValueError("Process identity changed. Refresh the list.")
