"""Pursuit Iron: the Android app file's signing key, made from one secret.

Android installs a new file over the old one only when both are signed with the same
key. The repository is public and holds no key: the PURSUIT_APP_KEY secret is a long
random text, and the same text always gives the same key and certificate, so the text
itself (kept in a password manager) is the backup of the key.

Usage: PURSUIT_APP_KEY=... app_key.py KEYSTORE PASSWORD_FILE
Writes a PKCS#12 keystore (alias "app") under a password made up for this run, and
prints the certificate's fingerprint, which is public.
"""
import datetime, hashlib, os, secrets, sys
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import pkcs12

N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551  # the order of P-256


def signing_key(text):
    if len(text) < 40 or len(set(text)) < 16:
        sys.exit('PURSUIT_APP_KEY has to be a random text of at least 40 characters.')
    raw = hashlib.scrypt(text.encode(), salt=b'pursuit-iron android app file v1', n=2**17, r=8, p=1, maxmem=2**28, dklen=48)
    return ec.derive_private_key(int.from_bytes(raw, 'big') % (N - 1) + 1, ec.SECP256R1())


def certificate(key):
    """The same bytes every time: Android compares the whole certificate."""
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, 'Pursuit Iron app file')])
    return (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(1)
            .not_valid_before(datetime.datetime(2026, 12, 1)).not_valid_after(datetime.datetime(2076, 12, 1))
            .sign(key, hashes.SHA256(), ecdsa_deterministic=True))


def main():
    # Pasted text often brings a line end along; it is no part of the key.
    key = signing_key(os.environ.get('PURSUIT_APP_KEY', '').strip())
    cert, password = certificate(key), secrets.token_hex(24)
    store = pkcs12.serialize_key_and_certificates(b'app', key, cert, None, serialization.BestAvailableEncryption(password.encode()))
    for path, data in ((sys.argv[1], store), (sys.argv[2], password.encode())):
        with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'wb') as f:
            f.write(data)
    print('APP_CERTIFICATE_SHA256', cert.fingerprint(hashes.SHA256()).hex())


if __name__ == '__main__':
    main()
