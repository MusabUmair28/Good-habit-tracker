# Habit Tracker

A responsive habit tracker built with HTML, Tailwind CSS, vanilla JavaScript, and Firebase.

## Features
- Email/password and Google authentication
- Onboarding with age-based starter habits
- Daily habit checklist with optimistic UI updates
- Firestore persistence
- Analytics with streaks and completion rate insights
- Dark/light mode support

## Setup
1. Create a Firebase project at https://console.firebase.google.com/
2. Enable Authentication (Email/Password and Google)
3. Enable Firestore Database
4. Replace the placeholder values in [app.js](app.js) with your Firebase config
5. Serve the project locally, for example:
   - `python -m http.server 8000`
   - Open http://localhost:8000

## Firestore structure
- `users/{userId}`
- `users/{userId}/habits/{habitId}`
