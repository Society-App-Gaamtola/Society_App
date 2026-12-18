const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// react-native-maps has no web version. In the browser (npx expo start --web) it is left out, and EventMapCard shows
// only its "Open in Google Maps" button. Phone builds are not affected.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'react-native-maps') return { type: 'empty' };
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
