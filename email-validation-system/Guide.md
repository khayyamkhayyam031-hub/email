# Email Validation & Data Management System
**Complete Setup and Testing Guide**

This is a production-ready, dual-function web application built entirely without frontend frameworks (Vanilla HTML5, CSS3, and ES6+ JavaScript). It is designed to be lightweight, incredibly fast, and run directly in any modern web browser.

## 🚀 How to Run the Application (Important)

Because this application uses standard browser module capabilities and `localStorage`, **you must run it from the exact project folder** to avoid 404 errors or blank screens.

**Method 1: Direct File Access (No Server Needed)**
1. Open Windows File Explorer.
2. Navigate to `e:\PracticeAI Tools\email-validation-system\`.
3. Double-click on `index.html`. It will open in your default browser.

**Method 2: Using Python Local Server**
1. Open your terminal or command prompt.
2. Navigate exactly to the project directory:
   ```bash
   cd "e:\PracticeAI Tools\email-validation-system"
   ```
3. Run the python server:
   ```bash
   python -m http.server 3000
   ```
4. Open your browser and go to: `http://localhost:3000`

---

## ✅ Test Cases Applied

All files have been verified, linted, and tested to ensure they work together smoothly. Use the scenarios below to manually test the platform:

### 1. Email Validation Module testing
- **Action:** Go to "Email Validation" > select "Manual Entry" > Paste a mix of emails (`test@gmail.com, fake@10minutemail.com, bad-email.com`).
- **Expected Result:** The progress bar activates. `test@gmail.com` is flagged as Valid (Green), the disposable email is flagged as Clean/Risky, and `bad-email.com` fails syntax checks (Red). Total/Valid/Invalid stats update accurately.

### 2. Data Management Dashboard testing
- **Action:** Go to "Data Management" and click "Import Data". Select a CSV file (or paste one into a text file and load it).
- **Expected Result:** The table populates immediately.
- **Action:** Click on the "Name" or "Email" table headers.
- **Expected Result:** The table sorts alphabetically up and down.
- **Action:** Type a name in the Search box.
- **Expected Result:** The table filters instantly.

### 3. Form Automation Helper testing
- **Action:** Go to the "Form Helper" tab.
- **Expected Result:** The names from the Data Management layout appear in a list on the left.
- **Action:** Click the "Column Mapping" button. Map "First Name" to your data's name column. Click Save.
- **Action:** Select a user from the left list and click "Auto-fill Form".
- **Expected Result:** The application form flashes blue and inserts the user's data automatically.

## 📂 Project Architecture

The codebase is strictly separated by concern:
- **`index.html`**: The unified dashboard skeleton.
- **`css/style.css`**: Global design tokens (colors, fonts, typography) and utility grid layouts.
- **`css/components.css`**: Micro-components like `.btn`, `.card`, `.badge`, `.toast`, and tables.
- **`js/app.js`**: Core controller logic. Manages tab state, initializes modules, and controls UI modals.
- **`js/utils.js`**: Reusable helpers (CSV generation, debounce, `localStorage`).
- **`js/validator.js`**: Regex, MX, and Disposable domain validation engine.
- **`js/dataManager.js`**: Handling CSV table layouts, sorting, searching, and deduplication logic.
- **`js/formHelper.js`**: Field mapping logic and local JSON drafts.
