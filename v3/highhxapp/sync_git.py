"""Fast-forward-only synchronization via a dedicated Git worktree."""

import os
from pathlib import Path
import subprocess

from highhxapp.lsp_language import locate


class GitSync:
    def __init__(self, path):
        self.path=path
        self.env=dict(os.environ,GIT_TERMINAL_PROMPT="0",GIT_SSH_COMMAND="ssh -o BatchMode=yes -o StrictHostKeyChecking=yes")
        self.env.pop("JOT_TOKEN",None)
        self.tool=locate(["git"],self.env)
        if not self.tool:raise ValueError("Install Git to use Git synchronization.")

    def run(self,*args):
        try:
            result=subprocess.run([self.tool,"-C",str(self.path),*args],capture_output=True,timeout=45,env=self.env)
        except subprocess.TimeoutExpired as error:
            raise ValueError("Git synchronization command timed out.") from error
        output=result.stdout.decode("utf-8",errors="replace")
        if result.returncode:
            raise ValueError(result.stderr.decode("utf-8",errors="replace").strip() or "Git synchronization failed.")
        return output

    def prepare(self):
        if Path(self.run("rev-parse","--show-toplevel").strip()).resolve()!=self.path:
            raise ValueError("Choose the root of a dedicated Git worktree.")
        if self.run("status","--porcelain","--untracked-files=all"):
            raise ValueError("Review and commit or preserve the existing changes in the transport worktree before synchronizing.")
        head=self.run("symbolic-ref","--quiet","--short","HEAD").strip()
        upstream=self.run("rev-parse","--abbrev-ref","--symbolic-full-name","@{upstream}").strip()
        if not head or not upstream:raise ValueError("Select a branch with a configured upstream.")
        self.run("pull","--ff-only")

    def publish(self,known,include):
        if self.run("diff","--cached","--name-only"):
            raise ValueError("Review the worktree’s existing staged changes in Git before publishing.")
        paths=[]
        for item in self.run("status","--porcelain=v1","-z","--no-renames","--untracked-files=all").split("\0"):
            if not item:continue
            name=item[3:]
            if name not in known or not include(name):
                raise ValueError("The worktree contains changes outside the latest sync run. Review them in Git.")
            paths.append(name)
        if paths:
            self.run("--literal-pathspecs","add","-A","--",*paths)
            self.run("commit","-m","Synchronize HIGHHXAPP vault documents")
        self.run("push")
        return {"published":len(paths)}
