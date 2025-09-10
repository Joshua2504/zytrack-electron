/**
 * Development Update Server Configuration
 * 
 * This file configures auto-updates for development/testing purposes.
 * In production, you should use GitHub Releases or a dedicated update server.
 */

const { autoUpdater } = require('electron-updater');

class DevUpdateServer {
  constructor() {
    this.setupDevServer();
  }

  setupDevServer() {
    // For development, you can use a local HTTP server
    // or point to a test GitHub repository
    
    if (process.env.NODE_ENV === 'development') {
      // Disable auto-updater in development
      autoUpdater.autoDownload = false;
      autoUpdater.checkForUpdatesAndNotify = () => {
        console.log('⚠️ Auto-updater disabled in development mode');
        return Promise.resolve(null);
      };
    } else {
      // Production configuration
      autoUpdater.setFeedURL({
        provider: 'github',
        owner: 'dinnova',
        repo: 'zytrack-electron',
        private: false // Set to true if your repo is private
      });
    }
  }

  // Manual update check for testing
  async checkForUpdates() {
    if (process.env.NODE_ENV === 'development') {
      console.log('🧪 Simulating update check in development...');
      return { updateInfo: null };
    }
    
    try {
      const result = await autoUpdater.checkForUpdates();
      return result;
    } catch (error) {
      console.error('Update check failed:', error);
      throw error;
    }
  }
}

module.exports = DevUpdateServer;
