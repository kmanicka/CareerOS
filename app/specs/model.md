# Data model, repository and backup

Plain-words behaviour for the cases the tests cover.

## Collections
- Given a document in any of sources, records, targets, fitReads or resumes, when it is put and then fetched by id, then the same document comes back.
- Given several documents in a collection, when `all` is called, then every one is returned; an unknown id returns null.
- Given a stored document, when it is removed, then it is no longer returned.
- Given a direction, when it is set and read, then it comes back; before it is set, it is null.

## Ids
- When a new id is made with a prefix, then it is the prefix, an underscore, and at least 12 random letters, digits or underscores; two ids differ.

## Reviewing a fact
- Given a record that is unreviewed, when its review is set to confirmed, then only its review changes; its source, quote, updatedAt and other fields stay the same.
- Given an id that does not exist, when review is set, then nothing happens.

## Removing a source
- Given two sources, each with records, when one source is removed, then it and its records go, and the other source and its records stay.

- Given a LinkedIn snapshot (meta `linkedin`) and written edits (meta `linkedinEdits`), when the source named by the snapshot's sourceId is removed, then both go; when a different source is removed, both stay.

## Latest fit
- Given several fit reads for one target, when the latest is asked for, then the one with the newest createdAt is returned; reads for other targets are ignored.
- Given none, then null.

## Wipe
- Given data in every collection and a direction, when wiped, then every collection is empty and direction is null; the LinkedIn snapshot and edits are removed too.

## Backup
- Given data in every collection, when exported and imported into an empty repo, then all data is equal, and the file says app careeros, schema 1, and an ISO exportedAt.
- Given existing data, when a valid backup is imported, then existing data is replaced, not merged.
- Given `{}` (or other JSON that is not CareerOS), then the result is not-careeros and nothing changes.
- Given a backup with schema 2, then the result is newer-schema and nothing changes.
- Given text that is not JSON, then the result is bad-json and nothing changes.
- Given a CareerOS file whose contents do not fit the model, then the result is bad-json and nothing changes.
- Given unknown extra fields, they are dropped, not an error.
- Given a LinkedIn snapshot and written edits, when exported and imported, then both are restored (they are optional top-level fields `linkedin` and `linkedinEdits`, validated on import; schema stays 1). A backup without them restores as before and leaves none. A snapshot or edits that do not fit the model make the result bad-json and nothing changes.
