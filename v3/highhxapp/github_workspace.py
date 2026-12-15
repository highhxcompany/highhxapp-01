"""Explicit GitHub pull-request and issue workflows through the official REST API."""

import json
import re
from urllib.error import HTTPError,URLError
from urllib.parse import urlencode,urlsplit,quote
from urllib.request import HTTPRedirectHandler,Request,build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None


def github_repository(remote):
    if not isinstance(remote,str):
        return None
    remote=remote.strip()
    if remote.startswith("git@github.com:"):
        path=remote.removeprefix("git@github.com:")
    else:
        value=urlsplit(remote)
        if value.scheme not in ("https","ssh") or value.hostname!="github.com" or value.query or value.fragment:
            return None
        path=value.path.strip("/")
    path=path.removesuffix(".git")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}",path):
        return None
    return path


class GitHubWorkspace:
    def __init__(self,repo,token):
        self.repo=repo
        if not repo:raise ValueError("Choose a repository with a github.com remote.")
        if not token:raise ValueError("Connect GitHub from the Git panel to use repository tools.")
        self.token=token
        self.opener=build_opener(NoRedirect())

    def request(self,path,method="GET",body=None):
        data=json.dumps(body,ensure_ascii=False).encode("utf-8") if body is not None else None
        request=Request("https://api.github.com/repos/"+self.repo+path,data=data,method=method,headers={
            "Accept":"application/vnd.github+json","Authorization":"Bearer "+self.token,
            "Content-Type":"application/json","User-Agent":"HIGHHXAPP","X-GitHub-Api-Version":"2026-03-10",
        })
        try:
            with self.opener.open(request,timeout=22) as response:
                payload=response.read(8*1024*1024+1)
                if len(payload)>8*1024*1024:raise ValueError("GitHub response exceeds the size limit.")
                return json.loads(payload) if payload else {}
        except HTTPError as error:
            message=""
            try:message=json.loads(error.read(8192)).get("message","")
            except (ValueError,AttributeError):pass
            if 300<=error.code<400:raise ValueError("GitHub moved this repository. Update its remote address.")
            raise ValueError("GitHub "+str(error.code)+(f": {message.replace(self.token,'[redacted]')[:350]}" if message else "")) from None
        except (URLError,TimeoutError) as error:
            raise ValueError("Could not reach GitHub over HTTPS.") from error

    @staticmethod
    def text(value,label,limit=65000,required=False):
        if not isinstance(value,str) or len(value)>limit or required and not value.strip():
            raise ValueError("Enter a valid "+label+".")
        return value

    @staticmethod
    def item(row):
        author=(row.get("user") or {}).get("login","")
        return {"number":row.get("number"),"title":row.get("title"),"state":row.get("state"),
                "draft":bool(row.get("draft")),"body":row.get("body") or "",
                "by":author,"created":row.get("created_at"),"updated":row.get("updated_at"),
                "merged":bool(row.get("merged")),"head":(row.get("head") or {}).get("ref",""),
                "sha":(row.get("head") or {}).get("sha",""),"base":(row.get("base") or {}).get("ref",""),
                "labels":[item.get("name","") for item in row.get("labels",[]) if isinstance(item,dict)]}

    @staticmethod
    def comment(row):
        return {"by":(row.get("user") or {}).get("login",""),"body":row.get("body") or "",
                "at":row.get("submitted_at") or row.get("created_at"),"state":row.get("state"),
                "path":row.get("path"),"line":row.get("line") or row.get("original_line")}

    def action(self,data):
        operation=data.get("action")
        kind=data.get("kind","pulls")
        if kind not in ("pulls","issues"):raise ValueError("Choose issues or pull requests.")
        prefix="/"+kind
        if operation=="list":
            state=data.get("state","open")
            page=data.get("page",1)
            if state not in ("open","closed","all") or type(page) is not int or not 1<=page<=1000:
                raise ValueError("Invalid GitHub list filter.")
            raw=self.request(prefix+"?"+urlencode({"state":state,"page":page,"per_page":30}))
            items=[self.item(row) for row in raw if kind=="pulls" or "pull_request" not in row]
            return {"repo":self.repo,"items":items,"more":len(raw)==30}
        if operation=="create":
            title=self.text(data.get("title"),"title",256,True)
            body=self.text(data.get("body",""),"description")
            fields={"title":title,"body":body}
            if kind=="pulls":
                fields.update(head=self.text(data.get("head"),"head branch",200,True),
                              base=self.text(data.get("base"),"base branch",200,True),draft=data.get("draft") is True)
            return self.item(self.request(prefix,"POST",fields))
        number=data.get("number")
        if type(number) is not int or not 1<=number<10**10:raise ValueError("Choose a valid issue or pull request.")
        item=prefix+"/"+str(number)
        conversation="/issues/"+str(number)+"/comments"
        if operation=="open":
            result={"item":self.item(self.request(item)),"comments":[self.comment(row) for row in self.request(conversation+"?per_page=70")]}
            if kind=="pulls":
                result["reviews"]=[self.comment(row) for row in self.request(item+"/reviews?per_page=70")]
                result["inline"]=[self.comment(row) for row in self.request(item+"/comments?per_page=70")]
                files=self.request(item+"/files?per_page=50")
                result["files"]=[{"name":row["filename"],"status":row["status"],"patch":(row.get("patch") or "")[:20000]} for row in files]
            return result
        if operation=="edit":
            state=data.get("state")
            if state not in ("open","closed"):raise ValueError("Choose open or closed.")
            fields={"title":self.text(data.get("title"),"title",256,True),
                    "body":self.text(data.get("body",""),"description"),"state":state}
            return self.item(self.request(item,"PATCH",fields))
        if operation=="comment":
            return self.comment(self.request(conversation,"POST",{"body":self.text(data.get("body"),"comment",65000,True)}))
        if kind!="pulls":raise ValueError("This operation requires a pull request.")
        if operation=="review":
            event=data.get("event")
            if event not in ("APPROVE","REQUEST_CHANGES","COMMENT"):raise ValueError("Choose a review action.")
            body=self.text(data.get("body",""),"review text",65000,event!="APPROVE")
            return self.comment(self.request(item+"/reviews","POST",{"event":event,"body":body}))
        if operation=="inline":
            file=self.text(data.get("path"),"file path",2048,True)
            line=data.get("line");side=data.get("side","RIGHT")
            sha=data.get("sha")
            if type(line) is not int or line<=0 or side not in ("LEFT","RIGHT") or not isinstance(sha,str) or not re.fullmatch(r"[a-f0-9]{40,64}",sha):
                raise ValueError("Choose a valid line and side of the pull request diff.")
            fields={"path":file,"line":line,"side":side,"commit_id":sha,
                    "body":self.text(data.get("body"),"comment",65000,True)}
            return self.comment(self.request(item+"/comments","POST",fields))
        if operation=="merge":
            mode=data.get("mode")
            sha=data.get("sha")
            if data.get("confirmed") is not True or mode not in ("merge","squash","rebase") or not isinstance(sha,str) or not re.fullmatch(r"[a-f0-9]{40,64}",sha):
                raise ValueError("Confirm the merge method and reviewed commit.")
            result=self.request(item+"/merge","PUT",{"merge_method":mode,"sha":sha})
            if not result.get("merged"):
                raise ValueError(str(result.get("message") or "GitHub did not merge this pull request."))
            return {"merged":True}
        raise ValueError("Unknown GitHub operation.")
