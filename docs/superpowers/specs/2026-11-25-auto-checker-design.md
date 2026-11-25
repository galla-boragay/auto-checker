# Auto Checker: Exam-Scanning App for Android and iOS (Design + Development Plan)

## Context
The user's sister is a teacher. She wants to grade multiple-choice exams by taking a photo of each answer sheet. The app finds the shaded bubbles, scores them against an answer key and keeps the results. It can then group them by section, subject, grade level and date. There is one user (the teacher) and no student accounts. The project folder `Auto_checker` is empty, so this starts from scratch, built step by step to professional standards.

## Decisions made with the user
- **Platform:** React Native + Expo (TypeScript), one codebase for Android and iOS. Expo's cloud build service (EAS) builds iOS from Windows, so no Mac is needed.
- **Answer sheets:** the app creates printable PDF sheets from each exam's settings. It does not read third-party sheets.
- **Student identification:** students shade an ID number on the sheet. The teacher enters each class list once (see Roster below).
- **First-version features:** scan and score; grouped and filtered results; Excel and PDF export; item analysis; optional Set A/B, chosen per exam; backup and restore.
- **Customizable per exam:** number of items and number of choices.

## Goals / non-goals / anti-goals
- **Goals:** scanning that is fast and accurate in a real classroom; works fully offline; data is safe through backups; reports are easy to filter.
- **Non-goals (first version):** multiple users or schools, student or parent access, cloud sync, essay or handwritten answers, reading other companies' answer sheets.
- **Anti-goals (a failure even if it technically works):**
  - The app silently records a wrong score. Anything unclear must be flagged for her review.
  - The app loses grades.
  - It needs internet to grade.

## Approaches considered
1. **React Native + Expo, reading the sheet on the phone with OpenCV. (Chosen)** No Mac needed, TypeScript is widely known, and it works offline.
2. **Flutter + opencv_dart.** Strong camera performance, but building for iOS needs a Mac or a paid cloud build service.
3. **Scanning on a server (Python/OpenCV).** Dropped: it needs internet, costs money to host, and student images leave the phone.

## Design

### Answer sheet (generated PDF, A4/Letter)
- Four solid corner markers, which the scanner uses to find the page and straighten the photo.
- A QR code holding `examId`, the sheet layout version, and the item and choice counts. Any scanned sheet is then tied to its exam and layout.
- **Student ID block:** 3–4 columns of digits 0–9 to shade. The number of columns is set from the largest class size.
- **Set block (A/B):** shown only if the exam has sets turned on.
- **Answer grid:** items 1–N with choices A..K. Limits are my call: 2–6 choices and up to 100 items per page.
- All positions are calculated by one shared layout module. The same code draws the PDF and tells the scanner where each bubble is.

### How the scanner reads a sheet (on the phone)
1. Find the four corner markers in the camera frame. The camera auto-captures when they're steady.
2. Straighten the photo to a fixed size (perspective correction).
3. Read the QR code to load the exam and layout.
4. Measure how dark each bubble region is.
5. Count a bubble as shaded when it is dark enough and clearly darker than the other choices on that line.
6. Flag lines that are **blank** or have **multiple marks**, and unknown IDs. Those go to a review screen. The app never guesses silently.
7. Score against the key for the chosen set. Keep the straightened image so she can check it later.

### Roster
The teacher enters each section's class list once, either by typing it or by importing CSV/Excel. Each student is given a short ID number to shade.

### Data stored on the phone (SQLite)
| Record | Holds |
|---|---|
| GradeLevel | name |
| Section | name, grade level, school year |
| Subject | name |
| Student | name, ID number, section |
| Exam | title, subject, date, item count, choice count, whether sets are on, points per item, layout version |
| ExamSection | which sections take an exam |
| AnswerKey | exam, set, answers |
| Result | exam, student, set, detected answers, score, image file, status (ok / needs review / edited), time scanned |

### Screens
- **Home:** recent exams and a "Scan" shortcut.
- **Classes:** grade levels, sections and students, with CSV/Excel import.
- **Exams:**
  - create an exam (items, choices, sets on/off)
  - enter the answer key (one per set)
  - print or share the sheet PDF
- **Scan:** camera with corner guides and auto-capture, then a result card with options to confirm, edit or rescan.
- **Results:** filter by section, subject, grade level and date range; per-student list; class average, highest and lowest scores.
- **Item analysis:**
  - percentage correct for each question
  - how many chose each option
  - which questions are hardest
- **Export:**
  - Excel (.xlsx) results and item analysis
  - PDF report
  - shared through the phone's share menu (email, Drive, Messenger and so on)
- **Settings / Backup:**
  - **back up:** one backup file (database + images), saved or shared to Google Drive or iCloud through the phone's share menu
  - **restore:** from that file
  - a reminder if no backup has been made in X days

### Libraries (latest stable versions when we start)
- **App:** Expo SDK + expo-router (navigation), TypeScript in strict mode
- **Camera and scanning:** react-native-vision-camera, react-native-fast-opencv. These need an Expo custom development build.
- **Storage:** expo-sqlite + drizzle-orm (database), expo-file-system (image files)
- **PDF and Excel:** expo-print (sheet and report PDFs, from HTML), SheetJS `xlsx` (Excel export)
- **Sharing and files:** expo-sharing, expo-document-picker (restore and roster import)
- **QR code:** a QR generator inside the PDF; vision-camera's code scanner to read it
- **Quality tools:** ESLint, Prettier, Jest + React Native Testing Library, Maestro (end-to-end tests), GitHub Actions (automatic checks on every change)

### Left to the builder
Exact bubble-darkness thresholds (adjusted against test photos), visual style, folder layout inside `src/`, the backup file format.

## Step-by-step development (riskiest part first)
0. **Setup:**
   - install Node LTS, Git, Android Studio (emulator) and the Expo/EAS tools
   - `create-expo-app` with TypeScript; ESLint, Prettier, strict tsconfig
   - git repo + GitHub; GitHub Actions that run lint, typecheck and tests on every change
   - accounts: Expo; Google Play ($25 once) and Apple Developer ($99/yr) when releasing
1. **Scanning prototype (biggest risk, done early):**
   - shared layout module + sheet PDF generator
   - print sheets and shade them by hand
   - photograph them in different lighting and angles
   - prove the scanner reads them correctly in a dev build on a real Android phone
   - keep these photos as test files
2. **Data layer:** SQLite tables and migrations; screens for grade levels, sections, subjects and students; CSV/Excel roster import.
3. **Exams:** create an exam, enter the answer key (one per set), print or share the sheet PDF.
4. **Scan flow:**
   - camera with auto-capture
   - matching to the student by ID and to the exam by QR
   - scoring, review and edit screen, saving the result and image
5. **Results and filters:** grouped views by section, subject, grade and date; summary numbers.
6. **Item analysis.**
7. **Export:** Excel and PDF reports through the share menu.
8. **Backup and restore**, with a reminder.
9. **Polish:**
   - empty and error states, readable text sizes, dark mode
   - performance with 50+ scans
   - testing on both Android and iOS phones
10. **Beta:** the teacher uses it on a real exam through Play internal testing and TestFlight. Collect feedback and fix issues.
11. **Store release:** privacy policy (data stays on the device), store listing and screenshots, then EAS Submit to both stores.

Each step is built test-first where it makes sense. Scoring, layout, item analysis and the shaded-bubble decision are plain logic, so they are fully unit-tested. Each step ends with a demo on a real phone.

## Verification
- **Unit tests (Jest):**
  - layout geometry
  - scoring for each set
  - blank and multiple-mark detection rules
  - item analysis math
  - export row building
  - backup save-and-restore round trip
- **Scanner accuracy:** a set of 30+ real photos (various lighting, angles, light or heavy shading). Target: at least 99.5% of bubbles read correctly, and 100% of unclear cases flagged rather than guessed.
- **End-to-end (Maestro), on an emulator:** create a class, create an exam, enter the key, review a scan, export.
- **Manual:** grade a full real class set on a physical Android phone and iPhone (EAS dev build), and compare against hand grading.

## After this plan is approved
1. Save this design to `docs/superpowers/specs/2026-11-25-auto-checker-design.md` in a new git repo.
2. Write the detailed task-by-task implementation plan with the writing-plans skill.
3. Start Step 0.
