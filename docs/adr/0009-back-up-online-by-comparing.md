# 0009. Back up online by comparing

Status: proposed. It is built, but not in the published app until there is a server.

A file made by hand is forgotten, and a phone can be lost. People who are not technical need a backup that runs itself.

## Decision
The phone stays the place where habits live. `src/application/online` keeps, in a database of its own, what the server
was last known to hold. A run compares that with the phone, sends what differs, and merges what comes back: field by
field for a habit, day by day for its log. The server's side of the rules is in `server/README.md`.

- A habit is deleted online, or a day cleared, only if the user did that, which the repository reports. What is merely gone from the phone is fetched again.
- Signing out keeps what is known of the backup. Without it, everything done since would count as an old copy at the next sign-in.
- What the server rejects is left out and named. The rest goes on.
- A habit that was deleted on another device is copied to the safety copies before it goes.
- The phone is changed before the notes about the server. If the app closes in between, the next run sends too much, never too little.
- What a newer version of the app added to a habit is left alone.
- People sign in with a code sent by email. There is no password to lose or leak.
- Without `VITE_BACKUP_URL` in the build, the app shows nothing about it.

## Consequences
Every way of changing habits is covered, also ones added later, because only deletions have to be recorded at the time.
If the app is closed in the instant after a deletion, before that is noted, what was deleted comes back.
The database with the habits did not change. The whole history is compared once each time the app opens, one habit at a time.
Whoever runs the server can read the backups, and the app says so. Someone who can read a person's email can get their habits.

## Considered options
- **A list of changes to send**: rejected because a change that is not listed is lost without anyone noticing.
- **Sending the whole backup file each time**: rejected because the last phone to send would undo the others.
- **Encryption with a key that only the user has**: rejected for now because losing the key loses the backup, which is what this is for.
