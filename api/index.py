"""Vercel HTTPS function. Static content is served by the edge."""
import base64
from functools import lru_cache
import os
from urllib.parse import parse_qs, urlsplit

from libsql_client import LibsqlError
from remote_store import RemoteStore
from server import Handler, SCHEMA


@lru_cache(maxsize=1)
def initialize(url, token):
    store = RemoteStore(url, token)
    try:
        store.client.batch([sql for sql in SCHEMA.split(';') if sql.strip()])
    finally:
        store.close()


class handler(Handler):
    def connect_db(self):
        url = os.environ.get('TURSO_DATABASE_URL', '')
        token = os.environ.get('TURSO_AUTH_TOKEN')
        if not url.startswith('libsql://') or not token or urlsplit(url).query:
            raise ValueError('Database configuration required')
        initialize(url, token)
        return RemoteStore(url, token)

    def handle_request(self):
        origin = os.environ.get('SUN_ORIGIN') or 'https://' + os.environ.get('VERCEL_URL', '')
        self.server.origin = origin
        try:
            raw = os.environ.get('SUN_ADMIN_TOTP_SECRET', '').strip().upper()
            key = base64.b32decode(raw + '=' * (-len(raw) % 8))
            self.server.admin_key = key if len(key) >= 20 else None
            parsed = urlsplit(self.path)
            if parsed.path in ('/api/index', '/api/index.py'):
                routes = parse_qs(parsed.query).get('route', [])
                self.path = '/api/' + (routes[0] if len(routes) == 1 else '')
            super().handle_request()
        except (ValueError, LibsqlError):
            self.json_reply(503, {'error': 'Сервис временно недоступен'})
