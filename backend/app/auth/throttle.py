from math import ceil
from threading import Lock
from time import monotonic

from fastapi import HTTPException


class LoginThrottle:
    """Bound password verification attempts within a single API worker."""

    def __init__(self, window=60, capacity=4096, clock=monotonic):
        self.window = window
        self.capacity = capacity
        self.clock = clock
        self.entries = {}
        self.lock = Lock()

    def check(self, source, account):
        keys = {("source", source): 30, ("account", account): 10}
        with self.lock:
            now = self.clock()
            self.entries = {key: entry for key, entry in self.entries.items() if entry[1] > now}
            retry_after = [
                self.entries[key][1] - now for key, limit in keys.items()
                if key in self.entries and self.entries[key][0] >= limit
            ]
            if len(self.entries.keys() | keys.keys()) > self.capacity:
                retry_after.append(self.window)
            if retry_after:
                raise HTTPException(429, "Too many login attempts",
                                    headers={"Retry-After": str(ceil(max(retry_after)))})
            for key in keys:
                count, expires = self.entries.get(key, (0, now + self.window))
                self.entries[key] = (count + 1, expires)


login_throttle = LoginThrottle()
