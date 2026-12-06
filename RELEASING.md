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

## Every release

1. Set the version with `APP_VERSION` in `src/lib/constants.ts`, for example `1.01b`, and give the same version in semver in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, for example `1.1.0-beta`. A unit test fails if they differ.
2. Write the notes as a new entry at the top of `BUNDLED_RELEASES` in `src/lib/updates/releases.ts`. If they have new media, re-record it:
   ```powershell
   $env:CAPTURE_WHATS_NEW = 1; bunx playwright test --project=whats-new; Remove-Item Env:CAPTURE_WHATS_NEW
   ```
3. Merge to main, then tag it and push the tag:
   ```powershell
   git checkout main; git pull; git tag v1.01b; git push origin v1.01b
   ```
4. Build, sign and publish:
   ```powershell
   $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = Read-Host -AsSecureString "Key password" | ConvertFrom-SecureString -AsPlainText
   ```
   ```powershell
   bun scripts/release.mjs --upload
   ```
   Without `--upload`, the files are left in `Publish\release-<version>\`. To publish them by hand, open https://github.com/MichailIoannou/Task-Tracker/releases/new, choose the tag, attach every file in the folder and publish. Leave **pre-release** unticked, because the apps only read the latest release.

## Installing

Install from `Task-Tracker-<version>-setup.exe`. Only the installed copy updates itself. The dated exes in `Publish\` and the TaskTracker Latest shortcut are test builds and stay as they are.
