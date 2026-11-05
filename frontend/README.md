# TU Marketplace frontend

Student marketplace mockup built with React Native, Expo SDK 58, TypeScript, and Expo Router.

## Development

Run from `frontend/`: `npm ci`, then `npm start`. Use `npm run android`, `npm run ios`, or `npm run web` for the corresponding target. The iOS simulator requires macOS.

## Project structure

- `src/app/index.tsx`: mockup, sample listings, search, category filters, listing details, and custom bottom navigation. Create, My Listings, and Profile currently show placeholders.
- `src/app/_layout.tsx`: root Expo Router stack with its header hidden and the index screen registered.
- `assets/images/`: configured app icon, Android adaptive icon layers, web favicon, and splash image, referenced by `app.json`.
- `assets/expo.icon/`: configured iOS icon bundle; `icon.json` references the SVG and PNG in `Assets/`.
- `app.json`: Expo identity, platform settings, icons, splash-screen and Router plugins, and experiments.
- `package.json`: application entry point, dependencies, and development commands.
- `package-lock.json`: locked dependency tree for reproducible installs with `npm ci`.
- `tsconfig.json`: Expo TypeScript defaults, strict checking, source/asset aliases, and generated Expo type inclusion.
- `.gitignore`: excludes installed dependencies, generated Expo/native/build files, and local environment files.
- `.vscode/`: shared editor settings and Expo extension recommendation.
- `.claude/settings.json`: existing Expo assistant plugin setting.
- `AGENTS.md`: repository guidance for coding assistants.
- `LICENSE`: existing license and attribution.
- `.expo/`, `expo-env.d.ts`, and `node_modules/`: ignored local generated state, Expo type declarations, and installed dependencies.

Only route screens and layouts belong in `src/app/`. Add shared components or hooks outside that directory when needed. The current bottom navigation lives inside the mockup; the removed starter tab components were not connected to it.

## Validation

```bash
npx tsc --noEmit
npx expo-doctor
npx expo config --type public
```

`npm run lint` invokes Expo's lint command. ESLint is not currently configured or declared as a dependency; initial setup can request installation. Do not accept that setup during a cleanup that must preserve dependencies.

The template reset command was removed because it replaces application source with a blank starter. All dependency versions and configured branding assets were retained during cleanup.
