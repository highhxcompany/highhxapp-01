"""Distribution choices are immutable bundle metadata. Secrets stay on the builder."""
from base64 import b64decode
import os
from pathlib import Path
import plistlib
import re
import subprocess
from urllib.parse import urlsplit


def settings():
    mode = os.environ.get("HIGHHX_MAC_DISTRIBUTION", "local")
    if mode not in ("local", "direct", "store"):
        raise ValueError("Unknown HIGHHX_MAC_DISTRIBUTION")
    if mode == "local":
        return {}, []
    build = os.environ.get("HIGHHX_BUILD_NUMBER", "")
    if not re.fullmatch(r"[1-9][0-9]{0,3}(?:\.[0-9]{1,2}){0,2}",build):
        raise ValueError("Set an increasing HIGHHX_BUILD_NUMBER.")
    info = {"HIGHHXDistribution":mode,"CFBundleVersion":build}
    if mode == "store":
        if any(os.environ.get(k) for k in ("HIGHHX_FILTER_STAGE","HIGHHX_FILTER_PROVISIONING_PROFILE","HIGHHX_SPARKLE_FRAMEWORK")):
            raise ValueError("Store builds exclude Sparkle and Developer ID filter targets.")
        return info, []
    framework = Path(os.environ.get("HIGHHX_SPARKLE_FRAMEWORK","")).resolve()
    if framework.name!="Sparkle.framework" or not (framework/"Sparkle").is_file():
        raise ValueError("Provide the signed Sparkle 2 macOS framework.")
    version = plistlib.loads((framework/"Resources/Info.plist").read_bytes())["CFBundleShortVersionString"]
    if not version.startswith("2."):
        raise ValueError("Sparkle 2 required")
    subprocess.run(["codesign","--verify","--deep","--strict",str(framework)],check=True)
    key=os.environ.get("HIGHHX_SPARKLE_PUBLIC_KEY","")
    if len(b64decode(key,validate=True))!=32:
        raise ValueError("Expected the public Ed25519 key from Sparkle generate_keys")
    for name,suffix in (("SUFeedURL","STABLE"),("HIGHHXBetaFeed","BETA"),("HIGHHXNightlyFeed","NIGHTLY")):
        url=os.environ.get("HIGHHX_FEED_"+suffix,"")
        if not url and suffix=="NIGHTLY":continue
        parsed=urlsplit(url)
        if parsed.scheme!="https" or not parsed.hostname or parsed.username is not None or parsed.query or parsed.fragment:
            raise ValueError("Expected public HTTPS feed for "+suffix)
        info[name]=url
    info.update(SUPublicEDKey=key,SUEnableAutomaticChecks=True,SUAutomaticallyUpdate=True,
                SUScheduledCheckInterval=86400,SURequireSignedFeed=True)
    return info,["-D","HIGHHX_SPARKLE","-F",str(framework.parent),"-framework","Sparkle",
                 "-Xlinker","-rpath","-Xlinker","@executable_path/../Frameworks"]


def configure(app,info):
    if not info:return
    if info["HIGHHXDistribution"]=="direct":
        dest=app/"Contents/Frameworks/Sparkle.framework"
        subprocess.run(["ditto",os.environ["HIGHHX_SPARKLE_FRAMEWORK"],str(dest)],check=True)
    path=app/"Contents/Info.plist"
    path.write_bytes(plistlib.dumps({**plistlib.loads(path.read_bytes()),**info}))
