"""Retrieve local development HTML for inert inspection."""

from http.client import HTTPConnection, HTTPException
from urllib.parse import urlsplit


def inspect_local_html(value, reserved):
    url = urlsplit(value)
    if (url.scheme != "http" or url.hostname not in {"localhost", "127.0.0.1"}
            or not url.port or url.port in reserved or url.username or url.password):
        raise ValueError("Inspect a local HTTP development service on a separate port.")
    path = url.path or "/"
    if url.query:
        path += "?" + url.query
    connection = HTTPConnection("127.0.0.1", url.port, timeout=4)
    try:
        connection.request("GET", path, headers={"Accept": "text/html", "Host": f"{url.hostname}:{url.port}"})
        with connection.getresponse() as result:
            if result.status != 200 or result.headers.get_content_type() != "text/html":
                raise ValueError("The service must return HTML with HTTP status 200.")
            body = result.read(1024 * 1024 + 1)
            if len(body) > 1024 * 1024:
                raise ValueError("The HTML response exceeds 1 MiB.")
            return {"text": body.decode(result.headers.get_content_charset() or "utf-8", errors="replace")}
    except (HTTPException, OSError, LookupError) as error:
        raise ValueError(f"Could not retrieve local HTML: {error}") from error
    finally:
        connection.close()
