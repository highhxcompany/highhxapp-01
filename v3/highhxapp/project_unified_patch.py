"""Read bounded unified text patches without executing project commands."""

import re

HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: .*)?$")


def filename(header, prefix):
    value = header[4:].split("\t", 1)[0].rstrip("\r\n")
    if value == "/dev/null":
        return None
    if value.startswith(prefix):
        value = value[len(prefix):]
    if not value or value.startswith('"'):
        raise ValueError("Quoted and binary patch paths are unsupported. Use text replacement for these files.")
    return value


def patch_files(source, read):
    if not isinstance(source, str) or not source or len(source.encode()) > 8 * 1024 * 1024:
        raise ValueError("Select a unified text patch up to 8 MiB.")
    rows = source.splitlines(keepends=True)
    cursor, changes = 0, {}
    while cursor < len(rows):
        while cursor < len(rows) and rows[cursor].startswith(
                ("diff --git ", "index ", "new file mode ", "deleted file mode ")):
            cursor += 1
        if cursor == len(rows) or not rows[cursor].startswith("--- ") or cursor + 1 >= len(rows) or not rows[cursor+1].startswith("+++ "):
            raise ValueError("Expected unified patch file headers.")
        old, new = filename(rows[cursor], "a/"), filename(rows[cursor + 1], "b/")
        target = new or old
        if not target or old and new and old != new or target in changes or len(changes) >= 100:
            raise ValueError("Use unique file paths. Submit renames as a deletion and addition.")
        before = read(target)
        if old is None and before is not None or old is not None and before is None:
            raise ValueError(f"The patch file state does not match {target}.")
        original = (before or "").splitlines(keepends=True)
        updated, consumed, hunks = [], 0, 0
        cursor += 2
        while cursor < len(rows) and (match := HUNK.fullmatch(rows[cursor].rstrip("\r\n"))):
            old_start = int(match[1])
            old_size, new_size = int(match[2] or 1), int(match[4] or 1)
            start = old_start if old_size == 0 else old_start - 1
            if not consumed <= start <= len(original):
                raise ValueError(f"Invalid hunk position in {target}.")
            updated.extend(original[consumed:start])
            consumed = start
            cursor += 1
            hunks += 1
            previous, added = 0, 0
            while previous < old_size or added < new_size:
                if cursor >= len(rows) or rows[cursor][0] not in " +-":
                    raise ValueError(f"Incomplete hunk in {target}.")
                mark, text = rows[cursor][0], rows[cursor][1:]
                cursor += 1
                if cursor < len(rows) and rows[cursor].startswith("\\ No newline at end of file"):
                    text = text.removesuffix("\n")
                    cursor += 1
                if mark in " -":
                    if consumed >= len(original) or text != original[consumed]:
                        raise ValueError(f"The patch does not match the current contents of {target}.")
                    consumed += 1
                    previous += 1
                if mark in " +":
                    updated.append(text)
                    added += 1
                if previous > old_size or added > new_size:
                    raise ValueError(f"Incorrect hunk lengths in {target}.")
        if not hunks:
            raise ValueError(f"The patch contains no text changes for {target}.")
        updated.extend(original[consumed:])
        if new is None and updated:
            raise ValueError(f"The deletion hunk does not remove all content of {target}.")
        changes[target] = "".join(updated) if new else None
    return changes
