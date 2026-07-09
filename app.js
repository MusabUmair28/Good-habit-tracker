import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyB1HcdAt4xgZfh17WD77-MjDT2XKZ6vUqc',
  authDomain: 'good-habit-tracker-59815.firebaseapp.com',
  projectId: 'good-habit-tracker-59815',
  storageBucket: 'good-habit-tracker-59815.firebasestorage.app',
  messagingSenderId: '165733866667',
  appId: '1:165733866667:web:6ecbce6e5cfff17103ebee',
  measurementId: 'G-W7X5LVYJY1'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

const state = {
  user: null,
  profile: null,
  habits: [],
  activeView: 'dashboard',
  theme: 'light',
  loading: true,
  authMode: 'login',
  modalMode: null,
  modalHabitId: null,
  selectedDateKey: getTodayKey()
};

const appRoot = document.getElementById('app');
const modal = document.getElementById('habitModal');
const modalTitle = document.getElementById('modalTitle');
const habitForm = document.getElementById('habitForm');
const habitIdInput = document.getElementById('habitIdInput');
const habitNameInput = document.getElementById('habitName');
const habitCategoryInput = document.getElementById('habitCategory');
const habitFrequencyInput = document.getElementById('habitFrequency');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelModalBtn = document.getElementById('cancelModalBtn');

function initializeTheme() {
  const savedTheme = localStorage.getItem('habit-theme');
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  state.theme = savedTheme || systemTheme;
  document.documentElement.classList.toggle('dark', state.theme === 'dark');
}

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('habit-theme', state.theme);
  document.documentElement.classList.toggle('dark', state.theme === 'dark');
  render();
}

function showMessage(message, tone = 'info') {
  const banner = document.getElementById('statusBanner');
  if (!banner) return;
  const toneClasses = {
    info: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300',
    error: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
  };
  banner.className = `rounded-2xl border px-4 py-3 text-sm ${toneClasses[tone] || toneClasses.info}`;
  banner.textContent = message;
}

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateKey(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function getTodayKey() {
  return formatDateKey(new Date());
}

function daysBetween(start, end) {
  const startDate = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const endDate = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const diffTime = endDate - startDate;
  return Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));
}

function calculateCurrentStreak(habit) {
  const completedDates = Object.keys(habit.completed_dates || {}).filter((key) => habit.completed_dates[key]);
  if (!completedDates.length) return 0;

  const sortedDates = completedDates.slice().sort();
  const latestDate = parseDateKey(sortedDates[sortedDates.length - 1]);
  let streak = 1;
  let cursor = new Date(latestDate);

  while (true) {
    cursor.setDate(cursor.getDate() - 1);
    const key = formatDateKey(cursor);
    if (habit.completed_dates[key]) {
      streak += 1;
    } else {
      break;
    }
  }

  return streak;
}

function calculateBestStreak(habit) {
  const completedDates = Object.keys(habit.completed_dates || {}).filter((key) => habit.completed_dates[key]);
  if (!completedDates.length) return 0;

  const sortedDates = completedDates.slice().sort((a, b) => new Date(a) - new Date(b));
  let best = 1;
  let current = 1;

  for (let index = 1; index < sortedDates.length; index += 1) {
    const currentDate = parseDateKey(sortedDates[index]);
    const previousDate = parseDateKey(sortedDates[index - 1]);
    const diff = daysBetween(previousDate, currentDate);

    if (diff === 1) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 1;
    }
  }

  return best;
}

function calculateCompletionRate(habit) {
  const createdAt = habit.created_at ? new Date(habit.created_at) : new Date();
  const today = new Date();
  const totalDays = Math.max(1, daysBetween(createdAt, today) + 1);
  const completedDays = Object.keys(habit.completed_dates || {}).filter((key) => habit.completed_dates[key]).length;
  return Math.round((completedDays / totalDays) * 100);
}

function getHabitCompletionCount(dateKey) {
  return state.habits.reduce((total, habit) => (habit.completed_dates?.[dateKey] ? total + 1 : total), 0);
}

function getRecentDateKeys(days = 7) {
  const keys = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(now);
    date.setDate(now.getDate() - i);
    keys.push(formatDateKey(date));
  }
  return keys;
}

function getSelectedDateLabel(dateKey) {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString('default', { weekday: 'long', month: 'short', day: 'numeric' });
}

function getAdjacentDate(dateKey, direction) {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + direction);
  return formatDateKey(date);
}

function getHabitsForDate(dateKey) {
  return state.habits.map((habit) => ({
    ...habit,
    completed: Boolean(habit.completed_dates?.[dateKey])
  }));
}

function openModal(habit = null) {
  state.modalMode = habit ? 'edit' : 'create';
  state.modalHabitId = habit?.id || null;
  modalTitle.textContent = habit ? 'Edit habit' : 'Add habit';
  habitIdInput.value = habit?.id || '';
  habitNameInput.value = habit?.name || '';
  habitCategoryInput.value = habit?.category || '';
  habitFrequencyInput.value = habit?.frequency || 'daily';
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  habitNameInput.focus();
}

function closeModal() {
  state.modalMode = null;
  state.modalHabitId = null;
  habitForm.reset();
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function handleHabitSubmit(event) {
  event.preventDefault();
  const name = habitNameInput.value.trim();
  const category = habitCategoryInput.value.trim();
  const frequency = habitFrequencyInput.value;

  if (!name || !category) {
    showMessage('Please enter a habit name and category.', 'error');
    return;
  }

  const userId = state.user?.uid;
  if (!userId) return;

  const payload = {
    name,
    category,
    frequency,
    created_at: new Date().toISOString(),
    completed_dates: {}
  };

  try {
    if (state.modalMode === 'edit' && state.modalHabitId) {
      const habitRef = doc(db, 'users', userId, 'habits', state.modalHabitId);
      await updateDoc(habitRef, { name, category, frequency });
      showMessage('Habit updated successfully.', 'success');
    } else {
      const habitsCol = collection(db, 'users', userId, 'habits');
      await addDoc(habitsCol, payload);
      showMessage('Habit created successfully.', 'success');
    }
    closeModal();
  } catch (error) {
    console.error(error);
    showMessage('Unable to save the habit right now.', 'error');
  }
}

async function deleteHabit(habitId) {
  const confirmed = window.confirm('Delete this habit?');
  if (!confirmed) return;

  try {
    const habitRef = doc(db, 'users', state.user.uid, 'habits', habitId);
    await deleteDoc(habitRef);
    showMessage('Habit deleted.', 'success');
  } catch (error) {
    console.error(error);
    showMessage('Could not delete the habit.', 'error');
  }
}

async function toggleHabitCompletion(habit) {
  const todayKey = getTodayKey();
  const habitRef = doc(db, 'users', state.user.uid, 'habits', habit.id);
  const updatedMap = { ...(habit.completed_dates || {}) };
  updatedMap[todayKey] = !Boolean(updatedMap[todayKey]);

  const optimisticHabit = { ...habit, completed_dates: updatedMap };
  state.habits = state.habits.map((entry) => (entry.id === habit.id ? optimisticHabit : entry));
  render();

  try {
    await setDoc(habitRef, { completed_dates: updatedMap }, { merge: true });
  } catch (error) {
    console.error(error);
    showMessage('Sync failed. Your change was not saved.', 'error');
  }
}

async function saveAgeGroup(ageGroup) {
  if (!state.user?.uid) return;
  const userRef = doc(db, 'users', state.user.uid);
  try {
    const profilePayload = {
      username: state.profile?.username || state.user.displayName || 'Friend',
      age_group: ageGroup,
      join_date: new Date().toISOString()
    };

    await setDoc(userRef, profilePayload, { merge: true });
    state.profile = profilePayload;
    state.activeView = 'dashboard';
    showMessage('Great! Add your custom habits to start tracking.', 'success');
    render();
  } catch (error) {
    console.error(error);
    showMessage('Unable to save your age group at the moment.', 'error');
  }
}

async function signInWithEmail(event) {
  event.preventDefault();
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
    showMessage('Signed in successfully.', 'success');
  } catch (error) {
    console.error(error);
    showMessage(error.message || 'Unable to sign in.', 'error');
  }
}

async function signUpWithEmail(event) {
  event.preventDefault();
  const username = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value;
  const password = document.getElementById('signupPassword').value;

  if (!username) {
    showMessage('Please enter a username.', 'error');
    return;
  }

  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    const userRef = doc(db, 'users', credential.user.uid);
    await setDoc(userRef, {
      username,
      age_group: null,
      join_date: new Date().toISOString()
    });
    showMessage('Account created. Please choose your age group.', 'success');
  } catch (error) {
    console.error(error);
    showMessage(error.message || 'Unable to create account.', 'error');
  }
}

async function signInWithGoogle() {
  try {
    await signInWithPopup(auth, googleProvider);
    showMessage('Signed in with Google.', 'success');
  } catch (error) {
    console.error(error);
    if (error?.code === 'auth/popup-blocked') {
      showMessage('Popup blocked. Allow popups or try again in a different browser.', 'error');
      try {
        await signInWithRedirect(auth, googleProvider);
      } catch (redirectError) {
        console.error(redirectError);
      }
      return;
    }
    if (error?.code === 'auth/cancelled-popup-request') {
      return;
    }
    if (error?.code === 'auth/unauthorized-domain' || /not authorized for OAuth operations/i.test(error?.message || '')) {
      showMessage('Add 127.0.0.1 to Firebase Authorized Domains and refresh the page.', 'error');
      return;
    }
    showMessage(error.message || 'Google sign-in was cancelled or failed.', 'error');
  }
}

async function signUserOut() {
  try {
    await signOut(auth);
    state.habits = [];
    state.profile = null;
    state.activeView = 'dashboard';
    render();
  } catch (error) {
    console.error(error);
    showMessage('Failed to sign out.', 'error');
  }
}

function attachAuthEvents() {
  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const googleBtn = document.getElementById('googleButton');
  const loginTab = document.getElementById('loginTab');
  const signupTab = document.getElementById('signupTab');

  if (loginForm) {
    loginForm.addEventListener('submit', signInWithEmail);
  }
  if (signupForm) {
    signupForm.addEventListener('submit', signUpWithEmail);
  }
  if (googleBtn) {
    googleBtn.addEventListener('click', signInWithGoogle);
  }
  if (loginTab) {
    loginTab.addEventListener('click', () => {
      state.authMode = 'login';
      render();
    });
  }
  if (signupTab) {
    signupTab.addEventListener('click', () => {
      state.authMode = 'signup';
      render();
    });
  }
}

function bindGlobalEvents() {
  closeModalBtn.addEventListener('click', closeModal);
  cancelModalBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });
  habitForm.addEventListener('submit', handleHabitSubmit);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeModal();
  });
}

function renderAuthView() {
  const isLogin = state.authMode === 'login';
  appRoot.innerHTML = `
    <div class="mx-auto flex min-h-screen max-w-6xl flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
      <div class="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        <div class="space-y-6">
          <div class="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
            ✦ Habit Tracker
          </div>
          <div class="space-y-3">
            <h1 class="text-4xl font-semibold tracking-tight sm:text-5xl">Build steady habits with calm, focused momentum.</h1>
            <p class="max-w-2xl text-lg text-slate-600 dark:text-slate-300">Track your daily routine, stay accountable, and see your progress come alive with beautiful analytics.</p>
          </div>
          <div class="grid gap-4 sm:grid-cols-3">
            <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p class="text-2xl font-semibold">100%</p>
              <p class="text-sm text-slate-500 dark:text-slate-400">Custom focus</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p class="text-2xl font-semibold">Streaks</p>
              <p class="text-sm text-slate-500 dark:text-slate-400">Daily momentum</p>
            </div>
            <div class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <p class="text-2xl font-semibold">Live sync</p>
              <p class="text-sm text-slate-500 dark:text-slate-400">Firebase backed</p>
            </div>
          </div>
        </div>

        <div class="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
          <div class="mb-6 flex gap-2 rounded-full bg-slate-100 p-1 dark:bg-slate-800">
            <button id="loginTab" class="flex-1 rounded-full px-3 py-2 text-sm font-medium ${isLogin ? 'bg-white text-slate-900 shadow dark:bg-slate-700 dark:text-white' : 'text-slate-500 dark:text-slate-400'}" type="button">Login</button>
            <button id="signupTab" class="flex-1 rounded-full px-3 py-2 text-sm font-medium ${isLogin ? 'text-slate-500 dark:text-slate-400' : 'bg-white text-slate-900 shadow dark:bg-slate-700 dark:text-white'}" type="button">Sign up</button>
          </div>

          <div id="statusBanner" class="mb-4 hidden rounded-2xl border px-4 py-3 text-sm"></div>

          ${isLogin ? `
            <form id="loginForm" class="space-y-4">
              <div>
                <label class="mb-1 block text-sm font-medium" for="email">Email</label>
                <input id="email" class="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 outline-none focus:border-emerald-500 dark:border-slate-700" type="email" required />
              </div>
              <div>
                <label class="mb-1 block text-sm font-medium" for="password">Password</label>
                <input id="password" class="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 outline-none focus:border-emerald-500 dark:border-slate-700" type="password" required />
              </div>
              <button class="w-full rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white transition hover:bg-emerald-700" type="submit">Login</button>
            </form>
          ` : `
            <form id="signupForm" class="space-y-4">
              <div>
                <label class="mb-1 block text-sm font-medium" for="signupName">Name</label>
                <input id="signupName" class="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 outline-none focus:border-emerald-500 dark:border-slate-700" type="text" required />
              </div>
              <div>
                <label class="mb-1 block text-sm font-medium" for="signupEmail">Email</label>
                <input id="signupEmail" class="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 outline-none focus:border-emerald-500 dark:border-slate-700" type="email" required />
              </div>
              <div>
                <label class="mb-1 block text-sm font-medium" for="signupPassword">Password</label>
                <input id="signupPassword" class="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 outline-none focus:border-emerald-500 dark:border-slate-700" type="password" required />
              </div>
              <button class="w-full rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white transition hover:bg-emerald-700" type="submit">Create account</button>
            </form>
          `}

          <div class="my-5 flex items-center gap-3">
            <div class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></div>
            <span class="text-sm text-slate-500 dark:text-slate-400">or continue with</span>
            <div class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></div>
          </div>

          <button id="googleButton" class="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-3 text-sm font-medium transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800" type="button">
            <span>G</span> Google
          </button>
        </div>
      </div>
    </div>
  `;
  attachAuthEvents();
}

function renderOnboarding() {
  appRoot.innerHTML = `
    <div class="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
      <div class="rounded-3xl border border-slate-200 bg-white p-8 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div class="mb-6">
          <p class="mb-2 text-sm font-semibold uppercase tracking-[0.24em] text-emerald-600">Onboarding</p>
          <h2 class="text-3xl font-semibold">Choose your age group</h2>
          <p class="mt-2 max-w-2xl text-slate-600 dark:text-slate-300">Choose your age group, then add only the custom habits you want to track.</p>
        </div>
        <div class="grid gap-4 md:grid-cols-3">
          ${[
            ['under-16', 'Under 16', 'Routine, health, and learning'],
            ['16-21', '16 - 21', 'Discipline, mental health, and skill building'],
            ['22+', '22+', 'Career, finance, consistency, and wellness']
          ].map(([value, title, description]) => `
            <button data-age-group="${value}" class="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left transition hover:border-emerald-500 hover:bg-emerald-50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40" type="button">
              <h3 class="font-semibold">${title}</h3>
              <p class="mt-2 text-sm text-slate-600 dark:text-slate-300">${description}</p>
            </button>
          `).join('')}
        </div>
        <div id="statusBanner" class="mt-6 rounded-2xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-700"></div>
      </div>
    </div>
  `;

  appRoot.querySelectorAll('[data-age-group]').forEach((button) => {
    button.addEventListener('click', () => saveAgeGroup(button.getAttribute('data-age-group')));
  });
}

function renderDashboard() {
  const completionTotal = state.habits.reduce((total, habit) => total + calculateCompletionRate(habit), 0);
  const averageCompletion = state.habits.length ? Math.round(completionTotal / state.habits.length) : 0;
  const todayKey = getTodayKey();

  appRoot.innerHTML = `
    <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header class="mb-6 flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Dashboard</p>
          <h2 class="text-2xl font-semibold">Welcome back, ${state.profile?.username || 'friend'}.</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400">Consistency beats intensity. Keep your streak alive today.</p>
        </div>
        <div class="flex items-center gap-3">
          <button id="themeToggle" class="rounded-full border border-slate-300 px-3 py-2 text-sm font-medium transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" type="button">${state.theme === 'dark' ? '☀️ Light' : '🌙 Dark'}</button>
          <button id="analyticsViewBtn" class="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900" type="button">View Analytics</button>
          <button id="logoutButton" class="rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" type="button">Log out</button>
        </div>
      </header>

      <div id="statusBanner" class="mb-5 rounded-2xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-700"></div>

      <div class="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <section class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div class="mb-4 flex items-center justify-between">
            <div>
              <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Today</p>
              <h3 class="text-xl font-semibold">Daily habits</h3>
            </div>
            <button id="addHabitBtn" class="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700" type="button">+ Add Custom Habit</button>
          </div>
          <div class="space-y-3">
            ${state.habits.length ? state.habits.map((habit) => {
              const checked = Boolean(habit.completed_dates?.[todayKey]);
              const streak = calculateCurrentStreak(habit);
              const rate = calculateCompletionRate(habit);
              return `
                <article class="habit-card-enter habit-item rounded-2xl border border-slate-200 p-4 transition ${checked ? 'is-checked' : ''} dark:border-slate-800">
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex items-start gap-3">
                      <button class="habit-check flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${checked ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-950'}" data-habit-id="${habit.id}" data-habit-checked="${checked}" type="button">✓</button>
                      <div>
                        <div class="flex flex-wrap items-center gap-2">
                          <h4 class="font-semibold">${habit.name}</h4>
                          <span class="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">${habit.category}</span>
                        </div>
                        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">${habit.frequency} • Streak ${streak} • ${rate}% complete</p>
                      </div>
                    </div>
                    <div class="flex gap-2">
                      <button class="edit-habit rounded-full border border-slate-300 px-3 py-1 text-sm transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" data-edit-habit-id="${habit.id}" type="button">Edit</button>
                      <button class="delete-habit rounded-full border border-rose-200 px-3 py-1 text-sm text-rose-600 transition hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/50" data-delete-habit-id="${habit.id}" type="button">Delete</button>
                    </div>
                  </div>
                </article>
              `;
            }).join('') : '<div class="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">No habits yet. Add your first custom habit to get started.</div>'}
          </div>
        </section>

        <aside class="space-y-5">
          <div class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Progress</p>
            <h3 class="mt-2 text-xl font-semibold">Your weekly outlook</h3>
            <div class="mt-4 space-y-3">
              <div>
                <div class="mb-2 flex items-center justify-between text-sm">
                  <span>Average completion</span>
                  <span class="font-semibold">${averageCompletion}%</span>
                </div>
                <div class="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                  <div class="h-2 rounded-full bg-emerald-500" style="width: ${averageCompletion}%;"></div>
                </div>
              </div>
              <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <p class="text-sm text-slate-500 dark:text-slate-400">Today's completion</p>
                <p class="mt-1 text-2xl font-semibold">${state.habits.filter((habit) => habit.completed_dates?.[todayKey]).length}/${state.habits.length}</p>
              </div>
            </div>
          </div>

          <div class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Tip</p>
            <p class="mt-2 text-sm text-slate-600 dark:text-slate-300">Small wins compound. Check off one habit now and build the chain.</p>
          </div>
        </aside>
      </div>
    </div>
  `;

  appRoot.querySelector('#themeToggle').addEventListener('click', toggleTheme);
  appRoot.querySelector('#analyticsViewBtn').addEventListener('click', () => {
    state.activeView = 'analytics';
    render();
  });
  appRoot.querySelector('#logoutButton').addEventListener('click', signUserOut);
  appRoot.querySelector('#addHabitBtn').addEventListener('click', () => openModal());
  appRoot.querySelectorAll('.habit-check').forEach((button) => {
    button.addEventListener('click', () => {
      const habit = state.habits.find((entry) => entry.id === button.getAttribute('data-habit-id'));
      if (habit) toggleHabitCompletion(habit);
    });
  });
  appRoot.querySelectorAll('.edit-habit').forEach((button) => {
    button.addEventListener('click', () => {
      const habit = state.habits.find((entry) => entry.id === button.getAttribute('data-edit-habit-id'));
      if (habit) openModal(habit);
    });
  });
  appRoot.querySelectorAll('.delete-habit').forEach((button) => {
    button.addEventListener('click', () => {
      const habitId = button.getAttribute('data-delete-habit-id');
      deleteHabit(habitId);
    });
  });
}

function renderAnalytics() {
  const selectedHabits = getHabitsForDate(state.selectedDateKey);
  const bestStreak = state.habits.reduce((max, habit) => Math.max(max, calculateBestStreak(habit)), 0);
  const currentStreak = state.habits.reduce((max, habit) => Math.max(max, calculateCurrentStreak(habit)), 0);
  const completionRate = state.habits.length ? Math.round(state.habits.reduce((total, habit) => total + calculateCompletionRate(habit), 0) / state.habits.length) : 0;
  const todayKey = getTodayKey();
  const todayCompleted = state.habits.filter((habit) => habit.completed_dates?.[todayKey]).length;

  appRoot.innerHTML = `
    <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header class="mb-6 flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Analytics</p>
          <h2 class="text-2xl font-semibold">View one day at a time.</h2>
        </div>
        <div class="flex items-center gap-3">
          <button id="themeToggle" class="rounded-full border border-slate-300 px-3 py-2 text-sm font-medium transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" type="button">${state.theme === 'dark' ? '☀️ Light' : '🌙 Dark'}</button>
          <button id="dashboardViewBtn" class="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900" type="button">Back to Dashboard</button>
          <button id="logoutButton" class="rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800" type="button">Log out</button>
        </div>
      </header>

      <div id="statusBanner" class="mb-5 rounded-2xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-700"></div>

      <div class="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <section class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div class="mb-4 flex items-center justify-between gap-4">
            <div>
              <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Selected day</p>
              <h3 class="text-xl font-semibold">${getSelectedDateLabel(state.selectedDateKey)}</h3>
            </div>
            <div class="flex gap-2">
              <button id="previousDayBtn" class="rounded-full border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">Prev</button>
              <button id="nextDayBtn" class="rounded-full border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">Next</button>
            </div>
          </div>
          <div class="rounded-3xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
            <p class="text-sm font-medium text-slate-700 dark:text-slate-300">${selectedHabits.filter((habit) => habit.completed).length} / ${selectedHabits.length} habits complete</p>
            <div class="mt-4 space-y-3">
              ${selectedHabits.length ? selectedHabits.map((habit) => `
                <div class="flex items-center justify-between rounded-2xl border border-slate-200 px-3 py-3 dark:border-slate-800 ${habit.completed ? 'bg-[#E8F8F5]' : 'bg-white dark:bg-slate-900'}">
                  <span class="text-sm font-medium text-slate-700 dark:text-slate-200">${habit.name}</span>
                  <span class="text-sm font-semibold ${habit.completed ? 'text-green-600' : 'text-slate-500 dark:text-slate-400'}">${habit.completed ? 'Done' : 'Pending'}</span>
                </div>
              `).join('') : '<p class="text-sm text-slate-500 dark:text-slate-400">No habits found for this day. Add a habit or use the previous/next buttons to choose another day.</p>'}
            </div>
          </div>
        </section>

        <aside class="space-y-5">
          <div class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Insights</p>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <p class="text-sm text-slate-500 dark:text-slate-400">Current streak</p>
                <p class="mt-1 text-2xl font-semibold">${currentStreak} days</p>
              </div>
              <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <p class="text-sm text-slate-500 dark:text-slate-400">Best streak</p>
                <p class="mt-1 text-2xl font-semibold">${bestStreak} days</p>
              </div>
              <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <p class="text-sm text-slate-500 dark:text-slate-400">Completion rate</p>
                <p class="mt-1 text-2xl font-semibold">${completionRate}%</p>
              </div>
              <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <p class="text-sm text-slate-500 dark:text-slate-400">Habits done today</p>
                <p class="mt-1 text-2xl font-semibold">${todayCompleted}/${state.habits.length}</p>
              </div>
            </div>
          </div>
          <div class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Habit snapshot</p>
            <div class="mt-3 space-y-3">
              ${state.habits.length ? state.habits.map((habit) => `
                <div class="flex items-center justify-between rounded-2xl border border-slate-200 px-3 py-2 dark:border-slate-800">
                  <span class="font-medium">${habit.name}</span>
                  <span class="text-sm text-slate-500 dark:text-slate-400">${calculateCurrentStreak(habit)} day streak</span>
                </div>
              `).join('') : '<p class="text-sm text-slate-500 dark:text-slate-400">Add a habit to unlock analytics.</p>'}
            </div>
          </div>
        </aside>
      </div>
    </div>
  `;

  appRoot.querySelector('#themeToggle').addEventListener('click', toggleTheme);
  appRoot.querySelector('#dashboardViewBtn').addEventListener('click', () => {
    state.activeView = 'dashboard';
    render();
  });
  appRoot.querySelector('#logoutButton').addEventListener('click', signUserOut);
  const previousBtn = appRoot.querySelector('#previousDayBtn');
  const nextBtn = appRoot.querySelector('#nextDayBtn');
  if (previousBtn) {
    previousBtn.addEventListener('click', () => {
      state.selectedDateKey = getAdjacentDate(state.selectedDateKey, -1);
      render();
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      state.selectedDateKey = getAdjacentDate(state.selectedDateKey, 1);
      render();
    });
  }
}

function render() {
  if (state.loading) {
    appRoot.innerHTML = `
      <div class="flex min-h-screen items-center justify-center px-4">
        <div class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p class="text-sm font-semibold uppercase tracking-[0.2em] text-emerald-600">Loading</p>
          <p class="mt-2 text-lg font-medium">Preparing your habit tracker…</p>
          ${state.loadError ? `<p class="mt-4 text-sm text-rose-600 dark:text-rose-300">${state.loadError}</p>` : ''}
        </div>
      </div>
    `;
    return;
  }

  if (state.loadError) {
    appRoot.innerHTML = `
      <div class="flex min-h-screen items-center justify-center px-4">
        <div class="rounded-2xl border border-rose-200 bg-rose-50 p-6 shadow-sm dark:border-rose-800 dark:bg-rose-950">
          <p class="text-sm font-semibold uppercase tracking-[0.2em] text-rose-700">Error</p>
          <p class="mt-2 text-lg font-medium">${state.loadError}</p>
          <p class="mt-4 text-sm text-slate-600 dark:text-slate-300">Refresh the page after fixing Firebase Authorization and Firestore rules.</p>
        </div>
      </div>
    `;
    return;
  }

  if (!state.user) {
    renderAuthView();
    return;
  }

  if (!state.profile?.age_group) {
    renderOnboarding();
    return;
  }

  if (state.activeView === 'analytics') {
    renderAnalytics();
  } else {
    renderDashboard();
  }
}

function listenForUserChanges() {
  onAuthStateChanged(auth, async (user) => {
    state.loading = true;
    state.user = user;
    state.profile = null;
    state.habits = [];
    render();

    if (!user) {
      state.loading = false;
      render();
      return;
    }

    const userRef = doc(db, 'users', user.uid);
    const habitsCol = collection(db, 'users', user.uid, 'habits');
    const habitsQuery = query(habitsCol, orderBy('created_at', 'asc'));

    try {
      const profileDoc = await getDoc(userRef);
      if (profileDoc.exists()) {
        state.profile = profileDoc.data();
      } else {
        await setDoc(userRef, {
          username: user.displayName || 'Friend',
          age_group: null,
          join_date: new Date().toISOString()
        });
        state.profile = { username: user.displayName || 'Friend', age_group: null, join_date: new Date().toISOString() };
      }

      onSnapshot(habitsQuery, (snapshot) => {
        state.habits = snapshot.docs.map((docSnapshot) => ({ id: docSnapshot.id, ...docSnapshot.data() }));
        state.loading = false;
        render();
      }, (snapshotError) => {
        console.error(snapshotError);
        state.loadError = 'Unable to load habits from Firestore. Check Firestore rules and database access.';
        state.loading = false;
        render();
      });
    } catch (error) {
      console.error(error);
      state.loadError = 'Firebase access is blocked. Add 127.0.0.1 to Authorized Domains and update Firestore permissions.';
      state.loading = false;
      render();
    }
  });
}

initializeTheme();
bindGlobalEvents();
listenForUserChanges();
render();
