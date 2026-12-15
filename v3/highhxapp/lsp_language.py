"""Supported document languages and opt-in local server commands."""

from dataclasses import dataclass
from pathlib import Path
from os import pathsep
import shutil
import sys


@dataclass(frozen=True)
class Language:
    key: str
    label: str
    extensions: tuple[str, ...]
    command: tuple[str, ...]
    install: str


LANGUAGES = (
    Language("python", "Python", ("py", "pyi"), ("pylsp",), "python3 -m pip install python-lsp-server"),
    Language("javascript", "JavaScript", ("js", "mjs", "cjs", "jsx"), ("typescript-language-server", "--stdio"), "npm install -g typescript typescript-language-server"),
    Language("typescript", "TypeScript", ("ts", "mts", "cts", "tsx"), ("typescript-language-server", "--stdio"), "npm install -g typescript typescript-language-server"),
    Language("html", "HTML", ("html", "htm"), ("vscode-html-language-server", "--stdio"), "npm install -g vscode-langservers-extracted"),
    Language("css", "CSS", ("css", "scss", "less"), ("vscode-css-language-server", "--stdio"), "npm install -g vscode-langservers-extracted"),
    Language("json", "JSON", ("json", "jsonc"), ("vscode-json-language-server", "--stdio"), "npm install -g vscode-langservers-extracted"),
    Language("yaml", "YAML", ("yaml", "yml"), ("yaml-language-server", "--stdio"), "npm install -g yaml-language-server"),
    Language("c", "C", ("c", "h"), ("clangd",), "Install clangd from LLVM or select the clangd executable from Apple's command line tools."),
    Language("cpp", "C++", ("cc", "cpp", "cxx", "hpp", "hh"), ("clangd",), "Install clangd from LLVM or select the clangd executable from Apple's command line tools."),
    Language("rust", "Rust", ("rs",), ("rust-analyzer",), "rustup component add rust-analyzer"),
    Language("go", "Go", ("go",), ("gopls",), "go install golang.org/x/tools/gopls@latest"),
    Language("java", "Java", ("java",), ("jdtls",), "Install Eclipse JDT Language Server and configure the path to its jdtls launcher."),
    Language("sql", "SQL", ("sql",), ("sqls",), "go install github.com/sqls-server/sqls@latest"),
    Language("shellscript", "Bash", ("sh", "bash"), ("bash-language-server", "start"), "npm install -g bash-language-server"),
    Language("markdown", "Markdown", ("md", "markdown"), ("marksman", "server"), "Install Marksman from its official releases or run brew install marksman."),
)
BY_KEY = {language.key: language for language in LANGUAGES}


def locate(command, env):
    executable = str(Path(command[0]).expanduser())
    search = env.get("PATH", "")
    for directory in [str(Path(sys.executable).parent), str(Path.home() / "go/bin")]:
        search += pathsep + directory
    return shutil.which(executable, path=search)


def language_id(language, path):
    extension = path.suffix[1:].lower()
    return {"jsx": "javascriptreact", "tsx": "typescriptreact", "jsonc": "jsonc",
            "scss": "scss", "less": "less"}.get(extension, language.key)
