"""Portable YAML frontmatter with stable legacy property compatibility."""

from datetime import date,datetime
import json
import re

HEADER=re.compile(r"\A(?:\ufeff)?---[ \t]*\r?\n(?P<yaml>[\s\S]{0,65536}?)^---[ \t]*(?:\r?\n|\Z)",re.M)
MAX_FIELDS=250


def pure(value,depth=0):
    if depth>6:raise ValueError("Frontmatter is nested too deeply.")
    if isinstance(value,(datetime,date)):return value.isoformat()
    if isinstance(value,dict):
        if len(value)>MAX_FIELDS or any(not isinstance(key,str) for key in value):
            raise ValueError("Frontmatter keys must be short text values.")
        return {key:pure(item,depth+1) for key,item in value.items()}
    if isinstance(value,list):
        if len(value)>MAX_FIELDS:raise ValueError("Frontmatter sequence is too large.")
        return [pure(item,depth+1) for item in value]
    if type(value) in (str,bool,int,float,type(None)):
        json.dumps(value,allow_nan=False)
        return value
    raise ValueError("Unsupported YAML property value.")


def split_yaml(content,strict=False):
    match=HEADER.match(content)
    if not match:return content,{},None
    try:
        import yaml
    except ImportError:
        if strict:raise ValueError("Install PyYAML to edit YAML frontmatter.") from None
        return content,{},None
    try:
        source=match["yaml"]
        if any(isinstance(token,(yaml.tokens.AliasToken,yaml.tokens.AnchorToken,yaml.tokens.TagToken)) for token in yaml.scan(source)):
            raise ValueError("YAML aliases, anchors and explicit tags are unsupported.")
        data=pure(yaml.safe_load(source) or {})
        if not isinstance(data,dict):raise ValueError("YAML frontmatter must be a mapping.")
        return content[match.end():],data,match.group()
    except (ValueError,yaml.YAMLError,RecursionError):
        if strict:raise ValueError("The YAML frontmatter is malformed or unsupported.") from None
        return content,{},None


def make_yaml(body,values):
    import yaml
    if not values:return body
    return "---\n"+yaml.safe_dump(pure(values),sort_keys=False,allow_unicode=True)+"---\n"+body


def preserve_yaml(body,props,original):
    _,before,header=split_yaml(original)
    if header is None:return None
    if before==props:return header+body
    if not props:return "---\n---\n"+body
    return make_yaml(body,props)
