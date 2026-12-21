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
    emergency_message: str | None = None
    owner_name: str | None = None
    latitude: str | None = None
    longitude: str | None = None
    maps_url: str | None = None
    triggered_at: datetime | None = None


@dataclass(frozen=True)
class ProviderResult:
    accepted: bool
    provider_message_id: str | None = None
    status: DeliveryStatus = DeliveryStatus.ACCEPTED
    failure_code: str | None = None
    failure_reason: str | None = None
    transient: bool = False
    retry_after_seconds: int | None = None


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


def _retry_after_seconds(exc: HTTPError) -> int | None:
    raw = exc.headers.get("Retry-After") if exc.headers is not None else None
    if raw is None:
        return None
    try:
        seconds = int(str(raw).strip())
    except (TypeError, ValueError):
        return None
    return seconds if seconds > 0 else None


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


class MisconfiguredProvider(DeliveryProvider):
    """Fail loudly instead of silently using a mock provider in live mode."""

    def __init__(self, channel: DeliveryChannel, name: str, reason: str) -> None:
        self.channel = channel
        self.name = name
        self.reason = reason

    def send(self, target: DeliveryTarget) -> ProviderResult:
        return _permanent("provider_not_configured", self.reason)


def _email_details(target: DeliveryTarget) -> dict[str, str]:
    owner_name = target.owner_name or "Safe Miles user"
    message = target.emergency_message or target.message
    coords = (
        f"{target.latitude}, {target.longitude}"
        if target.latitude is not None and target.longitude is not None
        else "Location unavailable"
    )
    maps_url = target.maps_url or ""
    triggered = (
        target.triggered_at.astimezone(UTC).strftime("%Y-%m-%d %H:%M:%S UTC")
        if target.triggered_at is not None
        else "Timestamp unavailable"
    )
    return {
        "owner_name": owner_name,
        "message": message,
        "coords": coords,
        "maps_url": maps_url,
        "triggered": triggered,
    }


def _emergency_email_body(target: DeliveryTarget) -> tuple[str, str, str]:
    details = _email_details(target)
    owner_name = details["owner_name"]
    message = details["message"]
    coords = details["coords"]
    maps_url = details["maps_url"]
    triggered = details["triggered"]

    subject = f"Safe Miles emergency alert from {_sanitize(owner_name)}"
    text_lines = [
        f"Hello {target.contact_name},",
        "",
        f"{owner_name} triggered a Safe Miles emergency SOS alert.",
        "",
        f"Emergency message: {message}",
        f"Captured GPS coordinates: {coords}",
        f"Google Maps location: {maps_url or 'Unavailable'}",
        f"Alert time: {triggered}",
    ]
    if target.link:
        text_lines.extend(["", f"Emergency access link: {target.link}"])
    text_lines.extend(
        [
            "",
            "This is an automated emergency notification from Safe Miles. "
            "Treat it as urgent and contact the person or local emergency services.",
        ]
    )
    text = "\n".join(text_lines)

    maps_html = (
        f'<a href="{html.escape(maps_url, quote=True)}">Open in Google Maps</a>'
        if maps_url
        else "Location unavailable"
    )
    link_html = (
        f'<p><a href="{html.escape(target.link, quote=True)}">'
        "Open emergency location page</a></p>"
        if target.link
        else ""
    )
    html_body = (
        f"<p>Hello {html.escape(target.contact_name)},</p>"
        f"<p><strong>{html.escape(owner_name)}</strong> triggered a Safe Miles "
        "emergency SOS alert.</p>"
        f"<p><strong>Emergency message:</strong> "
        f"{html.escape(message).replace(chr(10), '<br>')}</p>"
        f"<p><strong>Captured GPS coordinates:</strong> {html.escape(coords)}</p>"
        f"<p><strong>Google Maps location:</strong> {maps_html}</p>"
        f"<p><strong>Alert time:</strong> {html.escape(triggered)}</p>"
        f"{link_html}"
        "<p>This is an automated emergency notification from Safe Miles. "
        "Treat it as urgent and contact the person or local emergency services.</p>"
    )
    return subject, text, html_body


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

        subject, text, html_body = _emergency_email_body(target)
        body = json.dumps(
            {
                "from": self.from_email,
                "to": [target.recipient],
                "subject": subject,
                "text": text,
                "html": html_body,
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
                return ProviderResult(
                    accepted=False,
                    status=DeliveryStatus.FAILED,
                    failure_code="provider_rate_limit",
                    failure_reason=_sanitize(payload.get("message") or exc.reason),
                    transient=True,
                    retry_after_seconds=_retry_after_seconds(exc),
                )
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


class SendlibertyEmailProvider(DeliveryProvider):
    channel = DeliveryChannel.EMAIL
    name = "sendliberty"

    def __init__(self, *, api_key: str | None, from_email: str | None) -> None:
        self.api_key = api_key
        self.from_email = from_email

    def send(self, target: DeliveryTarget) -> ProviderResult:
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", target.recipient):
            return _permanent("invalid_recipient", "Recipient is not a valid email address.")
        if not self.api_key or not self.from_email:
            return _permanent(
                "missing_credentials", "Sendliberty credentials are not configured."
            )

        subject, text, html_body = _emergency_email_body(target)
        body = json.dumps(
            {
                "from": self.from_email,
                "to": target.recipient,
                "subject": subject,
                "text": text,
                "html": html_body,
            }
        ).encode("utf-8")
        request = Request(
            "https://sendliberty.com/api/send",
            data=body,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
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
            message = payload.get("message") if isinstance(payload, dict) else None
            detail = message or exc.reason
            if exc.code in (400, 401, 403, 404, 413, 422):
                return _permanent("provider_rejected", detail)
            if exc.code == 429:
                return ProviderResult(
                    accepted=False,
                    status=DeliveryStatus.FAILED,
                    failure_code="provider_rate_limit",
                    failure_reason=_sanitize(detail),
                    transient=True,
                    retry_after_seconds=_retry_after_seconds(exc),
                )
            return _transient("provider_unavailable", detail)
        except TimeoutError:
            return _transient("provider_unavailable", "The Sendliberty request timed out.")
        except (URLError, ValueError, UnicodeDecodeError) as exc:
            return _transient("provider_unavailable", exc)

        if not isinstance(payload, dict) or payload.get("success") is not True:
            message = (
                payload.get("message")
                if isinstance(payload, dict)
                else "Sendliberty returned an invalid response."
            )
            return _transient(
                "provider_error",
                message or "Sendliberty did not confirm the email request.",
            )
        provider_id = payload.get("messageId")
        if not provider_id:
            return _transient(
                "missing_provider_id",
                "Sendliberty accepted the request without a message ID.",
            )
        return ProviderResult(
            accepted=True,
            provider_message_id=str(provider_id)[:255],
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
        sms = MisconfiguredProvider(
            DeliveryChannel.SMS,
            "unconfigured-sms",
            "Live SMS delivery requires SOS_SMS_PROVIDER=msg91.",
        )
    if settings.SOS_EMAIL_PROVIDER == "resend":
        email: DeliveryProvider = ResendEmailProvider(
            api_key=settings.RESEND_API_KEY,
            from_email=settings.RESEND_FROM_EMAIL,
        )
    elif settings.SOS_EMAIL_PROVIDER == "sendliberty":
        email = SendlibertyEmailProvider(
            api_key=settings.SENDLIBERTY_API_KEY,
            from_email=settings.SENDLIBERTY_FROM_EMAIL,
        )
    else:
        email = MisconfiguredProvider(
            DeliveryChannel.EMAIL,
            "unconfigured-email",
            "Live email delivery requires SOS_EMAIL_PROVIDER=resend or sendliberty.",
        )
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
