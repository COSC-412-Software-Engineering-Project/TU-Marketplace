# TU Marketplace

TU Marketplace is a mobile marketplace application designed for the Towson University community. Students can create, browse, and search listings for items they want to sell on campus, then contact the seller by email or phone to arrange the exchange in person. The app does not handle payments, shipping, or in-app messaging.

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Technologies Used](#technologies-used)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Running the Application](#running-the-application)
- [Supabase Connection](#supabase-connection)
- [Testing the Application](#testing-the-application)
- [Troubleshooting](#troubleshooting)
- [Project Structure](#project-structure)
- [Known Limitations](#known-limitations)
- [Team Members](#team-members)

## Features

- **Student accounts:** register with a `@students.towson.edu` email and a password of at least 8 characters, verify the email, then log in and out. Sessions stay signed in between app launches.
- **Browse listings:** the Home screen shows every available (not sold) listing.
- **Search and filter:** search titles and descriptions by pressing Search, and filter by category.
- **Listing details:** photos, price, condition, preferred campus meetup location, and the seller's contact details.
- **Create listings** with 1–4 photos (up to 5 MB each). The contact email is filled in automatically from the student's account; a phone number is optional.
- **My Listings:** edit, delete, or mark your own listings as Sold. Sold listings leave the public feed but stay in My Listings.
- **Suggested for You:** recommendations based on your recent searches, using the OpenAI API on the backend.

## Screenshots

Screenshots from an iPhone running the app in Expo Go.

<table>
  <tr>
    <td align="center" valign="top"><img src="screenshots/login.webp" alt="Log in screen" width="200"><br><b>Log In</b></td>
    <td align="center" valign="top"><img src="screenshots/home.webp" alt="Home screen with available listings" width="200"><br><b>Home / Available Listings</b></td>
    <td align="center" valign="top"><img src="screenshots/category-filter.webp" alt="Listings filtered by the Electronics category" width="200"><br><b>Category Filter</b></td>
    <td align="center" valign="top"><img src="screenshots/suggested.webp" alt="Suggested for You recommendations" width="200"><br><b>Suggested for You</b></td>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="screenshots/create-listing.webp" alt="Create Listing form" width="200"><br><b>Create Listing</b></td>
    <td align="center" valign="top"><img src="screenshots/photo-upload.webp" alt="Listing photo, meetup location, and automatic contact email" width="200"><br><b>Photo Upload and Contact</b></td>
    <td align="center" valign="top"><img src="screenshots/my-listings.webp" alt="My Listings with a sold and an available listing" width="200"><br><b>My Listings</b></td>
    <td></td>
  </tr>
</table>

## Technologies Used

| Part | Technology |
|---|---|
| Mobile app | React Native, Expo (SDK 58), Expo Router, TypeScript |
| Backend API | Node.js, Express |
| Database | Supabase (PostgreSQL with row-level security) |
| Accounts | Supabase Authentication (email and password) |
| Photos | Supabase Storage |
| Recommendations | OpenAI API (called only from the backend) |

## Prerequisites

Install these on the computer that will run the project:

| Software | Notes | Download |
|---|---|---|
| **Node.js 22 LTS (22.13 or later) or 24 LTS (24.3 or later)** | The versions Expo SDK 58 supports. We developed with Node 22; other versions are not tested. Includes `npm`. | <https://nodejs.org/> |
| **Git** | To clone the repository. | <https://git-scm.com/downloads> |
| **Expo Go** (on your phone) | Runs the app. Install the current version from the App Store or Google Play. | <https://expo.dev/go> |
| VS Code (optional) | Any code editor works. | <https://code.visualstudio.com/> |

Check the installations. `node --version` should print v22.x (22.13 or later) or v24.x (24.3 or later).

**Windows (PowerShell):**

```powershell
node --version
npm.cmd --version
git --version
```

**macOS (Terminal):**

```bash
node --version
npm --version
git --version
```

## Installation

On Windows, this README uses `npm.cmd` and `npx.cmd` instead of `npm` and `npx`. They are the same tools, but they avoid PowerShell's execution-policy error ("`npm.ps1` cannot be loaded because running scripts is disabled"). On macOS, use `npm` and `npx` as shown.

**1. Clone the repository** (the same in PowerShell and Terminal):

```powershell
git clone https://github.com/COSC-412-Software-Engineering-Project/TU-Marketplace.git
cd TU-Marketplace
```

This creates the **project root**, the `TU-Marketplace` folder. Every command below starts from the project root.

**2. Install the backend packages** (from the `backend` folder):

```powershell
# Windows (PowerShell)
cd backend
npm.cmd ci
cd ..
```

```bash
# macOS (Terminal)
cd backend
npm ci
cd ..
```

**3. Install the mobile app packages** (from the `frontend` folder):

```powershell
# Windows (PowerShell)
cd frontend
npm.cmd ci
cd ..
```

```bash
# macOS (Terminal)
cd frontend
npm ci
cd ..
```

`npm ci` (`npm.cmd ci` on Windows) installs the exact package versions recorded in each folder's `package-lock.json`.

## Environment Variables

The backend and the app each need their own `.env` file. Both folders include a `.env.example` template. The `.env` files are ignored by Git and must never be committed.

**1. Create the files** (from the project root):

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

On macOS (Terminal):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

**2. Find your computer's local IPv4 address.** The phone reaches the backend through this address. It changes when you switch networks.

- **Windows:** run `ipconfig` and look under your active Wi-Fi adapter for **IPv4 Address**, for example `192.168.1.23`.
- **macOS:** run `ipconfig getifaddr en0`, which prints the Wi-Fi address. If it prints nothing, try `ipconfig getifaddr en1`, or check System Settings → Wi-Fi → Details.

**3. Edit `backend\.env`** (for example with `notepad backend\.env` on Windows or `open -e backend/.env` on macOS):

```ini
PORT=3000
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<supabase-publishable-key>
OPENAI_API_KEY=
OPENAI_MODEL=gpt-6-luna
```

**4. Edit `frontend\.env`:**

```ini
EXPO_PUBLIC_USE_MOCK_API=false
EXPO_PUBLIC_API_URL=http://<your-IPv4-address>:3000/api/v1
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<supabase-publishable-key>
```

| Variable | Meaning |
|---|---|
| `SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_URL` | Our Supabase project URL. **Both files must use the same value.** |
| `SUPABASE_ANON_KEY`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Our Supabase publishable (anon) key. The same key in both files. |
| `EXPO_PUBLIC_API_URL` | The backend address the phone uses: your IPv4 address, port 3000, then `/api/v1`. Do not use `localhost`; on the phone, that means the phone itself. |
| `EXPO_PUBLIC_USE_MOCK_API` | Must be `false` to use real data. `true` runs the app on built-in sample data with no backend (for development only). |
| `PORT` | The backend port. Keep `3000` unless it is already in use, and update `EXPO_PUBLIC_API_URL` to match. |
| `OPENAI_API_KEY` | Optional and private. Without it, Suggested for You still works using your recent searches directly instead of AI-expanded keywords. |
| `OPENAI_MODEL` | The OpenAI model the backend uses. Keep the default. |

`backend\.env.example` also lists `DEMO_EMAIL` and `DEMO_PASSWORD`. These are only for the developer script `npm run get-token` (`npm.cmd run get-token` on Windows) and are not needed to run the app.

The OpenAI key is a private credential: it belongs only in `backend\.env` and is never shared through GitHub. Nothing in `frontend\.env` is secret, because those values are built into the app.

> **Instructor setup:** our team provides the Supabase project URL and publishable key separately, along with credentials for an authorized demo account if needed. Registration only accepts `@students.towson.edu` addresses, so the demo account is the way to log in without a student email. No credentials are stored in this repository.
>
> ## Supabase Configuration
EXPO_PUBLIC_SUPABASE_URL=https://qzggigkewbqmqzhgymht.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_xSXkd1UPPucw0qlnRHZNPQ_LiSuX-m8

## Demo Account
Email: marketplace.demo@students.towson.edu
Password: myDemoPassword

## Running the Application

The backend and the Expo server run at the same time, each in its own terminal window (PowerShell on Windows, Terminal on macOS; each step shows both versions). **Your phone and computer must be on the same Wi-Fi network.**

1. **Complete** [Installation](#installation) and [Environment Variables](#environment-variables). Each new terminal window opens in your home folder, so first go to the project root, for example `cd C:\path\to\TU-Marketplace` (Windows) or `cd ~/path/to/TU-Marketplace` (macOS).
2. **Start the backend** (terminal 1, from the project root):

   ```powershell
   # Windows (PowerShell)
   cd backend
   npm.cmd start
   ```

   ```bash
   # macOS (Terminal)
   cd backend
   npm start
   ```

   It prints `TU Marketplace API listening on port 3000` and the `Network:` address to use in `EXPO_PUBLIC_API_URL`. If Windows Firewall asks, allow Node.js on **Private networks**; if macOS asks whether `node` may accept incoming connections, click **Allow**. Leave this window open.
3. **Check the backend from your phone.** In the phone's browser, open `http://<your-IPv4-address>:3000/api/v1/health`. You should see `{"status":"ok"}`. If the page does not load, see [Troubleshooting](#troubleshooting) before continuing.
4. **Start the app server** (terminal 2, from the project root):

   ```powershell
   # Windows (PowerShell)
   cd frontend
   npx.cmd expo start -c
   ```

   ```bash
   # macOS (Terminal)
   cd frontend
   npx expo start -c
   ```

   `-c` clears Expo's cache so it reads your `.env` changes. Expo shows a QR code.
5. **Open the app.** Install **Expo Go** on your phone. On iPhone, scan the QR code with the Camera app. On Android, scan it from inside Expo Go.
6. **Log in or register.** Use a `@students.towson.edu` email and a password of at least 8 characters. After registering, open the verification link in your Towson email, then return to the app and log in. See [Known Limitations](#known-limitations) about the verification page.

**About `--tunnel`:** `npx.cmd expo start --tunnel` (Windows) or `npx expo start --tunnel` (macOS) only helps the phone load the app itself. It does **not** make the backend reachable. The phone still connects to `EXPO_PUBLIC_API_URL` directly, so the phone and computer still need to share a network. If campus Wi-Fi blocks connections between devices, connect both to a phone hotspot instead.

## Supabase Connection

TU Marketplace uses our team's existing hosted Supabase project for accounts, the database, and photo storage. Cloning the repository does **not** copy the database. Once the two `.env` files contain our project URL and publishable key, a local copy of the app connects to the same hosted data. Access is still limited by login and by the database's row-level security rules; for example, students can only change their own listings.

The `database` folder contains the SQL scripts used to set up that project: the schema, security rules, the `listing-images` storage bucket, lookup values, and demo listings. **You do not need to run them** to use our project. They are included so the full source is available and the database can be recreated if necessary.

## Testing the Application

Manual checks on the phone:

1. Register with a `@students.towson.edu` email (other domains are rejected), verify it, and log in.
2. Browse Available Listings and open a listing to see its photos and contact details.
3. Type a word such as `lamp` and press Search; tap a category chip to filter.
4. Create a listing with one or more photos. It appears in Home and in My Listings.
5. In My Listings, edit the listing, mark it as Sold (it leaves the Home feed), then delete it.
6. Open **Suggested for You** after a few searches.
7. Log out from the Profile tab.

Automated tests, from the project root (these use simulated data and do not contact Supabase or OpenAI):

```powershell
# Windows (PowerShell)
cd backend
npm.cmd test
cd ../frontend
npm.cmd test
npx.cmd tsc --noEmit
cd ..
```

```bash
# macOS (Terminal)
cd backend
npm test
cd ../frontend
npm test
npx tsc --noEmit
cd ..
```

## Troubleshooting

| Problem | What to try |
|---|---|
| QR code does not open the app | Make sure the phone and computer share a Wi-Fi network and Expo Go is up to date, or try `npx.cmd expo start --tunnel` (Windows) / `npx expo start --tunnel` (macOS) (Expo may offer to install a tunnel package the first time; this only affects loading the app, not the backend). |
| "Couldn't load listings" or "Can't reach TU Marketplace" | The phone cannot reach the backend. Check that the backend window is still running, then repeat step 3 of Running the Application. |
| Health check does not load on the phone | Find your IP address again (`ipconfig` on Windows, `ipconfig getifaddr en0` on macOS) and update `EXPO_PUBLIC_API_URL` if it changed. Allow Node.js through the firewall (Windows: Private networks). On campus Wi-Fi, try a phone hotspot. |
| App still uses old settings | After editing `frontend\.env`, stop Expo (`Ctrl+C`) and restart with `npx.cmd expo start -c` (Windows) or `npx expo start -c` (macOS). Restart the backend after editing `backend\.env`. |
| "Your session has expired. Log in again." on every screen | `backend\.env` has missing or wrong Supabase values. They must match `frontend\.env`. Then restart the backend. |
| "Login is not configured" | `EXPO_PUBLIC_SUPABASE_URL` or `EXPO_PUBLIC_SUPABASE_ANON_KEY` is empty in `frontend\.env`. |
| "Verify your email first" | Open the verification link from the registration email (check spam), then log in again. Use the Resend button if needed. |
| Suggested for You says "Search for something to get recommendations." | You have no searches yet. On Available Items, search for a word of 2 or more characters, then open Suggested for You again. If `OPENAI_API_KEY` is empty or the AI request fails, recommendations still appear but use only your search words, so there may be fewer of them. |
| `npm.cmd ci` / `npm ci` fails | Check `node --version` (22.13+ or 24.3+) and run the command inside `backend` or `frontend`, not the project root. |
| PowerShell says `npm.ps1` (or `npx.ps1`) "cannot be loaded because running scripts is disabled on this system" | Windows' script execution policy blocks npm's PowerShell wrapper. Use `npm.cmd` and `npx.cmd`, as shown in the Windows commands in this README, for example `npm.cmd ci`, `npm.cmd start`, and `npx.cmd expo start -c`. They do exactly the same thing. |

## Project Structure

```text
TU-Marketplace/
├── backend/        Express API (Node.js)
│   ├── src/        Server, routes, services, validation, and authentication check
│   ├── tests/      Automated backend tests
│   ├── api/        Postman collection for the listing endpoints
│   └── scripts/    Developer helper (get-token)
├── database/       SQL scripts for the Supabase schema, security rules, storage, and demo data
├── docs/           API contract, database specification, and team implementation plan
├── frontend/       Expo / React Native mobile app
│   ├── src/app/    Screens (Expo Router)
│   ├── src/auth/   Login, registration, and session handling
│   ├── src/api/    Backend client and photo uploads
│   ├── src/lib/    Supabase client
│   ├── src/listings/  Listing screens, form, and validation
│   └── tests/      Automated app tests
└── screenshots/    App screenshots for this README
```

## Known Limitations

- **Local setup only.** The backend runs on your own computer; it is not deployed online. The phone and computer must be on the same network.
- **Tested on iPhone with Expo Go.** Android has not been tested.
- **Towson student emails only.** Registration accepts only `@students.towson.edu` addresses.
- **Verification link.** After you click the link in the email, the browser opens a `localhost` page that may not load. The account is still verified; return to the app and log in.
- **AI is optional.** Without an OpenAI key, recommendations match your recent searches directly instead of using AI-expanded keywords.
- **Public photos.** Listing photos are stored in a public bucket. Anyone with a photo's link can view it, so avoid photos showing personal information.
- **Out of scope.** There are no in-app payments, shipping, or messaging.

## Team Members

- Muhammad Abdullah Zia
- Franklin Bolanos Llerena
- Bahram Faisal Rahmani
- Alana Walsh
- Joel Kezaala

## Course

COSC 412 – Software Engineering\
Towson University\
Fall 2026
