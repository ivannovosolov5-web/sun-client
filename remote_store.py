"""Transactional libSQL storage for hosted requests."""
import sqlite3

from libsql_client import LibsqlError, create_client_sync


class Rows:
    def __init__(self, result):
        self.result = result
        self.lastrowid = result.last_insert_rowid
        self.rowcount = result.rows_affected

    def __iter__(self):
        for row in self.result:
            yield dict(zip(self.result.columns, row))

    def fetchone(self):
        return next(iter(self), None)


class RemoteStore:
    def __init__(self, url, token):
        self.client = create_client_sync(url, auth_token=token)
        self.tx = None

    def execute(self, sql, args=()):
        try:
            if sql == 'BEGIN IMMEDIATE':
                self.tx = self.client.transaction()
                return
            return Rows((self.tx or self.client).execute(sql, list(args)))
        except LibsqlError as exc:
            if exc.code.startswith('SQLITE_CONSTRAINT'):
                raise sqlite3.IntegrityError() from exc
            raise sqlite3.OperationalError() from exc

    def commit(self):
        if self.tx:
            self.tx.commit()
            self.tx = None

    def __enter__(self):
        return self

    def __exit__(self, kind, value, trace):
        if kind is None:
            self.commit()
        elif self.tx:
            self.tx.rollback()
            self.tx = None

    def close(self):
        self.client.close()
