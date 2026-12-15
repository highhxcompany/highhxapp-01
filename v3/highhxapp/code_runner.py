import os, shutil, subprocess, time
from pathlib import Path

# ---- run code in any language (only when the person presses Run) ----
# name: (aliases, file extension, [command templates tried in order], install hint); {f}=source file, {o}=output binary
RUN_LANGS = {
    "python": (("python", "py", "python3"), "py", [["python3", "{f}"], ["python", "{f}"]], "brew install python"),
    "javascript": (("javascript", "js", "node", "mjs", "jsx"), "js", [["node", "{f}"], ["bun", "run", "{f}"], ["deno", "run", "{f}"]], "brew install node"),
    "typescript": (("typescript", "ts", "tsx"), "ts", [["tsx", "{f}"], ["bun", "run", "{f}"], ["deno", "run", "{f}"], ["ts-node", "{f}"]], "brew install node  then  npm i -g tsx"),
    "bash": (("bash", "sh", "shell", "zsh", "console"), "sh", [["bash", "{f}"]], ""),
    "ruby": (("ruby", "rb"), "rb", [["ruby", "{f}"]], "brew install ruby"),
    "php": (("php",), "php", [["php", "{f}"]], "brew install php"),
    "perl": (("perl", "pl"), "pl", [["perl", "{f}"]], "brew install perl"),
    "lua": (("lua",), "lua", [["lua", "{f}"], ["luajit", "{f}"]], "brew install lua"),
    "r": (("r",), "R", [["Rscript", "{f}"]], "brew install r"),
    "go": (("go", "golang"), "go", [["go", "run", "{f}"]], "brew install go"),
    "rust": (("rust", "rs"), "rs", [["rustc", "-o", "{o}", "{f}"]], "brew install rust"),
    "c": (("c",), "c", [["cc", "-o", "{o}", "{f}"]], "xcode-select --install"),
    "cpp": (("cpp", "c++", "cc", "cxx"), "cpp", [["c++", "-std=c++17", "-o", "{o}", "{f}"]], "xcode-select --install"),
    "swift": (("swift",), "swift", [["swift", "{f}"]], "xcode-select --install"),
    "java": (("java",), "java", [["java", "{f}"]], "brew install openjdk"),
    "kotlin": (("kotlin", "kt"), "kts", [["kotlinc", "-script", "{f}"], ["kotlin", "{f}"]], "brew install kotlin"),
    "dart": (("dart",), "dart", [["dart", "run", "{f}"]], "brew install dart"),
    "elixir": (("elixir", "ex", "exs"), "exs", [["elixir", "{f}"]], "brew install elixir"),
    "haskell": (("haskell", "hs"), "hs", [["runghc", "{f}"]], "brew install ghc"),
    "julia": (("julia", "jl"), "jl", [["julia", "{f}"]], "brew install julia"),
    "scala": (("scala",), "sc", [["scala-cli", "run", "{f}"], ["scala", "{f}"]], "brew install scala-cli"),
    "zig": (("zig",), "zig", [["zig", "run", "{f}"]], "brew install zig"),
    "nim": (("nim",), "nim", [["nim", "r", "{f}"]], "brew install nim"),
    "awk": (("awk",), "awk", [["awk", "-f", "{f}"]], ""),
    "sql": (("sql", "sqlite"), "sql", [["sqlite3", ":memory:", ".read {f}"]], ""),
    "applescript": (("applescript", "osascript"), "scpt", [["osascript", "{f}"]], ""),
    "powershell": (("powershell", "pwsh", "ps1"), "ps1", [["pwsh", "{f}"]], "brew install powershell"),
}
RUN_ALIAS = {a: k for k, v in RUN_LANGS.items() for a in v[0]}
RUN_ENV_KEEP = ("HOME", "LANG", "LC_ALL", "TMPDIR", "USER", "SHELL", "JAVA_HOME", "GOPATH", "CARGO_HOME", "RUSTUP_HOME", "DEVELOPER_DIR")
RUN_PATH = os.environ.get("PATH", "") + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"


def _run_cmd(lang):
    """First command for this language whose program is installed, else None."""
    for tpl in RUN_LANGS[lang][2]:
        exe = tpl[0]
        if shutil.which(exe, path=RUN_PATH):
            return tpl
    return None


def run_langs():
    return {"langs": [{"id": k, "names": list(v[0]), "ok": bool(_run_cmd(k))} for k, v in RUN_LANGS.items()]}


def run_code(lang, code, stdin=""):
    import tempfile
    k = RUN_ALIAS.get(str(lang or "").strip().lower())
    if not k:
        raise ValueError("highhxapp does not know how to run '%s' yet." % lang)
    if len(code) > 200000:
        raise ValueError("That code block is too big to run.")
    tpl = _run_cmd(k)
    if not tpl:
        hint = RUN_LANGS[k][3]
        return {"ok": False, "missing": True, "lang": k, "out": "", "err": "%s is not installed on this Mac." % k.capitalize() + ("\nInstall it in Terminal with:  " + hint if hint else ""), "code": -1, "ms": 0}
    with tempfile.TemporaryDirectory(prefix="jotrun-") as td:
        f = Path(td) / (("Main." if k == "java" else "main.") + RUN_LANGS[k][1])
        f.write_text(code, encoding="utf-8")
        o = Path(td) / "prog"
        cmd = [a.replace("{f}", str(f)).replace("{o}", str(o)) for a in tpl]
        env = {e: os.environ[e] for e in RUN_ENV_KEEP if e in os.environ}
        env["PATH"] = RUN_PATH
        t0 = time.time()
        try:
            if k in {"rust", "c", "cpp"}:
                compilation = subprocess.run(cmd, capture_output=True, text=True, timeout=15, cwd=td, env=env)
                r = (subprocess.run([str(o)], input=stdin or "", capture_output=True, text=True,
                                    timeout=15, cwd=td, env=env) if compilation.returncode == 0 else compilation)
            else:
                r = subprocess.run(cmd, input=stdin or "", capture_output=True, text=True, timeout=15, cwd=td, env=env)
            out, err, rc, to = r.stdout, r.stderr, r.returncode, False
        except subprocess.TimeoutExpired as e:
            dec = lambda x: x.decode("utf-8", "replace") if isinstance(x, bytes) else (x or "")
            out, err, rc, to = dec(e.stdout), dec(e.stderr) + "\nStopped after 15 seconds.", -9, True
        cut = lambda t: t if len(t) <= 60000 else t[:60000] + "\n… output cut"
        return {"ok": rc == 0, "lang": k, "out": cut(out), "err": cut(err.replace(td, ".")), "code": rc, "ms": int((time.time() - t0) * 1000), "timeout": to}


