// Simple placeholder for tray icon - in a real app you'd have an actual icon file
// This creates a basic programmatic icon
export const createTrayIcon = () => {
  // load zytrack-tray-icon.png from assets
  const iconPath = path.join(__dirname, 'assets', 'zytrack-tray-icon.png');
  return nativeImage.createFromPath(iconPath);
};
