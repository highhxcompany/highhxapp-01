"""OpenSSL-backed publisher keys and exact-artifact signature verification."""

from base64 import b64decode
from hashlib import sha256
from pathlib import Path
import re
import shutil
import subprocess
import tempfile


def openssl(*args, payload=None):
    tool=shutil.which("openssl")
    if not tool:
        raise ValueError("Install OpenSSL to verify package signatures.")
    try:
        result=subprocess.run([tool,*args],input=payload,capture_output=True,timeout=6)
    except subprocess.TimeoutExpired as exc:
        raise ValueError("OpenSSL signature verification timed out.") from exc
    if result.returncode:
        raise ValueError("Invalid publisher key or package signature.")
    return result.stdout


def fingerprint(public_key):
    if not isinstance(public_key,str) or len(public_key)>16000 or not re.fullmatch(r"-----BEGIN PUBLIC KEY-----\s+[A-Za-z0-9+/=\s]+-----END PUBLIC KEY-----\s*",public_key):
        raise ValueError("Provide a PEM SubjectPublicKeyInfo public key.")
    secret=public_key.encode("ascii")
    der=openssl("pkey","-pubin","-outform","DER",payload=secret)
    description=openssl("pkey","-pubin","-text","-noout",payload=secret).decode()
    rsa=re.search(r"Public-Key: \((\d+) bit\)",description)
    curve=re.search(r"ASN1 OID: (prime256v1|secp384r1|secp521r1)\b",description)
    if not (rsa and "Modulus:" in description and int(rsa[1])>=2048 or curve):
        raise ValueError("Use a 2048-bit or larger RSA key, or a supported NIST elliptic curve key.")
    return sha256(der).hexdigest()


def verify(public_key, signature, artifact):
    if not isinstance(signature,str) or len(signature)>8192:
        raise ValueError("Invalid package signature.")
    with tempfile.TemporaryDirectory(prefix="highhx-signature-") as folder:
        key_path, sig_path = Path(folder)/"public.pem", Path(folder)/"signature"
        key_path.write_text(public_key,encoding="ascii");sig_path.write_bytes(b64decode(signature,validate=True))
        openssl("dgst","-sha256","-verify",str(key_path),"-signature",str(sig_path),payload=artifact)
