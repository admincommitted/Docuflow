# Docuflow Mobile — plan

The phone app for Docuflow, built with Expo. It works with the same backend and database as the web app: no new tables and no new server.

## 1. What the old app has (from the 12 screenshots)

| Screen | What it shows / does | Problem |
|---|---|---|
| Home | Name + role, a large banner photo, 4 Import cards (Today Planned 0, Urgent Today 0, Release Pending 526, Returned Shipment 0); a 2nd page of cards (Export) | The banner takes half the screen; the cards only show numbers and cannot be opened |
| Shipment Planning | Import / Export → tabs "Send To Planning" and "Planned Shipments"; count (499 / 10k+), one search box (MAWB/HAWB/BOE/Docket/Port) | One very tall card per job, with many empty fields (Client, Docket) |
| Job card | Job Id, BOE/SB no + date, MAWB, HAWB, Docket, Importer, Client, Description, Status, Docs ("f" bubble) | The "f" bubble is unclear; empty labels still take space; 2 jobs per screen |
| Operational Status | Import / Export list, a filter icon, search, buttons **Supporting** (documents) and **Status Update** | Same tall card |
| Released Today | Import / Export released today | Only reachable from My Account |
| Notifications | 5 dummy "Notification Title" items | Not built |
| My Account | My Profile, Shipping Planning, Operational Status, Released Today, T&C, Logout (with a confirm popup) | Repeats the tabs |
| My Profile | Photo, Name, Role, Email (read only) | No settings |

So the old app does: **counts, plan shipments, update status, see documents, released today, logout.** All of it must be in the new app.

## 2. The new app — layout

**Floating tab bar** (a rounded bar above the bottom edge, Docuflow colours, the active tab filled):

| # | Tab | Contains |
|---|---|---|
| 1 | **Home** | Today's counts (tap a count → that list), Delayed / Docs missing, quick actions, recent jobs |
| 2 | **Jobs** | Import / Export switch at the top. Lists: Today, Release pending, Released today, Gatepass, Search. Tap a job → job tracker |
| 3 | **DSR** | Send to planning / Planned / Status update (what the old "Shipment Planning" and "Operational Status" did, now in one place) |
| 4 | **Work queue** | Expense approval, Accounts pay, Billing, only for users who have these rights |
| 5 | **Profile** | Profile details, theme, colour, font, text size, dark / light, notifications, logout |

The old app's 3 tabs + My Account become these 5. Global search (the Ctrl+K of the web app) sits as a search icon on top of every screen.

## 3. Look and feel (same as the web app)

- **Same theme** as the web app: the 10 colour themes (Docuflow Teal, Electric Blue, …), the fonts, text size, dark / light. They are chosen in Profile → Appearance and saved on the server (`df_user_settings`), so a theme picked on the web also shows on the phone.
- **Compact cards** instead of tall ones: 2–3 lines per job (BE no · date · Air/Sea badge / Importer / status + delay badge), so 5–6 jobs fit on a screen. Empty fields are not shown. Tap → full details.
- **Few filters:** one search box + 3–4 chips (e.g. Delayed, Docs missing, Closed) + a date sheet. No big filter page.
- **Actions on the card:** swipe or a "⋯" menu (Status update, Documents, Expense, Share).
- **Speed:** cached lists (show the last list at once, then refresh), pull-to-refresh, infinite scroll, data starts loading when a press begins.
- Every disabled button says why (same rule as the web app); plain messages, no technical errors.

## 4. Features

### What the old app had (kept)
1. Home counts: Today planned, Urgent today, Release pending, Returned; also for Export.
2. Send to planning / Planned shipments (Import + Export).
3. Status update with the status list (DSR).
4. Supporting documents: view / download.
5. Released today.
6. Profile + logout with a confirm popup.

### New (from the web app)
7. **Job tracker** on tapping a job: milestone timeline, DSR history, documents missing / uploaded, expense vs bill (only for allowed users).
8. **Delay alert** and **Docs missing** badges + chips.
9. **Global search** by BE/SB, job, MAWB, HAWB, docket, container, party.
10. **Party summary** (tap the importer name).
11. **Upload a document from the camera / gallery** (photo → PDF) for a job.
12. **Work queue:** approve / reject expenses, pay (with a receipt photo), bill status.
13. **Real notifications** (push): new job planned for you, expense waiting for approval, delayed jobs. Needs a small table `df_push_tokens`, asked first (see 7).
14. **Share** a job's details / documents on WhatsApp from the phone's own share button (no WhatsApp API).
15. **Offline view** of the last lists.

### Create (where the web app already has a form)
16. DSR status update + planning (already in the old app).
17. Add an expense line to a job.
18. Manual job entry (Import / Export), a short form; the full form stays on the web.

## 5. Technology

| Part | Choice | Why |
|---|---|---|
| App | **Expo** (latest SDK) + **Expo Router** (tabs by folders) | One code for Android + iPhone; easy to build an APK |
| Styling | **NativeWind v4** (Tailwind for React Native) | Same Tailwind classes and colour variables as the web app |
| Data | **TanStack Query** + **axios** | Cache, retry, pull-to-refresh, infinite lists |
| State | **zustand** (same as the web app) | Session, appearance |
| Token | **expo-secure-store** | The login token stored safely |
| Lists | **FlashList** | Smooth long lists (Release pending 500+) |
| Icons | **lucide-react-native** | Same icons as the web app |
| Camera / files | expo-image-picker, expo-document-picker, expo-sharing | Upload and share |

The project goes in `D:\Commited\docuflow\mobile` and uses the existing APIs (`/api/operations/...`, `/api/dsr/...`, `/api/approvals/...`). The API address goes in `mobile/.env` (`EXPO_PUBLIC_API_URL=http://192.168.1.211:5002`).

**Network:** the phone must be on the office Wi-Fi to reach 192.168.1.211. To use it from outside, the public IP / port forwarding discussed earlier is needed.

## 6. Steps (one by one, each one checked before the next)

1. **Setup:** Expo project, NativeWind, theme from the web app, floating tab bar, login, Profile with appearance + logout.
2. **Home + Jobs:** counts, Import/Export lists, compact cards, search, chips, job tracker.
3. **DSR:** send to planning, planned, status update (old app's main work).
4. **Documents:** view, download, upload from the camera, share.
5. **Work queue:** approve / reject, pay, billing.
6. **Create:** expense line, manual job.
7. **Notifications** (only after you allow the `df_push_tokens` table) + an APK build for the office phones.

## 7. Needs your OK later
- The `df_push_tokens` table for push notifications (step 7).
- The app name and icon (the Docuflow logo?).
- Android only, or iPhone too (iPhone needs an Apple developer account to install).
