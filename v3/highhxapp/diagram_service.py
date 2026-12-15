"""Optional local PlantUML adapter. Never forwards document content to a service."""

import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET


SVG="http://www.w3.org/2000/svg"
ELEMENTS={"svg","g","path","rect","line","polyline","polygon","circle","ellipse","text","tspan",
          "defs","marker","linearGradient","radialGradient","stop","clipPath","title","desc"}
PROHIBITED=re.compile(r"(?im)^\s*!|<\s*(?:img|script)|\b(?:file|https?|ftp|jar):|\[\[")


class PlantUML:
    def command(self):
        local=shutil.which("plantuml")
        if local:return [local,"-tsvg","-pipe","-charset","UTF-8"]
        jar=os.environ.get("HIGHHX_PLANTUML_JAR")
        java=shutil.which("java")
        if jar and java and Path(jar).is_file():
            return [java,"-DPLANTUML_SECURITY_PROFILE=SANDBOX","-Djava.awt.headless=true","-jar",str(Path(jar).resolve()),
                    "-tsvg","-pipe","-charset","UTF-8"]
        return None

    @staticmethod
    def sanitize(xml):
        if len(xml)>5*1024*1024 or re.search(br"<!\s*(?:DOCTYPE|ENTITY)",xml,re.I):
            raise ValueError("Unexpected or oversized PlantUML output.")
        try:root=ET.fromstring(xml)
        except ET.ParseError as error:raise ValueError("PlantUML did not return valid SVG.") from error
        if root.tag!=f"{{{SVG}}}svg":raise ValueError("Expected SVG from PlantUML.")
        count=0
        def clean(parent):
            nonlocal count
            count+=1
            if count>20000:raise ValueError("SVG element limit exceeded.")
            for attribute,value in list(parent.attrib.items()):
                name=attribute.split("}")[-1].lower()
                if (name.startswith("on") or name in ("href","src","style") or
                    re.search(r"url\((?!#[\w-]+\))|javascript:|data:",value,re.I)):
                    del parent.attrib[attribute]
            for child in list(parent):
                if not child.tag.startswith(f"{{{SVG}}}") or child.tag.split("}")[-1] not in ELEMENTS:
                    parent.remove(child)
                else:clean(child)
        clean(root)
        ET.register_namespace("",SVG)
        return ET.tostring(root,encoding="unicode")

    def render(self,source):
        if not isinstance(source,str) or not 1<=len(source)<=25000:
            raise ValueError("PlantUML source must contain 1–25,000 characters.")
        if PROHIBITED.search(source):
            raise ValueError("PlantUML imports, URLs, links, and preprocessor directives are disabled.")
        cmd=self.command()
        if not cmd:raise ValueError("Install the local PlantUML CLI or set HIGHHX_PLANTUML_JAR to a trusted JAR.")
        env={key:os.environ[key] for key in ("PATH","LANG","LC_ALL","JAVA_HOME","SYSTEMROOT") if key in os.environ}
        env.update(PLANTUML_SECURITY_PROFILE="SANDBOX",PLANTUML_LIMIT_SIZE="4096")
        with TemporaryDirectory(prefix="highhx-diagram-") as directory:
            try:
                result=subprocess.run(cmd,input=source.encode("utf-8"),capture_output=True,cwd=directory,env=env,timeout=12)
            except subprocess.TimeoutExpired as error:raise ValueError("PlantUML rendering exceeded 12 seconds.") from error
        if result.returncode:
            text=result.stderr.decode("utf-8","replace").strip()
            raise ValueError("PlantUML rendering failed"+(": "+text.splitlines()[-1][:300] if text else "."))
        return self.sanitize(result.stdout)
