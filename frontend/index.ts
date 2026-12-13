import { registerRootComponent } from 'expo';

const legacyExport = process.env.EXPO_PUBLIC_LEGACY_EXPORT === '1';
const App = legacyExport ? require('./src/legacy/LegacyExportApp').default : require('./App').default;
if (!legacyExport) require('./src/services/automaticBackup');

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
