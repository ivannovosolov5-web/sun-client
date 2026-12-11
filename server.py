"""Same-origin HTTPS server for Sun Client."""
import argparse
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import ssl
import threading
import time
from contextlib import closing
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
COOKIE = '__Host-sun-session'
SESSION_SECONDS = 8 * 3600
PRICES = {'3': (149, 74), '30': (549, 274), '0': (799, 399), 'hwid': (199, 99)}
STATIC = {'/': ('index.html', 'text/html'), '/index.html': ('index.html', 'text/html'),
          '/site.js': ('site.js', 'text/javascript'), '/site.css': ('site.css', 'text/css')}
HEADERS = json.loads((ROOT / 'vercel.json').read_text())['headers'][0]['headers']
SCHEMA = '''
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE, salt BLOB NOT NULL, password BLOB NOT NULL,
    role TEXT NOT NULL DEFAULT 'user', subscription INTEGER, hwid TEXT, otp_step INTEGER DEFAULT -1
);
CREATE TABLE IF NOT EXISTS sessions (
    token BLOB PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL, admin_verified INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS login_limits (name TEXT PRIMARY KEY, count INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), description TEXT NOT NULL,
    channel TEXT NOT NULL, telegram TEXT NOT NULL, promo TEXT NOT NULL, status TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), url TEXT NOT NULL UNIQUE,
    platform TEXT NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS licenses (
    digest BLOB PRIMARY KEY, days INTEGER NOT NULL, created_at INTEGER NOT NULL,
    used_by INTEGER REFERENCES users(id)
);
'''


class ApiError(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def invalid(message='Проверьте поля формы'):
    raise ApiError(400, message)


def field(body, key, minimum, maximum, pattern=None, trim=True):
    value = body.get(key)
    if not isinstance(value, str):
        invalid()
    if trim:
        value = value.strip()
    if not minimum <= len(value) <= maximum or (pattern and not re.fullmatch(pattern, value)):
        invalid()
    try:
        value.encode("utf-8")
    except UnicodeEncodeError:
        invalid()
    return value


def https_url(body, key):
    value = field(body, key, 10, 500, r'[^\s\\\x00-\x1f\x7f]+')
    try:
        url = urlsplit(value)
        if url.scheme == 'https' and url.hostname and not url.username and not url.password and url.port in (None, 443):
            return value, url
    except ValueError:
        pass
    invalid('Введите действительную ссылку HTTPS')


def choice(body, key, values):
    value = body.get(key)
    if not any(type(value) is type(option) and value == option for option in values):
        invalid()
    return value


def row_id(body):
    value = body.get('id')
    if type(value) is not int or not 0 < value < 2**63:
        invalid()
    return value


def timestamp():
    return int(time.time() * 1000)


def digest(value):
    return hashlib.sha256(value.encode()).digest()


def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=32768, r=8, p=3, maxmem=64 * 1024**2)


def user_data(user):
    if user is None:
        return None
    until = user['subscription']
    subscription = 'forever' if until == -1 else until if until and until > timestamp() else None
    role = user['role'] if user['role'] != 'user' or not subscription else 'subscriber'
    return {'username': user['username'], 'uid': user['id'], 'email': user['email'],
            'role': role, 'isMedia': role == 'media', 'subscription': subscription,
            'hwid': user['hwid'], 'hwidBound': bool(user['hwid'])}


def verify_otp(key, code, previous):
    if not key or not isinstance(code, str) or not re.fullmatch('[0-9]{6}', code):
        return None
    current = int(time.time()) // 30
    for step in (current, current - 1, current + 1):
        if step <= previous:
            continue
        mac = hmac.digest(key, step.to_bytes(8, 'big'), 'sha1')
        offset = mac[-1] & 15
        number = (int.from_bytes(mac[offset:offset + 4], 'big') & 0x7fffffff) % 1000000
        if hmac.compare_digest(code, f'{number:06d}'):
            return step
    return None


def open_db(path):
    db = sqlite3.connect(path, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    return db


def grant(db, user, days):
    until = user['subscription']
    if until != -1:
        until = -1 if days == 0 else max(until or 0, timestamp()) + days * 86400000
        db.execute('UPDATE users SET subscription = ? WHERE id = ?', (until, user['id']))


class Handler(BaseHTTPRequestHandler):
    server_version = 'SunClient'
    sys_version = ''
    timeout = 15

    def log_message(self, format, *args):
        # Avoid recording query strings, credentials, or user input.
        return

    def reply(self, status, payload, content_type, cookie=None):
        self.send_response(status)
        for header in HEADERS:
            self.send_header(header['key'], header['value'])
        self.send_header('Content-Type', content_type + '; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(payload)))
        if cookie is not None:
            age = SESSION_SECONDS if cookie else 0
            self.send_header('Set-Cookie', f'{COOKIE}={cookie}; Path=/; Max-Age={age}; Secure; HttpOnly; SameSite=Strict')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(payload)

    def json_reply(self, status, data, cookie=None):
        self.reply(status, json.dumps(data, ensure_ascii=False).encode(), 'application/json', cookie)

    def do_GET(self):
        self.handle_request()

    def do_HEAD(self):
        self.handle_request()

    def do_POST(self):
        self.handle_request()

    def do_OPTIONS(self):
        self.json_reply(405, {'error': 'Метод недоступен'})

    def read_body(self):
        if self.headers.get('Origin') != self.server.origin or self.headers.get('X-Sun-Request') != '1':
            raise ApiError(403, 'Источник запроса не разрешён')
        if self.headers.get('Transfer-Encoding') or self.headers.get_content_type() != 'application/json':
            raise ApiError(415, 'Ожидается JSON')
        lengths = self.headers.get_all('Content-Length', [])
        if len(lengths) != 1 or not re.fullmatch('[0-9]{1,5}', lengths[0]):
            invalid()
        size = int(lengths[0])
        if not 0 < size <= 8192:
            raise ApiError(413, 'Запрос слишком большой')
        try:
            body = json.loads(self.rfile.read(size))
        except (ValueError, UnicodeError):
            invalid()
        if not isinstance(body, dict):
            invalid()
        return body

    def connect_db(self):
        return open_db(self.server.db_path)

    def handle_request(self):
        try:
            if self.headers.get('Host') != urlsplit(self.server.origin).netloc:
                raise ApiError(421, 'Неизвестный домен')
            path = self.path.partition('?')[0]
            if path in STATIC and self.command in ('GET', 'HEAD'):
                filename, content_type = STATIC[path]
                self.reply(200, (ROOT / filename).read_bytes(), content_type)
                return
            if not path.startswith('/api/') or self.command == 'HEAD':
                raise ApiError(404, 'Страница не найдена')
            body = self.read_body() if self.command == 'POST' else None
            with closing(self.connect_db()) as db:
                with db:
                    if body is not None:
                        db.execute('BEGIN IMMEDIATE')
                    result, cookie = self.api(db, path, body)
            self.json_reply(200, result, cookie)
        except ApiError as exc:
            self.json_reply(exc.status, {'error': exc.message})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            return
        except sqlite3.Error:
            self.json_reply(503, {'error': 'Сервис временно недоступен'})

    def session(self, db):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get('Cookie', ''))
        except (CookieError, ValueError):
            return None, None
        token = cookies.get(COOKIE)
        if not token or not re.fullmatch(r'[A-Za-z0-9_-]{43}', token.value):
            return None, None
        hashed = digest(token.value)
        user = db.execute('''SELECT users.*, sessions.admin_verified FROM sessions
            JOIN users ON users.id = sessions.user_id WHERE sessions.token = ? AND expires > ?''',
                          (hashed, int(time.time()))).fetchone()
        return user, hashed

    def issue(self, db, user_id, old_token, admin_verified=False):
        db.execute('DELETE FROM sessions WHERE expires <= ? OR token = ?', (int(time.time()), old_token))
        token = secrets.token_urlsafe(32)
        db.execute('INSERT INTO sessions VALUES (?, ?, ?, ?)',
                   (digest(token), user_id, int(time.time()) + SESSION_SECONDS, admin_verified))
        user = db.execute('SELECT * FROM users WHERE id = ?', (user_id,)).fetchone()
        return {'user': user_data(user)}, token

    def authenticate(self, db, path, body, old_token):
        now = int(time.time())
        peer = 'ip:' + self.client_address[0]
        account = None
        if path == '/api/login':
            login = field(body, 'login', 1, 254)
            account = 'account:' + login.lower()
        limits = ((peer, 30),) + (((account, 8),) if account else ())
        db.execute('DELETE FROM login_limits WHERE expires <= ?', (now,))
        for name, maximum in limits:
            attempt = db.execute('SELECT count FROM login_limits WHERE name = ?', (name,)).fetchone()
            if attempt and attempt['count'] >= maximum:
                raise ApiError(429, 'Слишком много попыток. Попробуйте позже.')
        for name, _ in limits:
            db.execute('''INSERT INTO login_limits VALUES (?, 1, ?)
                ON CONFLICT(name) DO UPDATE SET count = count + 1''', (name, now + 900))
        if path == '/api/register':
            username = field(body, 'username', 3, 20, r'[A-Za-z0-9_]+')
            email = field(body, 'email', 5, 254, r'[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+')
            password = field(body, 'password', 12, 128, trim=False)
            salt = secrets.token_bytes(16)
            try:
                user_id = db.execute('INSERT INTO users(username, email, salt, password) VALUES (?, ?, ?, ?)',
                                     (username, email, salt, password_hash(password, salt))).lastrowid
            except sqlite3.IntegrityError:
                db.commit()
                raise ApiError(409, 'Почта или имя уже используются')
            return self.issue(db, user_id, old_token)
        password = field(body, 'password', 1, 128, trim=False)
        user = db.execute('SELECT * FROM users WHERE email = ? OR username = ?', (login, login)).fetchone()
        hashed = password_hash(password, user['salt'] if user else bytes(16))
        verified = user and hmac.compare_digest(hashed, user['password'])
        step = None
        if verified and user['role'] == 'admin':
            step = verify_otp(self.server.admin_key, body.get('otp'), user['otp_step'])
            verified = step is not None
        if not verified:
            db.commit()
            raise ApiError(401, 'Неверные данные для входа')
        if step is not None:
            db.execute('UPDATE users SET otp_step = ? WHERE id = ?', (step, user['id']))
        db.execute('DELETE FROM login_limits WHERE name = ?', (account,))
        return self.issue(db, user['id'], old_token, step is not None)

    def api(self, db, path, body):
        user, token = self.session(db)
        if body is None and path == '/api/me':
            return {'user': user_data(user)}, None
        if body is None and path == '/api/launcher':
            return {'available': False}, None
        if body is not None and path in ('/api/login', '/api/register'):
            return self.authenticate(db, path, body, token)
        if body is not None and path == '/api/quote':
            rub, uah = PRICES[choice(body, 'product', PRICES)]
            return {'rub': rub, 'uah': uah}, None
        if path.startswith('/api/admin/'):
            if not user or user['role'] != 'admin' or not user['admin_verified'] or not self.server.admin_key:
                raise ApiError(404, 'Страница не найдена')
            return self.admin(db, path, body), None
        if not user:
            raise ApiError(401, 'Войдите в аккаунт')
        uid = user['id']
        if body is not None and path == '/api/logout':
            db.execute('DELETE FROM sessions WHERE token = ?', (token,))
            return {}, ''
        if body is not None and path == '/api/redeem':
            key = digest(field(body, 'key', 32, 32, r'[A-Za-z0-9_-]+'))
            license_row = db.execute('SELECT days FROM licenses WHERE digest = ? AND used_by IS NULL', (key,)).fetchone()
            if not license_row:
                invalid('Ключ недействителен или уже использован')
            db.execute('UPDATE licenses SET used_by = ? WHERE digest = ?', (uid, key))
            grant(db, user, license_row['days'])
            return {'user': user_data(db.execute('SELECT * FROM users WHERE id = ?', (uid,)).fetchone())}, None
        if path == '/api/partner/status' and body is None:
            row = db.execute('SELECT status FROM applications WHERE user_id = ? ORDER BY id DESC LIMIT 1', (uid,)).fetchone()
            return {'status': row['status'] if row else None}, None
        if path == '/api/partner' and body is not None:
            row = db.execute('SELECT status FROM applications WHERE user_id = ? ORDER BY id DESC LIMIT 1', (uid,)).fetchone()
            if row and row['status'] != 'rejected':
                raise ApiError(409, 'Заявка уже подана')
            description = field(body, 'description', 10, 2000)
            channel, _ = https_url(body, 'channel')
            telegram = field(body, 'telegram', 5, 33, r'@?[A-Za-z0-9_]{5,32}')
            promo = field(body, 'promo', 3, 24, r'[A-Za-z0-9_-]+')
            db.execute('''INSERT INTO applications(user_id, description, channel, telegram, promo, status, created_at)
                VALUES (?, ?, ?, ?, ?, 'pending', ?)''', (uid, description, channel, telegram, promo, timestamp()))
            return {}, None
        if path.startswith('/api/media/') and user['role'] not in ('media', 'admin'):
            raise ApiError(403, 'Нужна роль медиа-партнёра')
        if path == '/api/media/videos' and body is None:
            rows = db.execute('SELECT * FROM videos WHERE user_id = ? ORDER BY id DESC LIMIT 100', (uid,))
            return {'videos': [dict(row) for row in rows], 'domain': urlsplit(self.server.origin).hostname}, None
        if path == '/api/media/video' and body is not None:
            value, url = https_url(body, 'url')
            if url.hostname in ('tiktok.com', 'www.tiktok.com') and re.fullmatch(r'/@[^/]+/video/[0-9]+', url.path):
                platform = 'tiktok'
            elif ((url.hostname == 'youtu.be' and re.fullmatch(r'/[A-Za-z0-9_-]{11}', url.path))
                  or (url.hostname in ('youtube.com', 'www.youtube.com')
                      and (re.fullmatch(r'/shorts/[A-Za-z0-9_-]{11}', url.path)
                           or (url.path == '/watch' and re.search(r'(?:^|&)v=[A-Za-z0-9_-]{11}(?:&|$)', url.query))))):
                platform = 'youtube'
            else:
                invalid('Введите ссылку на ролик TikTok или YouTube')
            try:
                db.execute('INSERT INTO videos(user_id, url, platform, status, created_at) VALUES (?, ?, ?, ?, ?)',
                           (uid, value, platform, 'review', timestamp()))
            except sqlite3.IntegrityError:
                raise ApiError(409, 'Ролик уже отправлен')
            return {'status': 'review', 'reason': 'Ролик отправлен на ручную проверку.'}, None
        raise ApiError(404, 'Страница не найдена')

    def admin(self, db, path, body):
        if body is None:
            if path == '/api/admin/applications':
                rows = db.execute('''SELECT applications.*, users.username, users.id AS uid FROM applications
                    JOIN users ON users.id = applications.user_id ORDER BY applications.id DESC LIMIT 100''')
                return {'applications': [dict(row) for row in rows]}
            if path == '/api/admin/videos':
                rows = db.execute('''SELECT videos.*, users.username FROM videos
                    JOIN users ON users.id = videos.user_id ORDER BY videos.id DESC LIMIT 100''')
                return {'videos': [dict(row) for row in rows]}
            if path == '/api/admin/keys':
                rows = db.execute('''SELECT days, created_at, username AS used_by FROM licenses
                    LEFT JOIN users ON users.id = licenses.used_by ORDER BY created_at DESC LIMIT 100''')
                return {'keys': [dict(row) for row in rows]}
        else:
            if path == '/api/admin/keys':
                days = choice(body, 'days', (0, 3, 7, 30, 365))
                key = secrets.token_urlsafe(24)
                db.execute('INSERT INTO licenses VALUES (?, ?, ?, NULL)', (digest(key), days, timestamp()))
                return {'key': key}
            if path == '/api/admin/videos/decide':
                action = choice(body, 'action', ('approve', 'reject'))
                result = db.execute("UPDATE videos SET status = ? WHERE id = ? AND status = 'review'",
                                    ('approved' if action == 'approve' else 'rejected', row_id(body)))
                if result.rowcount != 1:
                    raise ApiError(409, 'Ролик уже обработан или отсутствует')
                return {}
            if path == '/api/admin/applications/decide':
                action = choice(body, 'action', ('accept', 'reject'))
                pk = row_id(body)
                row = db.execute("SELECT user_id FROM applications WHERE id = ? AND status = 'pending'", (pk,)).fetchone()
                if not row:
                    raise ApiError(409, 'Заявка уже обработана или отсутствует')
                db.execute('UPDATE applications SET status = ? WHERE id = ?',
                           ('accepted' if action == 'accept' else 'rejected', pk))
                if action == 'accept':
                    db.execute("UPDATE users SET role = 'media' WHERE id = ? AND role <> 'admin'", (row['user_id'],))
                return {}
            if path in ('/api/admin/grant', '/api/admin/hwid-reset'):
                name = field(body, 'username', 3, 20, r'[A-Za-z0-9_]+')
                target = db.execute('SELECT * FROM users WHERE username = ?', (name,)).fetchone()
                if not target:
                    raise ApiError(404, 'Пользователь не найден')
                if path == '/api/admin/grant':
                    days = body.get('days')
                    if type(days) is not int or not 0 <= days <= 3650:
                        invalid()
                    grant(db, target, days)
                else:
                    db.execute('UPDATE users SET hwid = NULL WHERE id = ?', (target['id'],))
                return {'username': target['username']}
        raise ApiError(404, 'Страница не найдена')


class HttpsServer(ThreadingHTTPServer):
    request_queue_size = 64

    def __init__(self, address, tls):
        self.tls = tls
        self.slots = threading.BoundedSemaphore(32)
        super().__init__(address, Handler)

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            request.settimeout(Handler.timeout)
            try:
                stream = self.tls.wrap_socket(request, server_side=True)
            except OSError:
                self.shutdown_request(request)
                return
            super().process_request_thread(stream, client_address)
        finally:
            self.slots.release()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--promote-admin', metavar='USERNAME')
    args = parser.parse_args()
    os.umask(0o077)
    db_path = Path(os.environ['SUN_DB_PATH']).resolve()
    if db_path.is_relative_to(ROOT):
        parser.error('SUN_DB_PATH must be outside the checkout')
    db_path.parent.mkdir(parents=True, exist_ok=True)
    raw_key = os.environ.get('SUN_ADMIN_TOTP_SECRET', '').strip().upper()
    key = base64.b32decode(raw_key + '=' * (-len(raw_key) % 8)) if raw_key else None
    if key and len(key) < 20:
        parser.error('SUN_ADMIN_TOTP_SECRET must encode at least 20 random bytes')
    with closing(open_db(db_path)) as db:
        db.execute('PRAGMA journal_mode = WAL')
        db.executescript(SCHEMA)
        if args.promote_admin:
            if not key:
                parser.error('Configure SUN_ADMIN_TOTP_SECRET before promoting an administrator')
            with db:
                db.execute('BEGIN IMMEDIATE')
                row = db.execute('SELECT id, role FROM users WHERE username = ?', (args.promote_admin,)).fetchone()
                if not row or db.execute("SELECT 1 FROM users WHERE role = 'admin' AND id <> ?", (row['id'],)).fetchone():
                    parser.error('An existing account is required and only one administrator is supported')
                db.execute("UPDATE users SET role = 'admin' WHERE id = ?", (row['id'],))
                db.execute('DELETE FROM sessions WHERE user_id = ?', (row['id'],))
            return
    origin = os.environ['SUN_ORIGIN']
    url = urlsplit(origin)
    if url.scheme != 'https' or not url.hostname or origin != f'https://{url.netloc}' or url.username or url.password:
        parser.error('SUN_ORIGIN must be an exact HTTPS origin')
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    tls.minimum_version = ssl.TLSVersion.TLSv1_2
    tls.load_cert_chain(os.environ['SUN_TLS_CERT'], os.environ['SUN_TLS_KEY'])
    address = (os.environ.get('SUN_BIND', '127.0.0.1'), int(os.environ.get('SUN_PORT', '3000')))
    with HttpsServer(address, tls) as server:
        server.origin, server.db_path, server.admin_key = origin, db_path, key
        server.serve_forever()


if __name__ == '__main__':
    main()
