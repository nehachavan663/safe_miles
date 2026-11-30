import threading
import time
from collections import defaultdict, deque

from app.core.config import settings


class RateLimitExceeded(Exception):
    pass


_windows: dict[str, deque[float]] = defaultdict(deque)
_lock = threading.Lock()


def enforce_rate_limit(key: str, *, limit: int | None = None) -> None:
    max_calls = limit if limit is not None else settings.SOS_RATE_LIMIT_PER_MINUTE
    now = time.monotonic()
    with _lock:
        calls = _windows[key]
        while calls and now - calls[0] >= 60:
            calls.popleft()
        if len(calls) >= max_calls:
            raise RateLimitExceeded
        calls.append(now)
