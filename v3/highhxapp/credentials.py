"""Platform credential contracts and a macOS Security.framework adapter."""

from contextlib import contextmanager
from ctypes import CDLL, POINTER, addressof, byref, c_bool, c_char_p, c_int32, c_long, c_void_p, string_at
from functools import cache
from typing import Protocol
import sys


class CredentialStore(Protocol):
    def get(self, key: str) -> str | None: ...
    def set(self, key: str, value: str) -> None: ...
    def delete(self, key: str) -> None: ...


NOT_FOUND = -25300
DUPLICATE = -25299
UTF8 = 0x08000100


def bind(library, name, returns, *args):
    function = getattr(library, name)
    function.restype = returns
    function.argtypes = list(args)
    return function


class MacKeychain:
    def __init__(self, service: str):
        if sys.platform != "darwin":
            raise ValueError("The macOS login Keychain is unavailable on this platform.")
        base = "/System/Library/Frameworks"
        self.core = CDLL(f"{base}/CoreFoundation.framework/CoreFoundation")
        self.security = CDLL(f"{base}/Security.framework/Security")
        self.service = service
        self.string = bind(self.core, "CFStringCreateWithCString", c_void_p, c_void_p, c_char_p, c_int32)
        self.data = bind(self.core, "CFDataCreate", c_void_p, c_void_p, c_char_p, c_long)
        self.release = bind(self.core, "CFRelease", None, c_void_p)
        self.dictionary = bind(self.core, "CFDictionaryCreate", c_void_p, c_void_p, POINTER(c_void_p),
                               POINTER(c_void_p), c_long, c_void_p, c_void_p)
        self.length = bind(self.core, "CFDataGetLength", c_long, c_void_p)
        self.bytes = bind(self.core, "CFDataGetBytePtr", c_void_p, c_void_p)
        self.lookup = bind(self.security, "SecItemCopyMatching", c_int32, c_void_p, POINTER(c_void_p))
        self.add = bind(self.security, "SecItemAdd", c_int32, c_void_p, POINTER(c_void_p))
        self.update = bind(self.security, "SecItemUpdate", c_int32, c_void_p, c_void_p)
        self.remove = bind(self.security, "SecItemDelete", c_int32, c_void_p)
        self.key_callbacks = addressof(c_bool.in_dll(self.core, "kCFTypeDictionaryKeyCallBacks"))
        self.value_callbacks = addressof(c_bool.in_dll(self.core, "kCFTypeDictionaryValueCallBacks"))

    def symbol(self, name):
        return c_void_p.in_dll(self.security, name).value

    @contextmanager
    def query(self, key=None, value=None, read=False):
        entries = {}
        created = []
        dictionary = None
        try:
            if key is not None:
                entries["kSecClass"] = self.symbol("kSecClassGenericPassword")
                for symbol, text in [("kSecAttrService", self.service), ("kSecAttrAccount", key)]:
                    ref = self.string(None, text.encode("utf-8"), UTF8)
                    if not ref:
                        raise ValueError("Keychain could not allocate a query value.")
                    created.append(ref)
                    entries[symbol] = ref
            if value is not None:
                raw = value.encode("utf-8")
                ref = self.data(None, raw, len(raw))
                if not ref:
                    raise ValueError("Keychain could not allocate credential data.")
                created.append(ref)
                entries["kSecValueData"] = ref
            if read:
                entries["kSecReturnData"] = c_void_p.in_dll(self.core, "kCFBooleanTrue").value
                entries["kSecMatchLimit"] = self.symbol("kSecMatchLimitOne")
            size = len(entries)
            keys = (c_void_p * size)(*(self.symbol(name) for name in entries))
            values = (c_void_p * size)(*entries.values())
            dictionary = self.dictionary(None, keys, values, size, self.key_callbacks, self.value_callbacks)
            if not dictionary:
                raise ValueError("Keychain could not allocate a query.")
            yield dictionary
        finally:
            if dictionary:
                self.release(dictionary)
            for ref in created:
                self.release(ref)

    @staticmethod
    def check(status):
        if status:
            raise ValueError(f"macOS Keychain refused the credential operation (status {status}).")

    def get(self, key):
        result = c_void_p()
        with self.query(key, read=True) as query:
            status = self.lookup(query, byref(result))
        if status == NOT_FOUND:
            return None
        self.check(status)
        try:
            return string_at(self.bytes(result), self.length(result)).decode("utf-8")
        finally:
            if result.value:
                self.release(result)

    def set(self, key, value):
        with self.query(key, value) as query:
            status = self.add(query, None)
        if status == DUPLICATE:
            with self.query(key) as query, self.query(value=value) as update:
                status = self.update(query, update)
        self.check(status)

    def delete(self, key):
        with self.query(key) as query:
            status = self.remove(query)
        if status != NOT_FOUND:
            self.check(status)


@cache
def mac_credentials() -> CredentialStore:
    return MacKeychain("app.highhxapp.integrations")


class SecretService:
    def __init__(self):
        import shutil
        self.tool = shutil.which("secret-tool")
        if not self.tool:
            raise ValueError("Install secret-tool and unlock your desktop keyring.")

    def call(self, action, key, value=None):
        import subprocess
        command = [self.tool, action]
        if action == "store":
            command += ["--label", "HIGHHXAPP integraton"]
        result = subprocess.run([*command, "application", "highhxapp", "credential", key],
                                input=value, capture_output=True, text=True, timeout=15)
        if result.returncode and (action == "store" or result.stderr):
            raise ValueError("The desktop keyring refused the credential operation.")
        return result.stdout.removesuffix("\n") if result.returncode == 0 else None

    def get(self, key):
        return self.call("lookup", key)

    def set(self, key, value):
        self.call("store", key, value)

    def delete(self, key):
        self.call("clear", key)


class WindowsCredentials:
    def __init__(self):
        from ctypes import Structure, WinDLL, c_uint32, c_wchar_p
        from ctypes import wintypes

        class Credential(Structure):
            _fields_ = [
                ("Flags", c_uint32), ("Type", c_uint32), ("TargetName", c_wchar_p),
                ("Comment", c_wchar_p), ("LastWritten", wintypes.FILETIME), ("CredentialBlobSize", c_uint32),
                ("CredentialBlob", c_void_p), ("Persist", c_uint32), ("AttributeCount", c_uint32),
                ("Attributes", c_void_p), ("TargetAlias", c_wchar_p), ("UserName", c_wchar_p),
            ]

        library = WinDLL("advapi32", use_last_error=True)
        self.credential = Credential
        self.read = bind(library, "CredReadW", wintypes.BOOL, c_wchar_p, c_uint32, c_uint32, POINTER(POINTER(Credential)))
        self.write = bind(library, "CredWriteW", wintypes.BOOL, POINTER(Credential), c_uint32)
        self.remove = bind(library, "CredDeleteW", wintypes.BOOL, c_wchar_p, c_uint32, c_uint32)
        self.free = bind(library, "CredFree", None, c_void_p)

    @staticmethod
    def target(key):
        return "app.highhxapp.integrations/" + key

    @staticmethod
    def fail(allow_missing=False):
        from ctypes import get_last_error
        status = get_last_error()
        if allow_missing and status == 1168:
            return
        raise ValueError(f"Windows Credential Manager refused the credential operation (status {status}).")

    def get(self, key):
        result = POINTER(self.credential)()
        if not self.read(self.target(key), 1, 0, byref(result)):
            self.fail(True)
            return None
        try:
            item = result.contents
            return string_at(item.CredentialBlob, item.CredentialBlobSize).decode("utf-8")
        finally:
            self.free(result)

    def set(self, key, value):
        from ctypes import create_string_buffer, cast
        raw = value.encode("utf-8")
        if len(raw) > 2560:
            raise ValueError("Windows Credential Manager accepts secrets up to 2,560 bytes.")
        blob = create_string_buffer(raw)
        entry = self.credential()
        entry.Type, entry.Persist = 1, 2
        entry.TargetName, entry.UserName = self.target(key), "highhxapp"
        entry.CredentialBlobSize, entry.CredentialBlob = len(raw), cast(blob,c_void_p).value
        if not self.write(byref(entry), 0):
            self.fail()

    def delete(self, key):
        if not self.remove(self.target(key), 1, 0):
            self.fail(True)


@cache
def platform_credentials() -> CredentialStore:
    if sys.platform == "darwin":
        return mac_credentials()
    if sys.platform == "win32":
        return WindowsCredentials()
    return SecretService()
