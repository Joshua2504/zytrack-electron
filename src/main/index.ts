import { app, BrowserWindow, Tray, Menu, nativeImage, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
import * as path from 'path';
import { AuthService } from '../services/auth.service';
import { ScreenshotService } from '../services/screenshot.service';
import { UploadService } from '../services/upload.service';

export class MainApp {
  private tray: Tray | null = null;
  private mainWindow: BrowserWindow | null = null;
  private authService!: AuthService;
  private screenshotService!: ScreenshotService;
  private uploadService!: UploadService;
  private isTracking = false;
  private screenshotInterval: NodeJS.Timeout | null = null;
  private intervalSeconds = 30; // Default 30 seconds
  private ipcSetup = false;

  constructor() {
    console.log('🏗️ Initializing ZyTrack MainApp...');
    
    try {
      console.log('📋 Creating AuthService...');
      this.authService = new AuthService();
      console.log('✅ AuthService created');
      
      console.log('📸 Creating ScreenshotService...');
      this.screenshotService = new ScreenshotService();
      console.log('✅ ScreenshotService created');
      
      console.log('📤 Creating UploadService...');
      this.uploadService = new UploadService();
      console.log('✅ UploadService created');
      
    } catch (error) {
      console.error('❌ Error creating services:', error);
      // Continue anyway, we'll handle service errors individually
    }
    
    // Only setup the app if we're running in Electron
    if (typeof process !== 'undefined' && process.versions && process.versions.electron) {
      console.log('🚀 Running in Electron, setting up app...');
      this.setupApp();
      this.setupAutoUpdater();
    } else {
      console.log('⚠️ Not running in Electron environment');
    }
    
    console.log('✅ MainApp constructor completed');
  }

  private setupApp(): void {
    console.log('🔧 Setting up Electron app...');
    
    app.whenReady().then(() => {
      console.log('🚀 ZyTrack Electron app is ready!');
      console.log('Platform:', process.platform);
      console.log('App version:', app.getVersion());
      
      // Create main window first
      console.log('📱 Creating main window...');
      this.createMainWindow();
      
      // Try to create tray as secondary feature
      console.log('🖲️ Creating system tray...');
      try {
        this.createTray();
        console.log('✅ System tray created successfully');
      } catch (error) {
        console.error('❌ Failed to create tray:', error);
        console.log('⚠️ App will continue without system tray');
      }
      
      console.log('🔐 Checking authentication...');
      this.checkAuthAndPromptLogin();
      
      console.log('✅ App setup completed');
    }).catch(error => {
      console.error('❌ Error during app setup:', error);
    });

    app.on('window-all-closed', () => {
      console.log('🪟 All windows closed');
      // On macOS, keep app running even when all windows are closed
      if (process.platform !== 'darwin') {
        console.log('🚪 Quitting app');
        app.quit();
      }
    });

    app.on('activate', () => {
      console.log('🔄 App activated');
      if (BrowserWindow.getAllWindows().length === 0) {
        console.log('📱 No windows open, creating main window');
        this.createMainWindow();
      }
    });

    app.on('before-quit', () => {
      console.log('🛑 App is about to quit');
      this.stopTracking();
    });

    // Don't hide dock icon on macOS since we want visible UI
    console.log('✅ App event handlers set up');
  }

  private setupAutoUpdater(): void {
    autoUpdater.checkForUpdatesAndNotify();
    
    autoUpdater.on('update-available', () => {
      console.log('Update available');
    });

    autoUpdater.on('update-downloaded', () => {
      console.log('Update downloaded');
      autoUpdater.quitAndInstall();
    });
  }

  private createTray(): void {
    console.log('🖲️ Creating system tray...');
    
    try {
      // Create a simple tray icon - you can replace with actual icon file
      let icon: Electron.NativeImage;
      try {
        const iconPath = path.join(__dirname, '../../assets/tray-icon.png');
        console.log('Trying to load icon from:', iconPath);
        icon = nativeImage.createFromPath(iconPath);
        if (icon.isEmpty()) {
          throw new Error('Icon file not found or empty');
        }
        console.log('✅ Loaded icon from file');
      } catch (error) {
        console.log('📝 Using fallback programmatic icon');
        // Create a simple 16x16 black square icon
        const size = 16;
        const buffer = Buffer.alloc(size * size * 4);
        
        // Fill with black pixels
        for (let i = 0; i < buffer.length; i += 4) {
          buffer[i] = 0;     // R
          buffer[i + 1] = 0; // G  
          buffer[i + 2] = 0; // B
          buffer[i + 3] = 255; // Alpha
        }
        
        icon = nativeImage.createFromBuffer(buffer, { width: size, height: size });
        console.log('✅ Created fallback icon');
      }
      
      // On macOS, template images work better
      if (process.platform === 'darwin') {
        icon.setTemplateImage(true);
        console.log('🍎 Set as template image for macOS');
      }
      
      this.tray = new Tray(icon);
      console.log('✅ Tray created successfully');
      
      this.tray.setToolTip('ZyTrack - Click to open menu');
      
      // Add click handler for better visibility
      this.tray.on('click', () => {
        console.log('🖱️ Tray icon clicked');
        this.tray?.popUpContextMenu();
      });
      
      this.tray.on('right-click', () => {
        console.log('🖱️ Tray icon right-clicked');
        this.tray?.popUpContextMenu();
      });
      
      this.updateTrayMenu();
      console.log('✅ Tray setup completed - should be visible in system tray');
      
    } catch (error) {
      console.error('❌ Failed to create tray:', error);
      throw error;
    }
  }

  private showTrayFailureWindow(): void {
    console.log('Showing tray failure notification window');
    
    const window = new BrowserWindow({
      width: 400,
      height: 200,
      title: 'ZyTrack Running',
      resizable: false,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head><title>ZyTrack</title></head>
      <body style="font-family: system-ui; padding: 20px; text-align: center;">
        <h2>🎯 ZyTrack is Running!</h2>
        <p>The app is running in the background.</p>
        <p><strong>Look for the ZyTrack icon in your system tray/menu bar.</strong></p>
        <p>Right-click the tray icon to access controls.</p>
        <button onclick="window.close()" style="padding: 10px 20px; margin-top: 20px;">Close This Window</button>
      </body>
      </html>
    `;

    window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    
    // Auto-close after 5 seconds
    setTimeout(() => {
      if (!window.isDestroyed()) {
        window.close();
      }
    }, 5000);
  }

  private showDebugWindow(): void {
    const debugWindow = new BrowserWindow({
      width: 600,
      height: 400,
      title: 'ZyTrack Debug Info',
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    const debugInfo = {
      platform: process.platform,
      isAuthenticated: this.authService.isAuthenticated(),
      isTracking: this.isTracking,
      intervalSeconds: this.intervalSeconds,
      nodeEnv: process.env.NODE_ENV,
      apiBaseUrl: process.env.API_BASE_URL || 'not set'
    };

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>ZyTrack Debug</title>
        <style>
          body { font-family: monospace; padding: 20px; background: #1e1e1e; color: #fff; }
          .info { margin: 10px 0; padding: 10px; background: #2d2d2d; border-radius: 4px; }
          .status { color: #4ade80; }
          .error { color: #f87171; }
          button { padding: 8px 16px; margin: 5px; }
        </style>
      </head>
      <body>
        <h2>🎯 ZyTrack Debug Information</h2>
        <div class="info">
          <strong>Platform:</strong> ${debugInfo.platform}
        </div>
        <div class="info">
          <strong>Authentication:</strong> 
          <span class="${debugInfo.isAuthenticated ? 'status' : 'error'}">
            ${debugInfo.isAuthenticated ? '✅ Authenticated' : '❌ Not authenticated'}
          </span>
        </div>
        <div class="info">
          <strong>Tracking Status:</strong>
          <span class="${debugInfo.isTracking ? 'status' : 'error'}">
            ${debugInfo.isTracking ? '🟢 Active' : '🔴 Inactive'}
          </span>
        </div>
        <div class="info">
          <strong>Screenshot Interval:</strong> ${debugInfo.intervalSeconds} seconds
        </div>
        <div class="info">
          <strong>Environment:</strong> ${debugInfo.nodeEnv}
        </div>
        <div class="info">
          <strong>API Base URL:</strong> ${debugInfo.apiBaseUrl}
        </div>
        <div class="info">
          <strong>Tray Status:</strong> ${this.tray ? '✅ Active' : '❌ Failed'}
        </div>
        
        <h3>Quick Actions:</h3>
        <button onclick="testScreenshot()">Test Screenshot</button>
        <button onclick="showLogin()">Show Login</button>
        <button onclick="window.close()">Close</button>
        
        <script>
          const { ipcRenderer } = require('electron');
          
          function testScreenshot() {
            ipcRenderer.invoke('test-screenshot');
          }
          
          function showLogin() {
            ipcRenderer.invoke('show-login');
          }
        </script>
      </body>
      </html>
    `;

    debugWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  }

  private createMainWindow(): void {
    console.log('🪟 Creating main application window...');
    
    // Close existing main window if it exists
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      console.log('Closing existing main window');
      this.mainWindow.close();
    }

    try {
      this.mainWindow = new BrowserWindow({
        width: 500,
        height: 650,
        title: 'ZyTrack - Screenshot Tracker',
        icon: process.platform === 'win32' ? path.join(__dirname, '../../assets/icon.ico') : undefined,
        webPreferences: {
          nodeIntegration: true,
          contextIsolation: false
        },
        show: true,
        center: true,
        resizable: false,
        titleBarStyle: 'hiddenInset'
      });

      console.log('✅ BrowserWindow created successfully');

      const mainHTML = this.createMainWindowHTML();
      console.log('📄 Loading HTML content...');
      
      this.mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(mainHTML)}`);
      
      // Add more event handlers for debugging
      this.mainWindow.once('ready-to-show', () => {
        console.log('✅ Main window ready to show');
        this.mainWindow?.show();
        this.mainWindow?.focus();
      });

      this.mainWindow.webContents.on('did-finish-load', () => {
        console.log('✅ Main window content loaded');
      });

      this.mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
        console.error('❌ Main window failed to load:', errorCode, errorDescription);
      });

      this.mainWindow.on('closed', () => {
        console.log('🪟 Main window closed');
      });

      this.mainWindow.on('show', () => {
        console.log('👁️ Main window shown');
      });

      // Set up IPC for main window (only set up once)
      if (!this.ipcSetup) {
        console.log('⚙️ Setting up IPC handlers...');
        this.setupMainWindowIPC();
        this.ipcSetup = true;
        console.log('✅ IPC handlers set up');
      }

      console.log('✅ Main window creation completed');
      
    } catch (error) {
      console.error('❌ Error creating main window:', error);
    }
  }

  private createMainWindowHTML(): string {
    const isAuth = this.authService?.isAuthenticated() || false;
    const status = this.isTracking ? 'tracking' : 'ready';
    
    return `<!DOCTYPE html>
<html>
<head>
  <title>ZyTrack</title>
  <meta charset="utf-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #1a1a1a; color: #fff; height: 100vh; overflow: hidden;
    }
    .app { display: flex; flex-direction: column; height: 100vh; }
    .header {
      background: #2d2d30; padding: 16px 24px; border-bottom: 1px solid #404040;
      display: flex; justify-content: space-between; align-items: center;
    }
    .logo { font-size: 18px; font-weight: 600; }
    .status { 
      display: flex; align-items: center; gap: 8px; font-size: 14px;
      padding: 4px 12px; border-radius: 20px; background: rgba(255,255,255,0.1);
    }
    .main { flex: 1; display: flex; justify-content: center; align-items: center; }
    .card {
      background: #2d2d30; border: 1px solid #404040; border-radius: 12px;
      padding: 32px; max-width: 400px; width: 100%;
    }
    .form-group { margin-bottom: 20px; }
    .form-group label { display: block; margin-bottom: 6px; font-size: 14px; color: #ccc; }
    .form-group input {
      width: 100%; padding: 12px; border: 1px solid #555; border-radius: 6px;
      background: #1a1a1a; color: #fff; font-size: 14px;
    }
    .form-group input:focus { outline: none; border-color: #007acc; }
    .btn {
      padding: 10px 20px; border: none; border-radius: 6px; cursor: pointer;
      font-size: 14px; font-weight: 500; transition: all 0.2s;
    }
    .btn-primary { background: #007acc; color: #fff; }
    .btn-primary:hover { background: #005a9e; }
    .btn-success { background: #28a745; color: #fff; }
    .btn-success:hover { background: #1e7e34; }
    .btn-warning { background: #ffc107; color: #000; }
    .btn-warning:hover { background: #e0a800; }
    .btn-danger { background: #dc3545; color: #fff; }
    .btn-danger:hover { background: #c82333; }
    .btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .controls { text-align: center; }
    .controls h2 { margin-bottom: 24px; font-size: 20px; }
    .button-group { display: flex; gap: 12px; justify-content: center; margin: 20px 0; }
    .settings { margin-top: 24px; padding-top: 24px; border-top: 1px solid #404040; }
    .settings h3 { margin-bottom: 16px; font-size: 16px; }
    .interval-group { display: flex; gap: 8px; justify-content: center; }
    .interval-group .btn { padding: 6px 12px; font-size: 12px; }
    .error { color: #ff6b6b; margin-top: 8px; font-size: 13px; }
    .info { display: flex; justify-content: space-between; margin: 16px 0; font-size: 14px; color: #ccc; }
  </style>
</head>
<body>
  <div class="app">
    <header class="header">
      <div class="logo">🎯 ZyTrack</div>
      <div class="status" id="status">
        <span id="statusIcon">${status === 'tracking' ? '🟢' : '🟡'}</span>
        <span id="statusText">${isAuth ? (status === 'tracking' ? 'Tracking' : 'Ready') : 'Login Required'}</span>
      </div>
    </header>
    
    <main class="main">
      <div class="card">
        ${isAuth ? `
          <div class="controls">
            <h2>Screenshot Tracking</h2>
            <div class="info">
              <span>Interval: <strong id="intervalText">${this.intervalSeconds}s</strong></span>
              <span>Status: <strong id="trackingText">${status === 'tracking' ? 'Active' : 'Stopped'}</strong></span>
            </div>
            <div class="button-group">
              <button class="btn btn-success" id="startBtn" onclick="toggleTracking()" ${this.isTracking ? 'style="display:none"' : ''}>
                ▶️ Start
              </button>
              <button class="btn btn-warning" id="pauseBtn" onclick="toggleTracking()" ${!this.isTracking ? 'style="display:none"' : ''}>
                ⏸️ Pause
              </button>
              <button class="btn btn-danger" onclick="stopTracking()">⏹️ Stop</button>
            </div>
            <div class="settings">
              <h3>Settings</h3>
              <div class="interval-group">
                <button class="btn ${this.intervalSeconds === 10 ? 'btn-primary' : ''}" onclick="setInterval(10)">10s</button>
                <button class="btn ${this.intervalSeconds === 30 ? 'btn-primary' : ''}" onclick="setInterval(30)">30s</button>
                <button class="btn ${this.intervalSeconds === 60 ? 'btn-primary' : ''}" onclick="setInterval(60)">1m</button>
                <button class="btn ${this.intervalSeconds === 300 ? 'btn-primary' : ''}" onclick="setInterval(300)">5m</button>
              </div>
            </div>
            <div style="text-align: center; margin-top: 24px;">
              <button class="btn btn-danger" onclick="logout()">Logout</button>
            </div>
          </div>
        ` : `
          <div class="controls">
            <h2>Login to ZyTrack</h2>
            <div class="form-group">
              <label for="email">Email</label>
              <input type="email" id="email" placeholder="demo@zytrack.com" value="demo@zytrack.com">
            </div>
            <div class="form-group">
              <label for="password">Password</label>
              <input type="password" id="password" placeholder="demo123" value="demo123">
            </div>
            <button class="btn btn-primary" onclick="login()" style="width: 100%;">Login</button>
            <div id="loginError" class="error"></div>
          </div>
        `}
      </div>
    </main>
  </div>

  <script>
    const { ipcRenderer } = require('electron');

    async function login() {
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const errorDiv = document.getElementById('loginError');
      
      if (!email || !password) {
        errorDiv.textContent = 'Please enter email and password';
        return;
      }

      try {
        const result = await ipcRenderer.invoke('login', { email, password });
        if (result.success) location.reload();
        else errorDiv.textContent = result.error || 'Login failed';
      } catch (error) {
        errorDiv.textContent = 'Network error';
      }
    }

    async function toggleTracking() {
      const startBtn = document.getElementById('startBtn');
      const pauseBtn = document.getElementById('pauseBtn');
      
      if (startBtn.style.display !== 'none') {
        await ipcRenderer.invoke('start-tracking');
        startBtn.style.display = 'none';
        pauseBtn.style.display = 'inline-block';
      } else {
        await ipcRenderer.invoke('pause-tracking');
        startBtn.style.display = 'inline-block';
        pauseBtn.style.display = 'none';
      }
      updateStatus();
    }

    async function stopTracking() {
      await ipcRenderer.invoke('stop-tracking');
      document.getElementById('startBtn').style.display = 'inline-block';
      document.getElementById('pauseBtn').style.display = 'none';
      updateStatus();
    }

    async function setInterval(seconds) {
      await ipcRenderer.invoke('set-interval', seconds);
      document.getElementById('intervalText').textContent = seconds + 's';
      document.querySelectorAll('.interval-group .btn').forEach(btn => btn.className = 'btn');
      event.target.className = 'btn btn-primary';
    }

    async function logout() {
      await ipcRenderer.invoke('logout');
      location.reload();
    }

    async function updateStatus() {
      try {
        const status = await ipcRenderer.invoke('get-status');
        const statusIcon = document.getElementById('statusIcon');
        const statusText = document.getElementById('statusText');
        const trackingText = document.getElementById('trackingText');
        
        if (statusIcon && statusText) {
          statusIcon.textContent = status.isTracking ? '🟢' : '🟡';
          statusText.textContent = status.isTracking ? 'Tracking' : 'Ready';
        }
        if (trackingText) {
          trackingText.textContent = status.isTracking ? 'Active' : 'Stopped';
        }
      } catch (error) {
        console.error('Status update failed:', error);
      }
    }

    // Handle Enter key
    document.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && document.getElementById('password')) login();
    });

    // Update status every 2 seconds
    setInterval(updateStatus, 2000);
  </script>
</body>
</html>`;
  }

  private setupMainWindowIPC(): void {
    const { ipcMain } = require('electron');

    // Login handler (existing one)
    ipcMain.handle('login', async (event: any, credentials: any) => {
      try {
        const result = await this.authService.login(credentials.email, credentials.password);
        if (result.success) {
          this.updateTrayMenu();
          // Refresh main window after login
          if (this.mainWindow && !this.mainWindow.isDestroyed()) {
            const mainHTML = this.createMainWindowHTML();
            this.mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(mainHTML)}`);
          }
          return { success: true };
        } else {
          return { success: false, error: result.error };
        }
      } catch (error) {
        return { success: false, error: 'Login failed' };
      }
    });

    // Main window IPC handlers
    ipcMain.handle('start-tracking', async () => {
      await this.startTracking();
      return { success: true };
    });

    ipcMain.handle('pause-tracking', async () => {
      this.pauseTracking();
      return { success: true };
    });

    ipcMain.handle('stop-tracking', async () => {
      this.stopTracking();
      return { success: true };
    });

    ipcMain.handle('set-interval', async (event: any, seconds: number) => {
      this.setInterval(seconds);
      return { success: true };
    });

    ipcMain.handle('logout', async () => {
      await this.logout();
      // Refresh main window after logout
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        const mainHTML = this.createMainWindowHTML();
        this.mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(mainHTML)}`);
      }
      return { success: true };
    });

    ipcMain.handle('show-debug', async () => {
      this.showDebugWindow();
      return { success: true };
    });

    ipcMain.handle('get-status', async () => {
      const isAuth = await this.authService.isAuthenticated();
      return {
        isAuthenticated: isAuth,
        isTracking: this.isTracking,
        intervalSeconds: this.intervalSeconds
      };
    });

    // Debug IPC handlers (existing ones)
    ipcMain.handle('test-screenshot', async () => {
      console.log('🧪 Testing screenshot capture...');
      try {
        const screenshotPath = await this.screenshotService.capture();
        console.log('Screenshot test result:', screenshotPath);
        return { success: true, path: screenshotPath };
      } catch (error) {
        console.error('Screenshot test failed:', error);
        return { success: false, error: error };
      }
    });

    ipcMain.handle('show-login', async () => {
      // Show main window instead of separate login window
      if (!this.mainWindow || this.mainWindow.isDestroyed()) {
        this.createMainWindow();
      } else {
        this.mainWindow.show();
      }
      return { success: true };
    });
  }

  private updateTrayMenu(): void {
    if (!this.tray) return;

    const isAuthenticated = this.authService.isAuthenticated();
    
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'ZyTrack',
        type: 'normal',
        enabled: false
      },
      { type: 'separator' },
      {
        label: isAuthenticated ? 'Logged in' : 'Login',
        click: () => {
          if (!isAuthenticated) {
            // Show main window for login
            if (!this.mainWindow || this.mainWindow.isDestroyed()) {
              this.createMainWindow();
            } else {
              this.mainWindow.show();
              this.mainWindow.focus();
            }
          }
        },
        enabled: !isAuthenticated
      },
      { type: 'separator' },
      {
        label: this.isTracking ? 'Pause Tracking' : 'Start Tracking',
        click: () => {
          if (this.isTracking) {
            this.pauseTracking();
          } else {
            this.startTracking();
          }
        },
        enabled: isAuthenticated
      },
      {
        label: 'Stop Tracking',
        click: () => this.stopTracking(),
        enabled: isAuthenticated && this.isTracking
      },
      { type: 'separator' },
      {
        label: `Interval: ${this.intervalSeconds}s`,
        submenu: [
          {
            label: '10 seconds',
            click: () => this.setInterval(10),
            type: 'radio',
            checked: this.intervalSeconds === 10
          },
          {
            label: '30 seconds',
            click: () => this.setInterval(30),
            type: 'radio',
            checked: this.intervalSeconds === 30
          },
          {
            label: '60 seconds',
            click: () => this.setInterval(60),
            type: 'radio',
            checked: this.intervalSeconds === 60
          },
          {
            label: '300 seconds',
            click: () => this.setInterval(300),
            type: 'radio',
            checked: this.intervalSeconds === 300
          }
        ]
      },
      { type: 'separator' },
      {
        label: 'Show Debug Info',
        click: () => this.showDebugWindow()
      },
      {
        label: 'Logout',
        click: () => this.logout(),
        enabled: isAuthenticated
      },
      {
        label: 'Quit',
        click: () => {
          this.stopTracking();
          app.quit();
        }
      }
    ]);

    this.tray.setContextMenu(contextMenu);
    this.tray.setToolTip(`ZyTrack - ${this.isTracking ? 'Tracking' : 'Idle'}`);
  }

  private async checkAuthAndPromptLogin(): Promise<void> {
    console.log('🔐 Checking authentication...');
    
    try {
      const isAuthenticated = this.authService ? await this.authService.checkToken() : false;
      console.log(`Authentication status: ${isAuthenticated ? '✅ Authenticated' : '❌ Not authenticated'}`);
      
      // Always ensure main window exists and is updated
      if (!this.mainWindow || this.mainWindow.isDestroyed()) {
        this.createMainWindow();
      } else {
        // Refresh existing window to show current auth state
        const mainHTML = this.createMainWindowHTML();
        this.mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(mainHTML)}`);
      }
      
      this.updateTrayMenu();
      
    } catch (error) {
      console.error('❌ Error during auth check:', error);
      // Still create main window even if auth check fails
      if (!this.mainWindow || this.mainWindow.isDestroyed()) {
        this.createMainWindow();
      }
    }
  }

  private async startTracking(): Promise<void> {
    if (!this.authService.isAuthenticated()) {
      console.log('Cannot start tracking: not authenticated');
      return;
    }

    this.isTracking = true;
    this.screenshotInterval = setInterval(async () => {
      await this.captureAndUpload();
    }, this.intervalSeconds * 1000);

    // Take first screenshot immediately
    await this.captureAndUpload();
    
    this.updateTrayMenu();
    console.log('Tracking started');
  }

  private pauseTracking(): void {
    this.isTracking = false;
    if (this.screenshotInterval) {
      clearInterval(this.screenshotInterval);
      this.screenshotInterval = null;
    }
    this.updateTrayMenu();
    console.log('Tracking paused');
  }

  private stopTracking(): void {
    this.pauseTracking();
    console.log('Tracking stopped');
  }

  private setInterval(seconds: number): void {
    this.intervalSeconds = seconds;
    
    // Restart tracking with new interval if currently tracking
    if (this.isTracking) {
      this.pauseTracking();
      this.startTracking();
    }
    
    this.updateTrayMenu();
  }

  private async captureAndUpload(): Promise<void> {
    try {
      const screenshotPath = await this.screenshotService.capture();
      const userId = await this.authService.getUserId();
      
      if (screenshotPath && userId) {
        await this.uploadService.upload(screenshotPath, userId);
        console.log('Screenshot captured and uploaded');
      }
    } catch (error) {
      console.error('Error capturing/uploading screenshot:', error);
    }
  }

  private async logout(): Promise<void> {
    this.stopTracking();
    await this.authService.logout();
    this.updateTrayMenu();
  }
}

// Initialize the app
console.log('🚀 Starting ZyTrack application...');
const mainApp = new MainApp();
