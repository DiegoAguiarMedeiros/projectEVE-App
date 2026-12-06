# AGENTS.md — projectEVE-App

Guidance for AI coding agents working in `projectEVE-App/` (mobile application).

## Tech Stack

- **Core:** Expo ~54, React Native 0.81, React 19.1, TypeScript 5.9
- **Navigation:** React Navigation 7 (`@react-navigation/native`, `native-stack`, `bottom-tabs`), `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler`
- **State & Data:** TanStack React Query 5, Zustand 5, Axios, AsyncStorage, Socket.IO Client 4
- **UI & i18n:** `@expo/vector-icons`, `react-native-svg`, `@react-native-community/datetimepicker`, `@react-native-community/slider`, `i18next` / `react-i18next` (`pt`, `en`, `es`)
- **Testing:** Jest 29 + `react-test-renderer` (custom test utils mapped to `@testing-library/react-native` in `src/test/test-utils`)

## Commands

```bash
npm start                  # Start Expo Metro bundler
npm run android            # Run on Android emulator/device
npm run android:device     # Run on connected Android device
npm run ios                # Run on iOS simulator
npm run web                # Run Expo web preview
npm run apk                # EAS preview Android build
npm run typecheck          # TypeScript check (tsc --noEmit)
npm run lint               # ESLint check
npm test                   # Run Jest tests
```

## Directory Structure (`src/`)

```text
src/
├── features/        # Feature modules (auth, budget, debts, envelopes, goals, incomes, profile, settings, transactions)
│   └── {feature}/   # api/, components/, screens/
├── shared/          # Cross-feature UI primitives (ui/)
├── navigation/      # RootNavigator.tsx and navigation stack/tab setup
├── screens/         # Top-level screen wrappers
├── components/      # Shared reusable React Native components
├── hooks/           # Shared custom hooks and real-time listeners
├── api/             # Axios client and API helpers
├── store/           # Zustand stores (persisted with AsyncStorage where needed)
├── locales/         # i18n translations (pt, en, es)
├── theme/           # Colors, typography, spacing tokens
├── types/           # Shared TypeScript types
├── utils/           # Formatting and helper utilities
└── test/            # Test utilities and mocks
```

## Conventions & Rules

- **Feature parity:** Keep business logic, API contracts, and real-time Socket.IO handling aligned with `projectEVE-backend` and `projectEVE-Web`.
- **Feature organization:** Place new feature code under `src/features/{feature}/` (`api`, `components`, `screens`).
- **Imports:** Always use the `src/` path alias (`tsconfig.json` has `"strict": true`).
- **Mobile UI:** Respect safe areas (`react-native-safe-area-context`), use theme tokens from `src/theme/`, and avoid web-only APIs/styles.
- **Translations:** Use `useTranslation()` and keep `pt`, `en`, and `es` locales in sync.
- **Verification:** Run `npm run typecheck`, `npm run lint`, and `npm test` after changes.
