"""Transactional local marketplace and trust-aware package resolution."""

from hashlib import sha256
import json
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from highhxapp.local_database import LocalDatabase
from highhxapp.package_contract import allows, analyze, identifier, invoke, text, version
from highhxapp.package_signing import fingerprint, verify

SCHEMA=((
    "CREATE TABLE publishers (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL)",
    "CREATE TABLE packages (id TEXT NOT NULL, version TEXT NOT NULL, artifact TEXT NOT NULL, digest TEXT NOT NULL, signature TEXT NOT NULL, signer TEXT NOT NULL, PRIMARY KEY(id,version))",
    "CREATE TABLE installed (id TEXT PRIMARY KEY, version TEXT NOT NULL, enabled INTEGER NOT NULL, granted TEXT NOT NULL, settings TEXT NOT NULL, FOREIGN KEY(id,version) REFERENCES packages(id,version))",
    "CREATE TABLE reports (number INTEGER PRIMARY KEY, package TEXT NOT NULL, version TEXT NOT NULL, message TEXT NOT NULL, time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    "CREATE TABLE events (number INTEGER PRIMARY KEY, package TEXT NOT NULL, action TEXT NOT NULL, time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
),)
LIMIT=12*1024*1024


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class PackageRegistry:
    def __init__(self, root, app_version):
        self.db=LocalDatabase(root/".highhx-marketplace.sqlite3",SCHEMA)
        self.app_version=app_version

    @staticmethod
    def parse(artifact):
        return analyze(json.loads(text(artifact,3*1024*1024,"package artifact")))

    def fetch(self, url):
        address=urlsplit(url)
        if address.scheme!="https" or not address.hostname or address.username is not None or address.password is not None or address.fragment:
            raise ValueError("Use an HTTPS registry URL without credentials.")
        req=Request(url,headers={"Accept":"application/json","User-Agent":"HIGHHXAPP marketplace"})
        try:
            with build_opener(NoRedirects()).open(req,timeout=15) as response:
                data=response.read(LIMIT+1)
        except OSError as exc:
            raise ValueError("The remote registry could not be downloaded.") from exc
        if len(data)>LIMIT:raise ValueError("Registry response exceeds 12 MiB.")
        document=json.loads(data)
        if document.get("schema")!=1 or not isinstance(document.get("packages"),list):
            raise ValueError("Unsupported remote registry schema.")
        return document["packages"]

    def publish_key(self, db, data):
        public=data["key"].strip()
        actual=fingerprint(public)
        claimed=data["fingerprint"].replace(":","").strip().lower()
        if claimed!=actual:
            raise ValueError("The key does not match the pinned SHA-256 fingerprint.")
        publisher=identifier(data["id"])
        previous=db.execute("SELECT fingerprint FROM publishers WHERE id=?",(publisher,)).fetchone()
        if previous and previous["fingerprint"]!=actual:
            raise ValueError("Publisher key rotation requires a new publisher identity.")
        db.execute("INSERT INTO publishers VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,description=excluded.description",
                   (publisher,text(data["name"],140,"publisher name"),text(data.get("description",""),3000,"publisher description"),public,actual))
        return {"fingerprint":actual}

    def ingest(self, db, envelope, remote=False):
        artifact=envelope["artifact"]
        package=self.parse(artifact)
        manifest=package["manifest"]
        blob=artifact.encode()
        digest=sha256(blob).hexdigest()
        signature=envelope.get("signature","")
        signer=""
        if envelope.get("sha256",digest)!=digest or (remote and not envelope.get("sha256")):
            raise ValueError("Package SHA-256 integrity verification failed.")
        publisher=db.execute("SELECT key,fingerprint FROM publishers WHERE id=?",(manifest["publisher"],)).fetchone()
        if signature:
            if publisher is None:
                raise ValueError("Pin the publisher's verified key before importing this package.")
            verify(publisher["key"],signature,blob)
            signer=publisher["fingerprint"]
        elif remote:
            raise ValueError("The remote registry returned an unsigned artifact.")
        key=(manifest["id"],manifest["version"])
        family=db.execute("SELECT artifact FROM packages WHERE id=? LIMIT 1",(key[0],)).fetchone()
        if family and self.parse(family["artifact"])["manifest"]["publisher"]!=manifest["publisher"]:
            raise ValueError("A package version must retain its original publisher identity.")
        existing=db.execute("SELECT digest,signer FROM packages WHERE id=? AND version=?",key).fetchone()
        if existing and existing["digest"]!=digest:
            raise ValueError("This version already exists with different content.")
        db.execute("INSERT INTO packages VALUES (?,?,?,?,?,?) ON CONFLICT(id,version) DO UPDATE SET "
                   "signature=CASE WHEN excluded.signer!='' THEN excluded.signature ELSE packages.signature END,"
                   "signer=CASE WHEN excluded.signer!='' THEN excluded.signer ELSE packages.signer END",
                   (*key,artifact,digest,signature,signer))
        return manifest

    def load(self, db, package, release):
        row=db.execute("SELECT * FROM packages WHERE id=? AND version=?",(package,release)).fetchone()
        if not row:raise ValueError("The requested package version is unavailable.")
        if sha256(row["artifact"].encode()).hexdigest()!=row["digest"]:
            raise ValueError("Installed package integrity validation failed.")
        result=self.parse(row["artifact"])
        if result["manifest"]["id"]!=package or result["manifest"]["version"]!=release:
            raise ValueError("The package manifest does not match its registry identity.")
        result["digest"]=row["digest"]
        result["signed"]=bool(row["signer"])
        if row["signer"]:
            key=db.execute("SELECT key,fingerprint FROM publishers WHERE id=?",(result["manifest"]["publisher"],)).fetchone()
            if not key or key["fingerprint"]!=row["signer"]:raise ValueError("Package publisher trust changed.")
            result["warnings"]=[warning for warning in result["warnings"] if not warning.startswith("Unsigned")]
        return result

    def resolve(self, db, package, release):
        resolved={}
        path=set()
        def visit(key, selected):
            if key in path:raise ValueError("Package dependencies contain a cycle.")
            if key in resolved:
                if resolved[key]["manifest"]["version"]!=selected:
                    raise ValueError("Packages require different versions of "+key+".")
                return
            if len(resolved)+len(path)>=40:raise ValueError("Dependency plan exceeds 40 packages.")
            item=self.load(db,key,selected)
            if not allows(self.app_version,item["manifest"].get("app",{})):
                raise ValueError("This application version is outside the compatibility range for "+key+".")
            path.add(key)
            for dependent,spec in item["manifest"].get("dependencies",{}).items():
                if dependent in resolved:
                    best=resolved[dependent]["manifest"]["version"]
                    if not allows(best,spec):raise ValueError("Dependency version conflict for "+dependent+".")
                else:
                    versions=[row["version"] for row in db.execute("SELECT version FROM packages WHERE id=?",(dependent,))]
                    candidates=[]
                    for value in versions:
                        target=self.load(db,dependent,value)["manifest"]
                        if allows(value,spec) and allows(self.app_version,target.get("app",{})):candidates.append(value)
                    if not candidates:raise ValueError("No compatible dependency is available for "+dependent+".")
                    installed=db.execute("SELECT version FROM installed WHERE id=?",(dependent,)).fetchone()
                    best=installed["version"] if installed and installed["version"] in candidates else max(candidates,key=version)
                visit(dependent,best)
            path.remove(key);resolved[key]=item
        visit(package,release)
        for installed in db.execute("SELECT id,version FROM installed"):
            if installed["id"] in resolved:continue
            existing=self.load(db,installed["id"],installed["version"])["manifest"]
            for dependency, spec in existing.get("dependencies",{}).items():
                if dependency in resolved and not allows(resolved[dependency]["manifest"]["version"],spec):
                    raise ValueError("This change would break installed package "+installed["id"]+".")
        return list(resolved.values())

    def plan(self, db, package, release):
        rows=self.resolve(db,package,release)
        return [{"manifest":row["manifest"],"sha256":row["digest"],"signed":row["signed"],"warnings":row["warnings"]} for row in rows]

    def install(self, db, data):
        pending=self.resolve(db,data["id"],data["version"])
        approved=data.get("approved")
        if approved != {row["manifest"]["id"]:row["digest"] for row in pending}:
            raise ValueError("The package plan changed or has not been approved.")
        for row in pending:
            manifest=row["manifest"]
            key, release=manifest["id"],manifest["version"]
            previous=db.execute("SELECT * FROM installed WHERE id=?",(key,)).fetchone()
            values=json.loads(previous["settings"]) if previous else {}
            values={name:values.get(name,spec.get("default","")) for name,spec in row["settings"].items()}
            db.execute("INSERT INTO installed VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET "
                       "version=excluded.version,enabled=excluded.enabled,granted=excluded.granted,settings=excluded.settings",
                       (key,release,previous["enabled"] if previous and previous["version"]==release else 0,json.dumps(manifest.get("permissions",[])),json.dumps(values)))
            db.execute("INSERT INTO events(package,action) VALUES (?,?)",(key,"install "+release))
        return {"ok":True}

    def enabled(self, db, key, on):
        current=db.execute("SELECT * FROM installed WHERE id=?",(key,)).fetchone()
        if not current:raise ValueError("Install the package first.")
        item=self.load(db,key,current["version"])
        if on:
            for dep,spec in item["manifest"].get("dependencies",{}).items():
                row=db.execute("SELECT version,enabled FROM installed WHERE id=?",(dep,)).fetchone()
                if not row or not row["enabled"] or not allows(row["version"],spec):
                    raise ValueError("Enable the compatible dependency "+dep+" first.")
        else:
            for row in db.execute("SELECT id,version FROM installed WHERE enabled=1 AND id!=?",(key,)):
                if key in self.load(db,row["id"],row["version"])["manifest"].get("dependencies",{}):
                    raise ValueError("Disable dependent package "+row["id"]+" first.")
        db.execute("UPDATE installed SET enabled=? WHERE id=?",(int(on),key))
        db.execute("INSERT INTO events(package,action) VALUES (?,?)",(key,"activate" if on else "deactivate"))
        hooks=[command for command in item["commands"] if command.get("event")==("activate" if on else "deactivate")]
        return [invoke(command,json.loads(current["granted"]),json.loads(current["settings"]),{}) for command in hooks]

    def action(self, data):
        action=data.get("action")
        key=data.get("id")
        release=data.get("version")
        if action=="validate":return self.parse(data["artifact"])
        remote_artifacts=self.fetch(data["url"]) if action=="remote" else None
        with self.db.transaction() as db:
            if action=="pin":
                return self.publish_key(db,data)
            if action=="publishers":
                return [dict(row) for row in db.execute("SELECT id,name,description,fingerprint FROM publishers ORDER BY name")]
            if action=="remote":
                if len(remote_artifacts)>150:raise ValueError("Import at most 150 packages from a registry.")
                return {"count":len([self.ingest(db,row,True) for row in remote_artifacts])}
            if action=="import":
                return self.ingest(db,data["envelope"])
            if action=="catalog":
                packages=[]
                installed={row["id"]:dict(row) for row in db.execute("SELECT id,version,enabled FROM installed")}
                for row in db.execute("SELECT id,version FROM packages LIMIT 1000"):
                    parsed=self.load(db,row["id"],row["version"]);manifest=parsed["manifest"]
                    packages.append({**manifest,"signed":parsed["signed"],"installed":installed.get(row["id"]),
                                     "compatible":allows(self.app_version,manifest.get("app",{}))})
                return sorted(packages,key=lambda item:(item["id"],tuple(-part for part in version(item["version"]))))
            if action=="package":
                return self.load(db,key,release)
            if action=="plan":
                return self.plan(db,key,release)
            if action=="install":
                return self.install(db,data)
            if action=="enabled":
                return {"effects":self.enabled(db,key,data.get("enabled") is True)}
            if action=="uninstall":
                self.enabled(db,key,False)
                for row in db.execute("SELECT id,version FROM installed WHERE id!=?",(key,)):
                    if key in self.load(db,row["id"],row["version"])["manifest"].get("dependencies",{}):
                        raise ValueError("Uninstall dependent package "+row["id"]+" first.")
                db.execute("DELETE FROM installed WHERE id=?",(key,))
                db.execute("INSERT INTO events(package,action) VALUES (?,?)",(key,"uninstall"))
                return {"ok":True}
            if action in ("settings","configure","invoke"):
                current=db.execute("SELECT * FROM installed WHERE id=?",(key,)).fetchone()
                if not current:raise ValueError("Install this package first.")
                parsed=self.load(db,key,current["version"])
                stored=json.loads(current["settings"])
                if action=="settings":return {"fields":parsed["settings"],"values":stored}
                if action=="configure":
                    provided=data["values"]
                    if not isinstance(provided,dict) or set(provided)-set(parsed["settings"]):
                        raise ValueError("Unknown package setting.")
                    stored.update({name:text(value,2000,"setting value") for name,value in provided.items()})
                    db.execute("UPDATE installed SET settings=? WHERE id=?",(json.dumps(stored),key))
                    return {"ok":True}
                if not current["enabled"]:raise ValueError("Enable the package before running its commands.")
                for dependency, spec in parsed["manifest"].get("dependencies",{}).items():
                    required=db.execute("SELECT version,enabled FROM installed WHERE id=?",(dependency,)).fetchone()
                    if not required or not required["enabled"] or not allows(required["version"],spec):
                        raise ValueError("Enable the required package "+dependency+" first.")
                command=next((item for item in parsed["commands"] if item["id"]==data["command"]),None)
                if command is None:raise ValueError("Package command not found.")
                return invoke(command,json.loads(current["granted"]),stored,data.get("input",{}))
            if action=="extensions":
                return [{"id":row["id"],"commands":self.load(db,row["id"],row["version"])["commands"]}
                        for row in db.execute("SELECT id,version FROM installed WHERE enabled=1")]
            if action=="report":
                self.load(db,key,release)
                reason=text(data["message"],4000,"report").strip()
                if not reason:raise ValueError("Describe the package problem.")
                db.execute("INSERT INTO reports(package,version,message) VALUES (?,?,?)",(key,release,reason))
                return {"ok":True}
            if action=="reports":
                return [dict(row) for row in db.execute("SELECT * FROM reports ORDER BY number DESC LIMIT 300")]
            if action=="events":
                return [dict(row) for row in db.execute("SELECT * FROM events ORDER BY number DESC LIMIT 300")]
        raise ValueError("Unknown package registry action.")
