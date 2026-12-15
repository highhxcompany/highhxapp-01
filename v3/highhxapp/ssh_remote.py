"""Fixed remote filesystem helper invoked through OpenSSH."""

REMOTE_HELPER = r"""
import hashlib
import json
import os
from pathlib import Path
import stat
import sys
import tempfile

MAX_FILE = 512 * 1024

def text(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode):
            raise ValueError('Choose a regular file.')
        raw = stream.read(MAX_FILE + 1)
    if len(raw) > MAX_FILE:
        raise ValueError('The remote editor supports text files up to 512 KiB.')
    decoded = raw.decode('utf-8')
    if '\x00' in decoded:
        raise ValueError('Choose a UTF-8 text file.')
    return decoded, hashlib.sha256(raw).hexdigest(), info

def apply(data):
    action = data['action']
    path = Path(data.get('path') or '~').expanduser()
    if action == 'browse':
        path = path.resolve(strict=True)
        skip = data.get('offset', 0)
        items = []
        with os.scandir(path) as files:
            for count, entry in enumerate(files):
                if count < skip:
                    continue
                if len(items) == 150:
                    return {'path': str(path), 'parent': str(path.parent), 'entries': items, 'more': True}
                if entry.is_symlink():
                    kind = 'symlink'
                elif entry.is_dir(follow_symlinks=False):
                    kind = 'directory'
                elif entry.is_file(follow_symlinks=False):
                    kind = 'file'
                else:
                    kind = 'other'
                items.append({'name': entry.name, 'path': entry.path, 'kind': kind})
        return {'path': str(path), 'parent': str(path.parent), 'entries': items, 'more': False}
    current, revision, info = text(path)
    if action == 'read':
        return {'text': current, 'revision': revision}
    encoded = data['text'].encode('utf-8')
    if len(encoded) > MAX_FILE or b'\x00' in encoded:
        raise ValueError('The remote editor supports text files up to 512 KiB.')
    if revision != data['revision']:
        raise ValueError('The remote file changed. Reload before saving.')
    fd, filename = tempfile.mkstemp(prefix='.highhx-edit-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            os.fchmod(stream.fileno(), stat.S_IMODE(info.st_mode) & 0o777)
            stream.write(encoded)
            stream.flush()
            os.fsync(stream.fileno())
        _, latest, final = text(path)
        if latest != revision or (info.st_dev, info.st_ino) != (final.st_dev, final.st_ino):
            raise ValueError('The remote file changed. Reload before saving.')
        os.replace(filename, path)
    finally:
        try:
            os.unlink(filename)
        except FileNotFoundError:
            pass
    return {'revision': hashlib.sha256(encoded).hexdigest()}

try:
    result = apply(json.load(sys.stdin))
    print(json.dumps(result, ensure_ascii=True))
except (ValueError, OSError, KeyError) as error:
    print(json.dumps({'error': str(error)}, ensure_ascii=True))
"""
