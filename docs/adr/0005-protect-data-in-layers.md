# 0005. Protect data in layers

Status: accepted

There is no server, so whatever the phone loses is gone. Losing history is the worst thing this app can do.

## Decision
No single safeguard is trusted. Each layer covers a fault in the one before it.

| Layer | Protects against |
| --- | --- |
| Every change is one transaction, and a failed one is reported | Half-saved data, and saves that only look saved |
| A lost database connection is reopened and the change tried once more, without counting twice | iOS closing the database in the background |
| Upgrades and restores happen completely or not at all, and a restore checks its counts before it is final | Faulty updates and damaged files |
| Safety copies in a separate database, made before each upgrade, restore and delete, and once a day | Mistakes, and faults in the main database |
| The number of habits last seen is remembered in the settings | Taking a phone that lost its data for a new user |
| `navigator.storage.persist()` | The browser clearing data to free space |
| Backup files kept off the phone, asked for after a week with changes | Everything below |

An upgrade, restore or delete does not go ahead if its copy cannot be made. A copy is a backup file as text, so it
outlives changes to the saved fields. The newest three are kept, the last of each of three weeks, and the one with
the most entries, so that a loss nobody noticed cannot push out the good copy. There is never an empty copy.

## Consequences
On the device alone, nothing survives these. Only a backup file kept somewhere else does:

- deleting the Home Screen app, or clearing website data
- losing, breaking or replacing the phone
- changing the web address, because storage belongs to the address. The Home Screen app and Safari are also separate.

At most six copies are kept, about 5 MB each at 60,000 entries. The daily copy waits until 5 seconds after opening.
With a full phone, deleting and restoring are refused rather than done without a copy.

## Considered options
- **Copies inside the main database**: rejected because one fault, or one bad upgrade, would take both.
- **Copying only what changed**: rejected because rebuilding from pieces is one more thing that can go wrong.
