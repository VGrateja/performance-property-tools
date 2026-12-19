# <Tool or feature name> — feature note

Copy this file to `docs/pp-os-migration/<tool>.md`. One note per tool; later changes add a Changelog line, not a new file.
Write sections 1 to 5 BEFORE building anything bigger than a tweak (a new tool, a change to `shared/`, to who can see or
edit something, or to the database) and get the owner's yes on them. Fill 6 and 7 when it ships.
This repo is public: no staff names, no client names or addresses, no figures from licensed data.

## 1. What it is

Two or three sentences: who uses it and what they can do with it that they could not before.

## 2. Why

The problem in the requester's words (role, not name), and the simpler option that was considered and why it lost.

## 3. Data

- Reads: tables, functions, storage (check with `node scripts/tool-index.mjs <page>` once built).
- Writes: tables and who is allowed to (the RLS policy or predicate by name).
- Database change: the migration file, or "none".

## 4. Access

Registry key and section, which tier or tool role can edit, and anything a viewer must not see.

## 5. The check

The command or driven steps that fail before the build and pass after. A build without one is not done.

## 6. What the OS port must copy

The behaviour a port has to match, the traps found while building, and anything deliberately left out.

## 7. Changelog

- YYYY-MM-DD: first version.
