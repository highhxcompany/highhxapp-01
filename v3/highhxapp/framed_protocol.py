"""Read and write bounded Content-Length framed messages."""

import json

MAX_FRAME = 12 * 1024 * 1024


def read_frame(stream):
    size = None
    for _ in range(12):
        line = stream.readline(2048)
        if not line:
            if size is None:
                return None
            raise ValueError("Unexpected end of protocol headers.")
        if line in (b"\r\n", b"\n"):
            break
        field, separator, value = line.partition(b":")
        if not separator or not line.endswith(b"\n"):
            raise ValueError("Invalid protocol frame header.")
        if field.strip().lower() == b"content-length":
            if size is not None:
                raise ValueError("Duplicate protocol frame length.")
            size = int(value)
    else:
        raise ValueError("Too many protocol frame headers.")
    if size is None or not 0 < size <= MAX_FRAME:
        raise ValueError("Invalid protocol frame size.")
    body = stream.read(size)
    if len(body) != size:
        raise ValueError("Unexpected end of the protocol message.")
    payload = json.loads(body)
    if not isinstance(payload, dict):
        raise ValueError("Protocol frame must contain a message object.")
    return payload


def encode_frame(payload):
    body = json.dumps(payload, ensure_ascii=True, separators=(",", ":")).encode("ascii")
    if len(body) > MAX_FRAME:
        raise ValueError("Protocol message exceeds 12 MiB.")
    return f"Content-Length: {len(body)}\r\n\r\n".encode("ascii") + body
