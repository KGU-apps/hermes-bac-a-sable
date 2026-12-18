-- Schéma initial — montants en centimes entiers, dates civiles AAAA-MM-JJ,
-- horodatages ISO 8601 UTC. Le journal est en insertion seule.

CREATE TABLE IF NOT EXISTS bail (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  locataire_nom TEXT NOT NULL DEFAULT '',
  locataire_email TEXT NOT NULL DEFAULT '',
  adresse TEXT NOT NULL DEFAULT '',
  code_postal TEXT NOT NULL DEFAULT '',
  ville TEXT NOT NULL DEFAULT '',
  debut TEXT NOT NULL,                     -- AAAA-MM-JJ
  fin TEXT NOT NULL,                       -- AAAA-MM-JJ
  duree_mois INTEGER NOT NULL,
  loyer_hc INTEGER NOT NULL,               -- centimes
  provisions INTEGER NOT NULL,             -- centimes
  jour_echeance INTEGER NOT NULL,          -- 1-31
  depot INTEGER NOT NULL DEFAULT 0,        -- centimes
  clause_revision INTEGER NOT NULL DEFAULT 0,     -- 0/1
  trimestre_irl TEXT,                      -- ex. 2026-T2
  irl_valeur_reference REAL,               -- indice INSEE au trimestre de signature
  zone_tendue INTEGER NOT NULL DEFAULT 0,  -- 0/1
  statut TEXT NOT NULL DEFAULT 'actif',    -- actif | preavis | clos
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS appel (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bail_id INTEGER NOT NULL REFERENCES bail(id) ON DELETE CASCADE,
  periode TEXT NOT NULL,                   -- AAAA-MM
  date_echeance TEXT NOT NULL,             -- AAAA-MM-JJ
  montant_hc INTEGER NOT NULL,             -- centimes, figés à la création
  montant_charges INTEGER NOT NULL,
  montant_total INTEGER NOT NULL,
  libelle TEXT NOT NULL DEFAULT '',
  statut TEXT NOT NULL DEFAULT 'prepare',  -- prepare|envoye|relance1|relance2|confirme|litige|annule
  prepare_le TEXT,
  envoye_le TEXT,
  email_message_id TEXT,
  relance1_le TEXT,
  relance2_le TEXT,
  litige_le TEXT,
  confirme_le TEXT,
  canal_confirmation TEXT,                 -- lien | saisie | import
  notes TEXT,
  jeton TEXT UNIQUE,
  jeton_expire_le TEXT,                    -- AAAA-MM-JJ
  mode TEXT NOT NULL DEFAULT 'assiste',    -- assiste | auto
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (bail_id, periode)
);

CREATE TABLE IF NOT EXISTS relance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appel_id INTEGER NOT NULL REFERENCES appel(id) ON DELETE CASCADE,
  niveau INTEGER NOT NULL,                 -- 1 | 2
  date_envoi TEXT NOT NULL,
  email_message_id TEXT
);

CREATE TABLE IF NOT EXISTS quittance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appel_id INTEGER NOT NULL UNIQUE REFERENCES appel(id) ON DELETE CASCADE,
  numero TEXT NOT NULL,
  date_generation TEXT NOT NULL,
  chemin_pdf TEXT NOT NULL,
  envoyee_le TEXT
);

CREATE TABLE IF NOT EXISTS echeance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bail_id INTEGER NOT NULL REFERENCES bail(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                      -- anniversaire|conge_bailleur|regularisation_charges|assurance|fin_bail|revision_irl
  date_cible TEXT NOT NULL,                -- AAAA-MM-JJ
  date_rappel TEXT NOT NULL,               -- AAAA-MM-JJ
  statut TEXT NOT NULL DEFAULT 'a_venir',  -- a_venir|notifiee|traitee|ignoree
  payload TEXT NOT NULL DEFAULT '{}',      -- JSON
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (bail_id, type, date_cible)
);

CREATE TABLE IF NOT EXISTS journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,                        -- ISO 8601 UTC
  acteur TEXT NOT NULL,                    -- bailleur | systeme | locataire
  action TEXT NOT NULL,
  entite TEXT,
  entite_id INTEGER,
  detail TEXT NOT NULL DEFAULT '{}'        -- JSON
);

CREATE TABLE IF NOT EXISTS parametres (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL                     -- JSON
);

-- Liens magiques d'authentification du bailleur (usage unique).
CREATE TABLE IF NOT EXISTS liens_magiques (
  jeton TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expire_le TEXT NOT NULL,                 -- ISO 8601 UTC
  utilise_le TEXT
);

-- Sessions bailleur (cookie HttpOnly, 30 jours).
CREATE TABLE IF NOT EXISTS sessions (
  jeton TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expire_le TEXT NOT NULL                  -- ISO 8601 UTC
);

CREATE INDEX IF NOT EXISTS idx_appel_statut ON appel(statut);
CREATE INDEX IF NOT EXISTS idx_echeance_rappel ON echeance(statut, date_rappel);
