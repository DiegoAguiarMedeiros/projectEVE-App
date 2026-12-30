import { createNavigationContainerRef } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef<any>();

export function navigateToConflicts(): void {
  if (!navigationRef.isReady()) return;
  const current = navigationRef.getCurrentRoute()?.name;
  if (current === 'SyncConflicts') return;
  try {
    navigationRef.navigate('SyncConflicts');
  } catch {
    // Route might not be mounted during auth/onboarding
  }
}
