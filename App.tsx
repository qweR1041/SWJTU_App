import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CampusProvider } from './src/context/CampusContext';
import { FirstLaunchDisclaimerModal } from './src/components/FirstLaunchDisclaimerModal';
import { GitHubUpdatePortal } from './src/components/GitHubUpdatePortal';
import { NewsSyncPortal } from './src/components/NewsSyncPortal';
import { AppNavigator } from './src/navigation/AppNavigator';

export default function App() {
  return (
    <SafeAreaProvider>
      <CampusProvider>
        <StatusBar style="dark" />
        <NewsSyncPortal />
        <AppNavigator />
        <FirstLaunchDisclaimerModal />
        <GitHubUpdatePortal />
      </CampusProvider>
    </SafeAreaProvider>
  );
}
