# CalenDash Terms of Service

**Last updated:** November 2, 2026

Welcome to **CalenDash**! Please read these Terms of Service ("Terms") carefully before using the CalenDash software, application, and accompanying scripts (collectively, the "Application" or "Software").

By installing, launching, downloading, or using CalenDash, you agree to be bound by these Terms. If you do not agree to these Terms, do not install or use the Application.

---

## 1. Description of the Application

CalenDash is an open-source, local-first academic planner, calendar, and task manager. It runs locally on your computer and displays your schedules, to-dos, notes, and classes. It can also integrate with third-party calendar providers (Google Calendar, Apple iCloud Calendar, Microsoft Outlook) and optional AI sources: AI service providers (such as OpenAI, Anthropic or Google), a local AI model, or an AI agent program installed on your computer.

---

## 2. Local-First Architecture & Data Privacy

- **Zero Central Storage:** CalenDash has no central server, no remote database, and requires no user registration or CalenDash account.
- **Your Data Remains Yours:** All your planner data (including profile name, courses, events, tasks, notes, to-dos, and preferences) is stored locally on your device. The desktop app keeps it in its app-data folder (`%APPDATA%\calendash` on Windows, `~/Library/Application Support/calendash` on macOS). When you run CalenDash from source, it is kept in your browser's `localStorage` and in local files within the project folder.
- **Local Relay Only:** A lightweight local proxy server runs on your machine exclusively while the application is running: at `127.0.0.1:47321` in the desktop app, or `localhost:5173` when you run CalenDash from source. It enables fetching calendar feeds (which external calendar services do not permit direct browser access to) and handles Google OAuth authentication on your machine.
- **Backups:** You are solely responsible for exporting and backing up your planner data using the **Settings → Your data** backup feature.

---

## 3. Third-Party Integrations & Services

### 3.1. Calendar Subscriptions (iCal / ICS)
- When you subscribe to a public or private iCal feed (from Google, Apple iCloud, Outlook, school portals, or other services), your machine downloads the feed directly through your local proxy.
- **Confidentiality:** Private iCal URLs act as passwords to your calendar. You are responsible for keeping these URLs confidential and entering them only on your trusted device.
- Synced iCal subscriptions are read-only within CalenDash.

### 3.2. Two-Way Google Calendar Sync
- When you connect Google Calendar, authentication is performed via Google OAuth 2.0 with PKCE directly from your computer.
- Your OAuth authorization and tokens are saved strictly on your local machine and are never transmitted to any third party. The desktop app saves them as `google-token.json` in its app-data folder (`%APPDATA%\calendash` on Windows, `~/Library/Application Support/calendash` on macOS). When you run CalenDash from source, they are saved in `.calendash/google-token.json` within the project folder.
- Use of Google Calendar integration is subject to [Google's Terms of Service](https://policies.google.com/terms) and [Google's Privacy Policy](https://policies.google.com/privacy).

### 3.3. AI Assistant (Copilot)
- The AI Copilot is entirely optional and stays off until you choose an AI source.
- **AI Sources:** You can use your own API key from an AI provider (such as OpenAI, Anthropic, Google, OpenRouter, Groq, xAI, or any OpenAI-compatible service), a local AI model running on your computer (Ollama), or an AI agent program already installed on your computer (Claude Code, Codex, Gemini CLI, Antigravity or OpenCode).
- **Your API Key:** If you use an API key, it is stored locally on your device with your other planner data (see Section 2). It goes only to CalenDash's local server on your computer and, from there, to the provider you chose. The local server never writes it to a file or logs it.
- **Data Transmission:** When you send a prompt to the AI Copilot, your prompt along with a snapshot of your relevant planner context (upcoming events, active tasks, to-dos, class schedule) is passed by CalenDash's local server on your computer to the AI source you chose: the provider's servers for an API key, or the program on your computer for a local model or an agent program (which may contact its own service under your own account and terms). No CalenDash-operated server is involved.
- **Agent Programs:** When you use an agent program, CalenDash runs it in that program's read-only mode, in a new temporary folder that holds none of your files and is deleted afterwards. Some agent programs can still read files on your computer in that mode, but they are not allowed to change them.
- **Human-in-the-Loop Confirmation:** Copilot will **never** modify, create, complete, or delete your events, tasks, or to-dos without your explicit confirmation. You must review and click "Confirm" on any proposed changes.
- Use of AI features is governed by the respective terms of the AI provider or program you select (e.g., [OpenAI Terms of Use](https://openai.com/policies/terms-of-use/)).

---

## 4. User Responsibilities & Acceptable Use

You agree that you will:
1. Use the Application in compliance with all applicable local, national, and international laws.
2. Safeguard your personal device, calendar feeds, and third-party API credentials.
3. Not use the Application to engage in unlawful, harmful, or fraudulent activities.
4. Maintain periodic backups of your data.

---

## 5. Software License & Intellectual Property

CalenDash is released under the **MIT License**.

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
```

---

## 6. Disclaimer of Warranties

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NONINFRINGEMENT. 

THE AUTHORS AND CONTRIBUTORS DO NOT WARRANT THAT:
- THE SOFTWARE WILL BE COMPLETELY ERROR-FREE, UNINTERRUPTED, OR FREE FROM BUGS;
- THIRD-PARTY CALENDAR SYNCHRONIZATION (GOOGLE, APPLE, OUTLOOK) WILL BE ACCURATE, UNINTERRUPTED, OR PRESERVE ALL CALENDAR ATTRIBUTES;
- AI ASSISTANT SUGGESTIONS, SUMMARIES, OR PROPOSALS WILL BE ENTIRELY ACCURATE OR TIMELY;
- SCHEDULE ALERTS OR TASK DEADLINES WILL PREVENT MISSED COMMITMENTS OR ACADEMIC PENALTIES.

---

## 7. Limitation of Liability

IN NO EVENT SHALL THE AUTHORS, COPYRIGHT HOLDERS, OR CONTRIBUTORS BE LIABLE FOR ANY CLAIM, DAMAGES, OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT, OR OTHERWISE, ARISING FROM, OUT OF, OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE, INCLUDING BUT NOT LIMITED TO:
- LOSS OF DATA, CORRUPTION OF LOCAL FILES, OR RESTORATION FAILURES;
- MISSED APPOINTMENTS, EXAMS, CLASSES, DEADLINES, OR ASSIGNMENTS;
- COSTS INCURRED THROUGH THIRD-PARTY API CONSUMPTION (SUCH AS OPENAI API USAGE CHARGES);
- UNAUTHORIZED ACCESS ARISING FROM COMPROMISED LOCAL HARDWARE OR EXPOSED ICAL URLS.

---

## 8. Modifications to These Terms

We may update these Terms from time to time to reflect changes in the Software, legal requirements, or best practices. Continued use of CalenDash following the posting of revised Terms signifies your acceptance of the updated Terms.

---

## 9. Contact & Inquiries

For questions, bug reports, feature suggestions, or feedback regarding CalenDash or these Terms, please open an issue in the public [CalenDash-releases repository](https://github.com/juju20081126-boop/CalenDash-releases/issues).
