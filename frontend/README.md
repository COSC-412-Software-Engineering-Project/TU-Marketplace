# TU Marketplace frontend

Student marketplace mockup built with React Native, Expo SDK 58, TypeScript, and Expo Router.

## Development

Run from `frontend/`: `npm ci`, then `npm start`. Use `npm run android`, `npm run ios`, or `npm run web` for the corresponding target. The iOS simulator requires macOS.

## Project structure

- `src/app/index.tsx`: local listing state, search/category filters, screen selection, and the existing custom bottom navigation.
- `src/listings/model.ts`: API-friendly listing types, exact dropdown values, validation, filtering, and ownership-aware update/delete helpers.
- `src/listings/mock-data.ts`: initial listings and a mock signed-in seller, including available/sold and email/phone examples.
- `src/listings/ListingCard.tsx`, `ListingDetails.tsx`, `ListingForm.tsx`, `MyListings.tsx`: browsing cards, photo gallery/contact actions, shared create/edit form, and seller management.
- `src/listings/styles.ts` and `ui.tsx`: existing marketplace styles and shared buttons/photo fallback UI.
- `tests/listings.test.cjs`: domain validation and listing lifecycle tests, using Node's test runner and the existing TypeScript dependency.
- `src/app/_layout.tsx`: root Expo Router stack with its header hidden and the index screen registered.
- `assets/images/`: configured app icon, Android adaptive icon layers, web favicon, and splash image, referenced by `app.json`.
- `assets/expo.icon/`: configured iOS icon bundle; `icon.json` references the SVG and PNG in `Assets/`.
- `app.json`: Expo identity, platform settings, icons, splash-screen, Router, and image-picker plugins. Camera/microphone permissions are disabled because only photo selection is used.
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
node --test tests/listings.test.cjs
npx expo export --platform web
```

`npm run lint` invokes Expo's lint command. ESLint is not currently configured or declared as a dependency; initial setup can request installation. Do not accept that setup during a cleanup that must preserve dependencies.

The template reset command was removed because it replaces application source with a blank starter. All dependency versions and configured branding assets were retained during cleanup.

## Listing prototype

Create a listing with at least one photo and an email or phone number. Category, condition, and meetup location use predefined dropdowns. My Listings shows the mock user's available and sold items; edits retain identity, creation time, and status. Marking an item sold removes it from Home. Deletion requires an explicit confirmation. The first photo is the cover; add a replacement before removing the final photo. Leaving a form discards unsaved changes.

Listing changes and selected photo URIs live only in React state and reset on reload. Sample images are illustrative Unsplash URLs and require internet access; failures show a fallback. Sample contact details are fictional. Native email/phone actions require a suitable device app. No listing, authentication, storage, or AI backend requests are made. Suggested for You and Profile remain clearly labeled placeholders.

`expo-image-picker` is installed at the SDK-compatible version for native/web multiple-photo selection. Native builds must be rebuilt after adding its plugin; Expo Go includes the module.

Future work: replace the mock identity with verified authentication, persist listings through the API/PostgreSQL, enforce ownership and input validation on the server, upload photos to storage and replace local URIs with durable URLs, and connect the recommendations service. Meetup scheduling and in-app messaging are intentionally absent.

Manual smoke checks: create a listing with multiple photos; search/filter it on Home; open details and select gallery thumbnails; edit it from My Listings; try removing the last photo; mark it sold and verify it disappears from Home; cancel and confirm deletion. Check email/phone actions and native photo selection on iOS/Android before release.
