"""Jupyter Yrs bindings used as the collaborative Markdown text CRDT."""

from functools import cache

MAX_TEXT = 240000
MAX_UPDATE = 2 * 1024 * 1024


class CollaborativeText:
    @staticmethod
    def library():
        try:
            from pycrdt import Doc, Text
        except ImportError as exc:
            raise ValueError("Install local collaboration support with python3 -m pip install 'pycrdt>=0.12,<1'.") from exc
        return Doc, Text

    @staticmethod
    def content(value):
        if not isinstance(value,str) or "\0" in value or len(value.encode("utf-8"))>MAX_TEXT:
            raise ValueError("Shared Markdown is limited to 240 KB.")
        return value

    def load(self, update=None):
        Doc, Text = self.library()
        doc=Doc()
        if update:doc.apply_update(update)
        return doc,doc.get("markdown",type=Text)

    def initial(self, value):
        original=self.content(value)
        doc,text=self.load()
        if original:text.insert(0,original)
        return doc.get_update()

    @cache
    def unit(self):
        _,probe=self.load()
        probe.insert(0,"é😀")
        observed=len(probe)
        if observed==6:return lambda value:len(value.encode("utf-8"))
        if observed==3:return lambda value:len(value.encode("utf-16-le"))//2
        if observed==2:return len
        raise ValueError("This collaboration library uses an unsupported text offset encoding.")

    def merge(self, base, head, edited):
        value=self.content(edited)
        replica,text=self.load(base)
        original=str(text)
        prefix=0
        for a,b in zip(original,value):
            if a!=b:break
            prefix+=1
        suffix=0
        for a,b in zip(reversed(original[prefix:]),reversed(value[prefix:])):
            if a!=b:break
            suffix+=1
        if original==value:
            _,current=self.load(head)
            return head,str(current)
        count=self.unit()
        start=count(original[:prefix])
        removed=count(original[prefix:len(original)-suffix])
        inserted=value[prefix:len(value)-suffix]
        state=replica.get_state()
        with replica.transaction():
            if removed:del text[start:start+removed]
            if inserted:text.insert(start,inserted)
        if str(text)!=value:
            raise ValueError("This CRDT installation uses an unsupported text offset encoding.")
        update=replica.get_update(state)
        merged,result=self.load(head)
        merged.apply_update(update)
        state=merged.get_update()
        if len(state)>MAX_UPDATE:
            raise ValueError("Shared document history reached its storage limit. Export its Markdown to a new room.")
        return state,self.content(str(result))
