"""Small platform ports for operations initiated from the workspace shell."""

from dataclasses import dataclass
import os
from pathlib import Path
import shutil
import subprocess
import sys
from typing import Protocol


class Desktop(Protocol):
    def reveal(self,path:Path)->None: ...
    def open(self,path:Path)->None: ...
    def choose_folder(self)->str: ...
    def notify(self,title:str,message:str)->None: ...


class ProcessRunner(Protocol):
    def run(self,args:list[str],**options)->subprocess.CompletedProcess: ...
    def start(self,args:list[str],**options)->subprocess.Popen: ...


class LocalProcessRunner:
    def run(self,args,**options):
        return subprocess.run(args,**options)

    def start(self,args,**options):
        return subprocess.Popen(args,**options)


@dataclass
class DesktopPlatform:
    name:str
    process:ProcessRunner

    def execute(self,args,timeout=12):
        result=self.process.run(args,stdin=subprocess.DEVNULL,capture_output=True,text=True,timeout=timeout)
        if result.returncode:
            raise ValueError(result.stderr.strip()[:600] or "The operating system did not complete the request.")
        return result.stdout.strip()

    def applications(self, data):
        if self.name != "darwin":
            return []
        bundles = {}
        for root in (Path("/Applications"), Path("/System/Applications"), Path.home().resolve() / "Applications"):
            for folder in (root, root / "Utilities"):
                if folder.resolve() != folder:
                    continue
                for app in folder.glob("*.app"):
                    if app.is_dir() and not app.is_symlink() and (app / "Contents/Info.plist").is_file():
                        bundles[str(app)] = app.stem
        if "launch" in data:
            path = data["launch"]
            if data.get("confirmed") is not True or not isinstance(path, str) or path not in bundles:
                raise ValueError("Confirm a currently installed application.")
            self.open(Path(path))
            return {"opened": path}
        return [{"name": name, "path": path} for path, name in sorted(bundles.items())]

    def open(self,path):
        if self.name=="darwin":
            self.execute(["/usr/bin/open",str(path)])
        elif self.name=="win32":
            os.startfile(str(path))
        else:
            tool=shutil.which("xdg-open")
            if not tool:raise ValueError("Install xdg-open to open local files from this workspace.")
            self.process.start([tool,str(path)],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)

    def reveal(self,path):
        if self.name=="darwin":
            self.execute(["/usr/bin/open","-R",str(path)])
        elif self.name=="win32":
            self.process.start(["explorer.exe","/select,"+str(path)],stdin=subprocess.DEVNULL,
                               stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        else:
            self.open(path if path.is_dir() else path.parent)

    def choose_folder(self):
        if self.name=="darwin":
            return self.execute(["/usr/bin/osascript","-e",'POSIX path of (choose folder with prompt "Open a folder in HIGHHXAPP")'],300)
        if self.name=="win32":
            script=("Add-Type -AssemblyName System.Windows.Forms; "
                    "$picker = New-Object System.Windows.Forms.FolderBrowserDialog; "
                    "if ($picker.ShowDialog() -eq 'OK') { $picker.SelectedPath }")
            return self.execute(["powershell.exe","-NoProfile","-STA","-Command",script],300)
        tool=shutil.which("zenity")
        if not tool:raise ValueError("Install Zenity to use the Linux file picker, or enter a folder path.")
        return self.execute([tool,"--file-selection","--directory","--title","Open a folder in HIGHHXAPP"],300)

    def notify(self,title,message):
        if self.name=="darwin":
            script="on run argv\n display notification (item 2 of argv) with title (item 1 of argv)\nend run"
            self.execute(["/usr/bin/osascript","-e",script,title,message])
        elif self.name=="win32":
            # Offline PowerShell message box fallback when a packaged toast identity is unavailable.
            script=("Add-Type -AssemblyName System.Windows.Forms; "
                    "[System.Windows.Forms.MessageBox]::Show($env:HIGHHX_NOTICE, $env:HIGHHX_NOTICE_TITLE)")
            environment=dict(os.environ,HIGHHX_NOTICE=message,HIGHHX_NOTICE_TITLE=title)
            environment.pop("JOT_TOKEN",None)
            self.process.start(["powershell.exe","-NoProfile","-Command",script],
                               env=environment,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        else:
            tool=shutil.which("notify-send")
            if not tool:raise ValueError("Install notify-send for Linux desktop notifications.")
            self.execute([tool,"--",title,message])


DESKTOP:Desktop=DesktopPlatform(sys.platform, LocalProcessRunner())
