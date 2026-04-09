# Asset Paths for Logos and Icons

Use these locations for design files.

## App Branding (Design Source + Runtime Image)

- `build/assets/branding/`:
  - Put high-resolution branding exports here (PNG/SVG/PDF), for example:
    - `logo-main.png`
    - `logo-mark.svg`

- `renderer/src/assets/logos/`:
  - Put logos used directly in the React UI here.

## Installer and Executable Icons (Electron Builder)

- `build/assets/icons/`:
  - Put Windows icon files here:
    - `app-icon.ico` (main app/exe icon)
    - `installer.ico` (NSIS installer icon)
    - `uninstaller.ico` (NSIS uninstaller icon)

## UI Icon Set

- `renderer/src/assets/ui-icons/`:
  - Put sidebar/action icons used in React components.
  - Prefer SVG for sharp scaling.

## Recommended Windows Icon Specs

- `app-icon.ico` should include multiple sizes in one file:
  - 16x16, 24x24, 32x32, 48x48, 64x64, 128x128, 256x256.
