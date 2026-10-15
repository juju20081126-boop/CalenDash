# CalenDash Terms of Service

**Last updated:** October 15, 2026

Welcome to **CalenDash**! Please read these Terms of Service ("Terms") carefully before using the CalenDash software, application, and accompanying scripts (collectively, the "Application" or "Software").

By installing, launching, downloading, or using CalenDash, you agree to be bound by these Terms. If you do not agree to these Terms, do not install or use the Application.

---

## 1. Description of the Application

CalenDash is an open-source, local-first academic planner, calendar, and task manager. It runs locally on your computer and displays your schedules, to-dos, notes, and classes. It can also integrate with third-party calendar providers (Google Calendar, Apple iCloud Calendar, Microsoft Outlook) and optional AI service providers (such as OpenAI or GitHub Models).

---

## 2. Local-First Architecture & Data Privacy

- **Zero Central Storage:** CalenDash has no central server, no remote database, and requires no user registration or CalenDash account.
- **Your Data Remains Yours:** All your planner data—including profile name, courses, events, tasks, notes, to-dos, and preferences—is stored locally on your device (in your browser's `localStorage` and local files within the application directory).
- **Local Relay Only:** A lightweight local proxy server runs on your machine (`localhost:5173`) exclusively while the application is running. It enables fetching calendar feeds (which external calendar services do not permit direct browser access to) and handles Google OAuth authentication on your machine.
- **Backups:** You are solely responsible for exporting and backing up your planner data using the **Settings → Your data** backup feature.

---

## 3. Third-Party Integrations & Services

### 3.1. Calendar Subscriptions (iCal / ICS)
- When you subscribe to a public or private iCal feed (from Google, Apple iCloud, Outlook, school portals, or other services), your machine downloads the feed directly through your local proxy.
- **Confidentiality:** Private iCal URLs act as passwords to your calendar. You are responsible for keeping these URLs confidential and entering them only on your trusted device.
- Synced iCal subscriptions are read-only within CalenDash.

### 3.2. Two-Way Google Calendar Sync
- When you connect Google Calendar, authentication is performed via Google OAuth 2.0 with PKCE directly from your computer.
- Your OAuth authorization and tokens are saved strictly on your local machine (`.calendash/google-token.json`) and are never transmitted to any third party.
- Use of Google Calendar integration is subject to [Google's Terms of Service](https://policies.google.com/terms) and [Google's Privacy Policy](https://policies.google.com/privacy).

### 3.3. AI Assistant (Copilot)
- The AI Copilot is entirely optional and disabled until you provide an API key.
- **Your API Key:** If you configure an OpenAI API key or GitHub Models token, your key is stored locally in your browser's `localStorage`.
- **Data Transmission:** When you send a prompt to the AI Copilot, your prompt along with a snapshot of your relevant planner context (upcoming events, active tasks, to-dos, class schedule) is transmitted directly from your device to the designated AI provider (OpenAI or GitHub/Microsoft). No CalenDash intermediary server is involved.
- **Human-in-the-Loop Confirmation:** Copilot will **never** modify, create, complete, or delete your events, tasks, or to-dos without your explicit confirmation. You must review and click "Confirm" on any proposed changes.
- Use of AI features is governed by the respective terms of the AI provider you select (e.g., [OpenAI Terms of Use](https://openai.com/policies/terms-of-use/)).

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

For questions, bug reports, feature suggestions, or feedback regarding CalenDash or these Terms, please open an issue in the project's repository.
