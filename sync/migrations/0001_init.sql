-- Fonte : serveur de synchro pour UNE personne (un seul jeu de données par Worker).
-- rows : chaque enregistrement synchronisé (JSON complet), version gagnante = updated_at le plus récent.
CREATE TABLE rows (
  tbl TEXT NOT NULL, id TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY (tbl, id)
);
CREATE INDEX rows_seq ON rows (seq);
CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
INSERT INTO meta VALUES ('seq', 0);
-- Jetons d'appareils et clés API : seule leur empreinte SHA-256 est stockée.
CREATE TABLE devices (id TEXT PRIMARY KEY, hash TEXT UNIQUE NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, last_seen INTEGER, revoked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE keys (id TEXT PRIMARY KEY, hash TEXT UNIQUE NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, last_used INTEGER, revoked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE pairs (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
-- Limitation de débit : compteur par clé et par fenêtre d'une minute.
CREATE TABLE hits (k TEXT NOT NULL, win INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (k, win));
