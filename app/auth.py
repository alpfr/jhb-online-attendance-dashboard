"""Who is asking.

On Cloud Run the service sits behind Identity-Aware Proxy (IAP). IAP signs the
user in with their Google account and adds two headers to every request:

- x-goog-authenticated-user-email: "accounts.google.com:person@example.org"
- x-goog-iap-jwt-assertion: a signed token carrying the same email

When IAP_AUDIENCE is set, the signed token is verified and its email is used.
When it is not set, the plain header is trusted. That is safe only while the
service refuses unauthenticated calls and IAP is its only way in.

Admins are the addresses in ADMIN_EMAILS (comma-separated). Everyone else who
gets past IAP is a viewer.

For local runs, DEV_USER sets the signed-in address and no header is read.
"""
import os

from fastapi import HTTPException, Request

IAP_CERTS = "https://www.gstatic.com/iap/verify/public_key"


def _admins() -> set:
    return {e.strip().lower() for e in os.getenv("ADMIN_EMAILS", "").split(",") if e.strip()}


def current_user(request: Request) -> dict:
    dev = os.getenv("DEV_USER")
    if dev:
        email = dev.strip().lower()
    else:
        audience = os.getenv("IAP_AUDIENCE")
        if audience:
            token = request.headers.get("x-goog-iap-jwt-assertion")
            if not token:
                raise HTTPException(status_code=401, detail="Sign-in required")
            try:
                from google.auth.transport import requests as g_requests
                from google.oauth2 import id_token

                claims = id_token.verify_token(token, g_requests.Request(), audience=audience, certs_url=IAP_CERTS)
            except Exception as exc:  # bad signature, wrong audience, expired
                raise HTTPException(status_code=401, detail="Sign-in could not be verified") from exc
            email = str(claims.get("email", "")).lower()
        else:
            raw = request.headers.get("x-goog-authenticated-user-email", "")
            email = raw.split(":", 1)[-1].strip().lower()
    if not email:
        raise HTTPException(status_code=401, detail="Sign-in required")
    return {"email": email, "admin": email in _admins()}
