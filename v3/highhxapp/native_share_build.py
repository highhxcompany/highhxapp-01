"""Optional signed macOS capabilities and the app-group-backed sharing target."""

import os
import datetime
import hashlib
from pathlib import Path
import plistlib
import re
import subprocess
from shutil import copyfile
from tempfile import TemporaryDirectory

from .resources import asset


def signing_identity() -> str | None:
    return os.environ.get("HIGHHX_MAC_SIGNING_IDENTITY") or os.environ.get("HIGHHX_SHARE_SIGNING_IDENTITY")


FILTER = "com.highhx.app.filter"
NETWORK = "com.apple.developer.networking.networkextension"
INSTALL = "com.apple.developer.system-extension.install"
GROUPS = "com.apple.security.application-groups"
CAPABILITY = "content-filter-provider-systemextension"


def filter_permissions(team, identifier):
    result = {NETWORK: [CAPABILITY], GROUPS: [team + ".com.highhx.app.filter"],
              "com.apple.application-identifier": team + "." + identifier,
              "com.apple.developer.team-identifier": team}
    result[INSTALL if identifier == "com.highhx.app" else "com.apple.security.app-sandbox"] = True
    return result


def filter_signing(identity, provider):
    host = os.environ.get("HIGHHX_MAC_PROVISIONING_PROFILE")
    if not host or not identity:
        raise ValueError("Provide the host profile and Developer ID Application identity.")
    if not Path(host).is_file() or not Path(provider).is_file():
        raise ValueError("The host and extension provisioning profiles must both be readable files.")
    available = subprocess.check_output(["/usr/bin/security", "find-identity", "-v", "-p", "codesigning"], text=True)
    matches = [(digest, name) for digest, name in re.findall(r'([A-F0-9]{40}) "([^"]+)"', available)
               if name.startswith("Developer ID Application: ") and identity in (digest, name)]
    if len(matches) != 1:
        raise ValueError("Select one valid Developer ID Application identity by full name or SHA-1.")
    digest, name = matches[0]
    team = name.split("(")[-1].rstrip(")")
    if not re.fullmatch("[A-Z0-9]{10}", team):
        raise ValueError("Unable to determine signing team.")
    for path, identifier in ((host, "com.highhx.app"), (provider, FILTER)):
        raw = subprocess.check_output(["/usr/bin/security", "cms", "-D", "-i", str(path)])
        try:
            profile = plistlib.loads(raw)
        except plistlib.InvalidFileException as exc:
            raise ValueError(f"Unable to decode the provisioning profile for {identifier}.") from exc
        rights = profile.get("Entitlements", {})
        expected = filter_permissions(team, identifier)
        if (team not in profile.get("TeamIdentifier", []) or
                profile.get("ExpirationDate", datetime.datetime.min) <= datetime.datetime.utcnow() or
                not profile.get("ProvisionsAllDevices") or
                not any(hashlib.sha1(cert).hexdigest().upper() == digest for cert in profile.get("DeveloperCertificates", []))):
            raise ValueError(f"{identifier} needs a current Developer ID profile matching the signing certificate.")
        for key in ("com.apple.application-identifier", "com.apple.developer.team-identifier", INSTALL):
            if key in expected and rights.get(key) != expected[key]:
                raise ValueError(f"{identifier} profile does not authorize {key}.")
        if rights.get("com.apple.security.get-task-allow") or rights.get("get-task-allow"):
            raise ValueError(f"{identifier} requires distribution provisioning without debugging.")
        if CAPABILITY not in rights.get(NETWORK, []):
            raise ValueError(f"{identifier} profile needs {CAPABILITY}.")
    return digest, team


def sign_native_app(app: Path, universal: bool) -> None:
    group = os.environ.get("HIGHHX_SHARE_APP_GROUP")
    domain = os.environ.get("HIGHHX_ASSOCIATED_DOMAIN")
    identity = signing_identity()
    provider = os.environ.get("HIGHHX_FILTER_PROVISIONING_PROFILE")
    stage = os.environ.get("HIGHHX_FILTER_STAGE") == "1"
    if stage and (identity or provider or group or domain or os.environ.get("HIGHHX_MAC_PROVISIONING_PROFILE")):
        raise ValueError("Unsigned filter staging must be separate from release signing.")
    if provider and not identity:
        raise ValueError("A Developer ID signing identity is required for a network filter.")
    if (group or domain) and not identity:
        raise ValueError("A valid macOS signing identity is required for sharing or Universal Links.")
    if not identity and not stage:
        return

    app_info = app / "Contents" / "Info.plist"
    app_data = plistlib.loads(app_info.read_bytes())
    entitlements = {}
    if app_data.get("HIGHHXDistribution")=="store":
        if not os.environ.get("HIGHHX_MAC_PROVISIONING_PROFILE"):
            raise ValueError("A signed store app requires a matching provisioning profile")
        entitlements.update({"com.apple.security.app-sandbox":True,"com.apple.security.files.user-selected.read-write":True,
                             "com.apple.security.network.client":True,"com.apple.security.network.server":True,
                             "com.apple.security.device.audio-input":True,"com.apple.security.device.camera":True})
    if provider or stage:
        if app_data["CFBundleIdentifier"] != "com.highhx.app":
            raise ValueError("The filter requires the com.highhx.app host.")
        if stage:
            team = "$(DEVELOPMENT_TEAM)"
        else:
            identity, team = filter_signing(identity, provider)
        version = os.environ.get("HIGHHX_BUILD_NUMBER") or os.environ.get("HIGHHX_FILTER_BUILD","1")
        if not re.fullmatch(r"[1-9][0-9]{0,3}(?:[.][0-9]{1,2}){0,2}", version):
            raise ValueError("Use an increasing numeric HIGHHX_FILTER_BUILD such as 1.0.1.")
        app_data["CFBundleVersion"] = version
        app_data["NSSystemExtensionUsageDescription"] = "Apply your approved HIGHHXAPP socket policy."
        app_data["HIGHHXFilterStaged"] = stage
        entitlements.update(filter_permissions(team, "com.highhx.app"))
        add_filter_target(app, universal, app_data, identity, provider, team)
        if stage:
            app_info.write_bytes(plistlib.dumps(app_data))
            (app.parent / (app.name + ".host.entitlements")).write_bytes(plistlib.dumps(entitlements))
            return
    if group:
        if not re.fullmatch(r"[A-Za-z0-9.-]{5,150}", group):
            raise ValueError("Invalid macOS share app group.")
        app_data["HIGHHXShareGroup"] = group
        entitlements.setdefault(GROUPS, []).append(group)
        add_share_target(app, universal, app_data, group, identity)
    if domain:
        if len(domain) > 253 or not re.fullmatch(
                r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}", domain):
            raise ValueError("Enter the lowercase hostname for Universal Links.")
        app_data["HIGHHXAssociatedDomain"] = domain
        entitlements["com.apple.developer.associated-domains"] = ["applinks:" + domain]
    app_info.write_bytes(plistlib.dumps(app_data))
    if provisioning := os.environ.get("HIGHHX_MAC_PROVISIONING_PROFILE"):
        copyfile(provisioning, app / "Contents" / "embedded.provisionprofile")
    with TemporaryDirectory(prefix="highhx-sign-") as temporary:
        permissions = Path(temporary) / "host.plist"
        permissions.write_bytes(plistlib.dumps(entitlements))
        subprocess.run(["codesign", "--force", "--options", "runtime", "--timestamp", "--sign", identity,
                        "--entitlements", str(permissions), str(app)], check=True)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", str(app)], check=True)


def add_share_target(app: Path, universal: bool, app_data: dict, group: str, identity: str) -> None:
    extension = app / "Contents" / "PlugIns" / "ShareToHIGHHXAPP.appex" / "Contents"
    binaries = extension / "MacOS"
    binaries.mkdir(parents=True)
    plist = {
        "CFBundleIdentifier": app_data["CFBundleIdentifier"] + ".share",
        "CFBundleName": "Share to HIGHHXAPP", "CFBundleDisplayName": "HIGHHXAPP",
        "CFBundlePackageType": "XPC!", "CFBundleExecutable": "share",
        "CFBundleShortVersionString": app_data["CFBundleShortVersionString"],
        "CFBundleVersion": app_data["CFBundleVersion"], "HIGHHXShareGroup": group,
        "NSExtension": {
            "NSExtensionPointIdentifier": "com.apple.share-services",
            "NSExtensionPrincipalClass": "HighHXShareController",
            "NSExtensionAttributes": {"NSExtensionActivationRule": {
                "NSExtensionActivationSupportsText": True,
                "NSExtensionActivationSupportsWebURLWithMaxCount": 1,
            }},
        },
    }
    (extension / "Info.plist").write_bytes(plistlib.dumps(plist))
    with TemporaryDirectory(prefix="highhx-share-") as temporary:
        work = Path(temporary)
        source = work / "share.swift"
        source.write_text(asset("native/share.swift"), encoding="utf-8")
        outputs = []
        for architecture in (["arm64", "x86_64"] if universal else [None]):
            output = work / (architecture or "share")
            target = ["-target", architecture + "-apple-macos11.0"] if architecture else []
            subprocess.run(["swiftc", "-O", "-swift-version", "5", *target, "-parse-as-library", str(source), "-Xlinker", "-e", "-Xlinker", "_NSExtensionMain", "-o", str(output)], check=True)
            outputs.append(output)
        if universal:
            subprocess.run(["lipo", "-create", "-output", str(binaries / "share"), *map(str, outputs)], check=True)
        else:
            outputs[0].replace(binaries / "share")
        base = {"com.apple.security.application-groups": [group]}
        extension_entitlements = work / "extension.plist"
        extension_entitlements.write_bytes(plistlib.dumps({**base, "com.apple.security.app-sandbox": True}))
        provisioning = os.environ.get("HIGHHX_SHARE_PROVISIONING_PROFILE")
        if provisioning:
            copyfile(provisioning, extension / "embedded.provisionprofile")
        subprocess.run(["codesign", "--force", "--options", "runtime", "--timestamp", "--sign", identity,
                        "--entitlements", str(extension_entitlements), str(extension.parent)], check=True)


def add_filter_target(app, universal, metadata, identity, profile, team):
    identifier = FILTER
    permissions = filter_permissions(team, identifier)
    folder=app/"Contents"/"Library"/"SystemExtensions"/(identifier+".systemextension")/"Contents"
    binaries=folder/"MacOS"
    binaries.mkdir(parents=True,exist_ok=True)
    if profile:
        copyfile(profile,folder/"embedded.provisionprofile")
    info={"CFBundleIdentifier":identifier,"CFBundleExecutable":"HighhFilter","CFBundleName":"HIGHHXAPP Network Filter",
          "CFBundlePackageType":"SYSX","CFBundleVersion":metadata["CFBundleVersion"],
          "CFBundleShortVersionString":metadata["CFBundleShortVersionString"],"LSMinimumSystemVersion":"11.0",
          "NetworkExtension":{"NEMachServiceName":permissions[GROUPS][0]+".service",
            "NEProviderClasses":{"com.apple.networkextension.filter-data":"HighhNetworkFilter"}}}
    (folder/"Info.plist").write_bytes(plistlib.dumps(info))
    with TemporaryDirectory(prefix="highhx-filter-") as tmp:
        src=Path(tmp)/"NetworkFilter.swift"
        src.write_text(asset("native/NetworkFilter.swift"))
        builds=[]
        for arch in (["arm64","x86_64"] if universal else ["host"]):
            target=[] if arch=="host" else ["-target",arch+"-apple-macos11.0"]
            output=Path(tmp)/arch
            subprocess.run(["swiftc","-O","-swift-version","5",*target,"-parse-as-library",str(src),"-o",str(output)],check=True)
            builds.append(str(output))
        executable=binaries/"HighhFilter"
        if universal:
            subprocess.run(["lipo","-create",*builds,"-output",str(executable)],check=True)
        else:
            copyfile(builds[0],executable)
            executable.chmod(0o755)
        signing=Path(tmp)/"provider.plist"
        signing.write_bytes(plistlib.dumps(permissions))
        if not profile:
            copyfile(signing, app.parent / (app.name + ".filter.entitlements"))
            return
        subprocess.run(["codesign","--force","--options","runtime","--timestamp","--sign",identity,
                        "--entitlements",str(signing),str(folder.parent)],check=True)
        subprocess.run(["codesign", "--verify", "--strict", str(folder.parent)], check=True)
