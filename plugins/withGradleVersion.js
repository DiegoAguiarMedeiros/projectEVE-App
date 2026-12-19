const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

/**
 * Updates android/gradle/wrapper/gradle-wrapper.properties during `expo prebuild`
 * so EAS Build uses a patched Gradle version (e.g. 8.14.9 for GHSA-586q-8676-p43g).
 */
module.exports = function withGradleVersion(config, gradleVersion = '8.14.9') {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const wrapperPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'gradle',
        'wrapper',
        'gradle-wrapper.properties'
      );

      if (fs.existsSync(wrapperPath)) {
        const content = fs.readFileSync(wrapperPath, 'utf8');
        const updated = content.replace(
          /gradle-[0-9.]+-(bin|all)\.zip/g,
          `gradle-${gradleVersion}-$1.zip`
        );
        fs.writeFileSync(wrapperPath, updated, 'utf8');
      }

      return modConfig;
    },
  ]);
};
