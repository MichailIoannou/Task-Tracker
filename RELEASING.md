# Releasing Task Tracker (with auto updates)

Installed copies check this repository's latest GitHub release at start-up and every 4 hours. They download the signed installer and install it when you press Restart. The commands are PowerShell, run in the repository folder.

## One-time setup

1. **Make the signing key.** Choose a password when it asks:

   ```powershell
   bunx tauri signer generate -w "$HOME\.tauri\task-tracker.key"
   ```

   Back up `task-tracker.key` and its password, for example in your password manager. If you lose either one, installed copies can never update again. Never commit the key. Only its public half goes in the repository.

2. **Put the public key in the app.** Run the release script once:

   ```powershell
   bun scripts/release.mjs
   ```

   It copies the key's public half into `src-tauri/tauri.conf.json` and stops. Commit that change and merge it to main.

3. **Sign in to the GitHub CLI.** This is only needed if you want the script to upload releases for you:

   ```powershell
   gh auth login
   ```

The repository must stay public, because the app downloads updates without signing in. GitHub secrets are not needed, because releases are built on this PC and not in CI.

## Branches

Work for the next version goes to the `canditate` branch. `main` only moves when a version is released: `canditate` is merged into it, and the release is built from `main`.

## Every release

1. On `canditate`, set the version with `APP_VERSION` in `src/lib/constants.ts`, for example `1.01b`, and give the same version in semver in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, for example `1.1.0-beta`. A unit test fails if they differ.
2. Write the notes as a new entry at the top of `BUNDLED_RELEASES` in `src/lib/updates/releases.ts`. If they have new media, re-record it:
   ```powershell
   $env:CAPTURE_WHATS_NEW = 1; bunx playwright test --project=whats-new; Remove-Item Env:CAPTURE_WHATS_NEW
   ```
3. Push `canditate`, open a pull request from `canditate` to `main` (https://github.com/MichailIoannou/Task-Tracker/compare/main...canditate) and merge it. Then tag `main` and push the tag:
   ```powershell
   git checkout main; git pull; bun install; git tag v1.01b; git push origin v1.01b
   ```
4. Build, sign and publish:

   ```powershell
   $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = Read-Host -AsSecureString "Key password" | ConvertFrom-SecureString -AsPlainText
   ```

   ```powershell
   bun scripts/release.mjs --upload
   ```

   **Without gh:** run `bun scripts/release.mjs` (no `--upload`). It leaves everything in `Publish\release-<version>\`:
   - `Task-Tracker-<version>-setup.exe`, the installer
   - `latest.json`, which the apps read. It holds the installer's signature, so there is no separate `.sig` to upload.
   - the What's new media, for example `tracking-dark.webm` and `weekly-light.jpg`

   Then publish the release on the GitHub website:
   1. Open https://github.com/MichailIoannou/Task-Tracker/releases/new.
   2. Choose the tag `v<version>` and use the title `Task Tracker <version>`.
   3. Drag in **every** file from the folder.
   4. Leave **Set as a pre-release** unticked, and keep **Set as the latest release** ticked. The apps only read the latest release.
   5. Press **Publish release**.

## Installing

Install from `Task-Tracker-<version>-setup.exe`. Only the installed copy updates itself. The dated exes in `Publish\` and the TaskTracker Latest shortcut are test builds and stay as they are.
