import base64
import hashlib
import hmac
import html
import json
import re
import time
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import UTC, datetime
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.core.config import settings
from app.models.enums import DeliveryChannel, DeliveryStatus


@dataclass(frozen=True)
class DeliveryTarget:
    channel: DeliveryChannel
    recipient: str
    contact_name: str
    message: str
    link: str
    idempotency_key: str


@dataclass(frozen=True)
class ProviderResult:
    accepted: bool
    provider_message_id: str | None = None
    status: DeliveryStatus = DeliveryStatus.ACCEPTED
    failure_code: str | None = None
    failure_reason: str | None = None
    transient: bool = False


class DeliveryProvider(ABC):
    channel: DeliveryChannel
    name: str

    @abstractmethod
    def send(self, target: DeliveryTarget) -> ProviderResult:
        raise NotImplementedError


def _sanitize(value: object) -> str:
    text = " ".join(str(value or "").split())[:180]
    return text or "Provider error"


def _permanent(code: str, reason: object) -> ProviderResult:
    return ProviderResult(
        accepted=False,
        status=DeliveryStatus.FAILED,
        failure_code=code,
        failure_reason=_sanitize(reason),
        transient=False,
    )


def _transient(code: str, reason: object) -> ProviderResult:
    return ProviderResult(
        accepted=False,
        status=DeliveryStatus.FAILED,
        failure_code=code,
        failure_reason=_sanitize(reason),
        transient=True,
    )


class MockSmsProvider(DeliveryProvider):
    channel = DeliveryChannel.SMS

    def __init__(self) -> None:
        self.name = "sandbox-sms" if settings.SOS_DELIVERY_MODE == "sandbox" else "mock-sms"

    def send(self, target: DeliveryTarget) -> ProviderResult:
        prefix = "sandbox-sms" if self.name == "sandbox-sms" else "mock-sms"
        return ProviderResult(
            accepted=True,
            provider_message_id=f"{prefix}-{uuid.uuid4().hex[:16]}",
            status=DeliveryStatus.ACCEPTED,
        )


class MockEmailProvider(DeliveryProvider):
    channel = DeliveryChannel.EMAIL

    def __init__(self) -> None:
        self.name = "sandbox-email" if settings.SOS_DELIVERY_MODE == "sandbox" else "mock-email"

    def send(self, target: DeliveryTarget) -> ProviderResult:
        prefix = "sandbox-email" if self.name == "sandbox-email" else "mock-email"
        return ProviderResult(
            accepted=True,
            provider_message_id=f"{prefix}-{uuid.uuid4().hex[:16]}",
            status=DeliveryStatus.ACCEPTED,
        )


def _indian_mobile(value: str) -> str | None:
    digits = re.sub(r"\D", "", value)
    if len(digits) == 10:
        digits = "91" + digits
    elif len(digits) == 12 and digits.startswith("91"):
        pass
    elif len(digits) == 11 and digits.startswith("0"):
        digits = "91" + digits[1:]
    else:
        return None
    return digits if len(digits) == 12 and digits.isdigit() else None


class Msg91SmsProvider(DeliveryProvider):
    channel = DeliveryChannel.SMS
    name = "msg91"

    def __init__(
        self, *, auth_key: str | None, sender_id: str | None, template_id: str | None
    ) -> None:
        self.auth_key = auth_key
        self.sender_id = sender_id
        self.template_id = template_id

    def send(self, target: DeliveryTarget) -> ProviderResult:
        mobile = _indian_mobile(target.recipient)
        if mobile is None:
            return _permanent("invalid_recipient", "Recipient is not a valid Indian mobile number.")
        if not self.auth_key or not self.template_id:
            return _permanent("missing_credentials", "MSG91 credentials are not configured.")

        body = json.dumps(
            {
                "template_id": self.template_id,
                "realTimeResponse": "1",
                "clientId": target.idempotency_key,
                "recipients": [
                    {
                        "mobiles": mobile,
                        "VAR1": target.contact_name[:60],
                        "VAR2": target.message[:160],
                        "VAR3": target.link[:500],
                    }
                ],
            }
        ).encode("utf-8")
        headers = {
            "authkey": self.auth_key,
            "accept": "application/json",
            "content-type": "application/json",
        }
        if self.sender_id:
            headers["sender"] = self.sender_id
        request = Request(
            "https://control.msg91.com/api/v5/flow", data=body, headers=headers, method="POST"
        )
        try:
            with urlopen(request, timeout=settings.SOS_HTTP_TIMEOUT_SECONDS) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except HTTPError as exc:
            try:
                payload = json.loads(exc.read().decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                payload = {}
            if exc.code in (401, 403, 404, 422):
                return _permanent("provider_rejected", payload.get("message") or exc.reason)
            if exc.code == 429:
                return _transient("provider_rate_limit", payload.get("message") or exc.reason)
            return _transient("provider_unavailable", payload.get("message") or exc.reason)
        except (URLError, TimeoutError, ValueError, UnicodeDecodeError) as exc:
            return _transient("provider_unavailable", exc)

        if not isinstance(payload, dict) or str(payload.get("type", "")).lower() != "success":
            message = payload.get("message") if isinstance(payload, dict) else "Invalid response"
            lowered = str(message or "").lower()
            if "template" in lowered or "invalid" in lowered or "auth" in lowered:
                return _permanent("provider_rejected", message)
            return _transient("provider_error", message)
        provider_id = payload.get("request_id") or payload.get("message")
        if not provider_id:
            return _transient("missing_provider_id", "Provider accepted the request without an id.")
        return ProviderResult(
            accepted=True,
            provider_message_id=str(provider_id)[:255],
            status=DeliveryStatus.ACCEPTED,
        )


class ResendEmailProvider(DeliveryProvider):
    channel = DeliveryChannel.EMAIL
    name = "resend"

    def __init__(self, *, api_key: str | None, from_email: str | None) -> None:
        self.api_key = api_key
        self.from_email = from_email

    def send(self, target: DeliveryTarget) -> ProviderResult:
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", target.recipient):
            return _permanent("invalid_recipient", "Recipient is not a valid email address.")
        if not self.api_key or not self.from_email:
            return _permanent("missing_credentials", "Resend credentials are not configured.")

        escaped_name = html.escape(target.contact_name)
        escaped_message = html.escape(target.message).replace("\n", "<br>")
        escaped_link = html.escape(target.link, quote=True)
        body = json.dumps(
            {
                "from": self.from_email,
                "to": [target.recipient],
                "subject": "Safe Miles emergency alert",
                "text": f"{target.contact_name},\n\n{target.message}\n\nView location: {target.link}",
                "html": (
                    f"<p>Hello {escaped_name},</p><p>{escaped_message}</p>"
                    f'<p><a href="{escaped_link}">View emergency location</a></p>'
                    "<p>The link expires soon and may be revoked by an administrator.</p>"
                ),
            }
        ).encode("utf-8")
        request = Request(
            "https://api.resend.com/emails",
            data=body,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "Idempotency-Key": target.idempotency_key,
            },
            method="POST",
        )
        try:
            with urlopen(request, timeout=settings.SOS_HTTP_TIMEOUT_SECONDS) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except HTTPError as exc:
            try:
                payload = json.loads(exc.read().decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                payload = {}
            if exc.code in (400, 401, 403, 404, 422):
                return _permanent("provider_rejected", payload.get("message") or exc.reason)
            if exc.code == 429:
                return _transient("provider_rate_limit", payload.get("message") or exc.reason)
            return _transient("provider_unavailable", payload.get("message") or exc.reason)
        except (URLError, TimeoutError, ValueError, UnicodeDecodeError) as exc:
            return _transient("provider_unavailable", exc)

        if not isinstance(payload, dict) or not payload.get("id"):
            return _transient("missing_provider_id", "Provider accepted the request without an id.")
        return ProviderResult(
            accepted=True,
            provider_message_id=str(payload["id"])[:255],
            status=DeliveryStatus.ACCEPTED,
        )


def provider_registry() -> dict[DeliveryChannel, DeliveryProvider]:
    if settings.SOS_DELIVERY_MODE in ("mock", "sandbox"):
        return {
            DeliveryChannel.SMS: MockSmsProvider(),
            DeliveryChannel.EMAIL: MockEmailProvider(),
        }
    if settings.SOS_SMS_PROVIDER == "msg91":
        sms: DeliveryProvider = Msg91SmsProvider(
            auth_key=settings.MSG91_AUTH_KEY,
            sender_id=settings.MSG91_SENDER_ID,
            template_id=settings.MSG91_TEMPLATE_ID,
        )
    else:
        sms = MockSmsProvider()
    if settings.SOS_EMAIL_PROVIDER == "resend":
        email: DeliveryProvider = ResendEmailProvider(
            api_key=settings.RESEND_API_KEY,
            from_email=settings.RESEND_FROM_EMAIL,
        )
    else:
        email = MockEmailProvider()
    return {DeliveryChannel.SMS: sms, DeliveryChannel.EMAIL: email}


def verify_svix_signature(
    raw_body: bytes,
    headers: dict[str, str],
    secret: str,
    *,
    now: float | None = None,
    tolerance_seconds: int = 300,
) -> dict[str, object]:
    message_id = headers.get("svix-id", "")
    timestamp = headers.get("svix-timestamp", "")
    signature_header = headers.get("svix-signature", "")
    if not message_id or not timestamp or not signature_header:
        raise ValueError("missing signature headers")
    try:
        sent_at = int(timestamp)
    except ValueError as exc:
        raise ValueError("invalid timestamp") from exc
    current = int(now if now is not None else time.time())
    if abs(current - sent_at) > tolerance_seconds:
        raise ValueError("stale timestamp")
    if secret.startswith("whsec_"):
        try:
            key = base64.b64decode(secret[6:], validate=True)
        except ValueError as exc:
            raise ValueError("invalid secret") from exc
    else:
        key = secret.encode("utf-8")
    signed = message_id.encode("utf-8") + b"." + timestamp.encode("utf-8") + b"." + raw_body
    expected = hmac.new(key, signed, hashlib.sha256).digest()
    matched = False
    # Svix sends a space-separated list of ``v1,<base64>`` signatures.
    for candidate in signature_header.split():
        version, separator, value = candidate.strip().partition(",")
        if version != "v1" or not separator:
            continue
        try:
            supplied = base64.b64decode(value, validate=True)
        except ValueError:
            continue
        if hmac.compare_digest(expected, supplied):
            matched = True
    if not matched:
        raise ValueError("invalid signature")
    payload = json.loads(raw_body.decode("utf-8"))
    if not isinstance(payload, dict):
        raise ValueError("invalid payload")
    return payload


def verify_shared_signature(
    raw_body: bytes, headers: dict[str, str], secret: str
) -> dict[str, object]:
    supplied = headers.get("x-sos-signature", "")
    if not supplied:
        raise ValueError("missing signature")
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, supplied.lower()):
        raise ValueError("invalid signature")
    payload = json.loads(raw_body.decode("utf-8"))
    if not isinstance(payload, dict):
        raise ValueError("invalid payload")
    return payload


def utcnow() -> datetime:
    return datetime.now(UTC)
