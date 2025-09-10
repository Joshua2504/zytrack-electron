import { app, BrowserWindow, Tray, Menu, nativeImage, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
import * as path from 'path';
import * as fs from 'fs';
import * as dotenv from 'dotenv';
import { AuthService } from '../services/auth.service';
import { ScreenshotService } from '../services/screenshot.service';
import { UploadService } from '../services/upload.service';
import { ScreenshotGalleryService } from '../services/screenshot-gallery.service';

// Load environment variables from .env file
dotenv.config();

export class MainApp {
  private tray: Tray | null = null;
  private mainWindow: BrowserWindow | null = null;
  private authService!: AuthService;
  private screenshotService!: ScreenshotService;
  private uploadService!: UploadService;
  private screenshotGalleryService!: ScreenshotGalleryService;
  private isTracking = false;
  private screenshotInterval: NodeJS.Timeout | null = null;
  private ipcSetup = false;
  private originalWindowSize: { width: number; height: number } | null = null;
  private wasMaximized = false;

  constructor() {
    console.log('🏗️ Initializing Zytrack MainApp...');
    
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
      
      console.log('🖼️ Creating ScreenshotGalleryService...');
      this.screenshotGalleryService = new ScreenshotGalleryService();
      console.log('✅ ScreenshotGalleryService created');
      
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

  private async setupApp(): Promise<void> {
    console.log('🔧 Setting up Electron app...');
    
    app.whenReady().then(async () => {
      console.log('🚀 Zytrack Electron app is ready!');
      console.log('Platform:', process.platform);
      console.log('App version:', app.getVersion());
      
      // Create main window first
      console.log('📱 Creating main window...');
      this.createMainWindow();
      
      // Try to create tray as secondary feature
      console.log('🖲️ Creating system tray...');
      try {
        await this.createTray();
        console.log('✅ System tray created successfully');
      } catch (error) {
        console.error('❌ Failed to create tray:', error);
        console.log('⚠️ App will continue without system tray');
      }
      
      console.log('🔐 Checking authentication...');
      await this.checkAuthAndPromptLogin();
      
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
    // Skip auto-updater in development
    if (process.env.NODE_ENV === 'development') {
      console.log('⚠️ Auto-updater disabled in development mode');
      return;
    }

    // Set your custom update server URL
    const updateServerUrl = process.env.UPDATE_SERVER_URL || 'https://your-update-server.com';
    
    autoUpdater.setFeedURL({
      provider: 'generic',
      url: updateServerUrl
    });

    autoUpdater.on('update-available', () => {
      console.log('📦 Update available - downloading...');
    });

    autoUpdater.on('update-downloaded', () => {
      console.log('✅ Update downloaded - will install on restart');
      // Show notification to user
      if (this.tray) {
        this.tray.setToolTip('Zytrack - Update ready! Restart to apply.');
      }
    });

    autoUpdater.on('error', (err) => {
      console.error('❌ Update error:', err);
    });

    // Check for updates on startup
    autoUpdater.checkForUpdatesAndNotify();
  }

  private async createTray(): Promise<void> {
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
      
      this.tray.setToolTip('Zytrack - Click to open menu');
      
      // Add click handler for better visibility
      this.tray.on('click', () => {
        console.log('🖱️ Tray icon clicked');
        this.tray?.popUpContextMenu();
      });
      
      this.tray.on('right-click', () => {
        console.log('🖱️ Tray icon right-clicked');
        this.tray?.popUpContextMenu();
      });
      
      await this.updateTrayMenu();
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
      title: 'Zytrack Running',
      resizable: false,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head><title>Zytrack</title></head>
      <body style="font-family: system-ui; padding: 20px; text-align: center;">
        <h2>🎯 Zytrack is Running!</h2>
        <p>The app is running in the background.</p>
        <p><strong>Look for the Zytrack icon in your system tray/menu bar.</strong></p>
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
      title: 'Zytrack Debug Info',
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    // We'll load auth status dynamically in the window
    const debugInfo = {
      platform: process.platform,
      isTracking: this.isTracking,
      nodeEnv: process.env.NODE_ENV,
      apiBaseUrl: process.env.API_BASE_URL || 'not set'
    };

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Zytrack Debug</title>
        <style>
          body { font-family: monospace; padding: 20px; background: #1e1e1e; color: #fff; }
          .info { margin: 10px 0; padding: 10px; background: #2d2d2d; border-radius: 4px; }
          .status { color: #4ade80; }
          .error { color: #f87171; }
          button { padding: 8px 16px; margin: 5px; }
        </style>
      </head>
      <body>
        <h2>🎯 Zytrack Debug Information</h2>
        <div class="info">
          <strong>Platform:</strong> ${debugInfo.platform}
        </div>
        <div class="info">
          <strong>Authentication:</strong> 
          <span id="authStatus">Loading...</span>
        </div>
        <div class="info">
          <strong>Tracking Status:</strong>
          <span class="${debugInfo.isTracking ? 'status' : 'error'}">
            ${debugInfo.isTracking ? '🟢 Active' : '🔴 Inactive'}
          </span>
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
        <div class="info">
          <strong>API Configuration:</strong> 
          <span id="apiConfig">Loading...</span>
        </div>
        
        <h3>Quick Actions:</h3>
        <button onclick="showLogin()">Show Login</button>
        <button onclick="testTokenValidation()">Test Token Validation</button>
        <button onclick="window.close()">Close</button>
        
        <script>
          const { ipcRenderer } = require('electron');
          
          // Load auth status
          async function loadAuthStatus() {
            try {
              const authStatus = await ipcRenderer.invoke('get-auth-status');
              const authElement = document.getElementById('authStatus');
              authElement.className = authStatus.isAuthenticated ? 'status' : 'error';
              authElement.textContent = authStatus.isAuthenticated ? '✅ Authenticated' : '❌ Not authenticated';
            } catch (error) {
              const authElement = document.getElementById('authStatus');
              authElement.className = 'error';
              authElement.textContent = '❌ Error loading auth status';
            }
          }
          
          // Load API configuration
          async function loadApiConfig() {
            try {
              const apiConfig = await ipcRenderer.invoke('get-api-config');
              const apiElement = document.getElementById('apiConfig');
              const mode = apiConfig.isDev && !apiConfig.useRealApi ? 'Mock API' : 'Real API';
              apiElement.innerHTML = \`
                <br>&nbsp;&nbsp;Mode: \${mode}
                <br>&nbsp;&nbsp;URL: \${apiConfig.apiBaseUrl}
                <br>&nbsp;&nbsp;Environment: \${apiConfig.nodeEnv}
                <br>&nbsp;&nbsp;Use Real API: \${apiConfig.useRealApi}
              \`;
            } catch (error) {
              const apiElement = document.getElementById('apiConfig');
              apiElement.textContent = '❌ Error loading API config';
            }
          }
          
          loadAuthStatus();
          loadApiConfig();
          
          function showLogin() {
            ipcRenderer.invoke('show-login');
          }
          
          async function testTokenValidation() {
            try {
              const result = await ipcRenderer.invoke('test-token-validation');
              alert(\`Token validation result: \${JSON.stringify(result, null, 2)}\`);
            } catch (error) {
              alert(\`Token validation error: \${error.message}\`);
            }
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
        width: 350,
        height: 700,
        title: 'Zytrack Desktop',
        icon: process.platform === 'win32' ? path.join(__dirname, '../../assets/icon.ico') : undefined,
        webPreferences: {
          nodeIntegration: true,
          contextIsolation: false
        },
        show: true,
        center: true,
        resizable: true,
        minWidth: 350,
        minHeight: 500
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

  private getLogoBase64(): string {
    try {
      const logoPath = path.join(__dirname, '../../assets/zytrack-logo-white.png');
      const logoBuffer = fs.readFileSync(logoPath);
      return `data:image/png;base64,${logoBuffer.toString('base64')}`;
    } catch (error) {
      console.error('❌ Error loading logo:', error);
      return ''; // Return empty string if logo can't be loaded
    }
  }

  private createMainWindowHTML(): string {
    // We'll need to handle auth state asynchronously, so show loading initially
    const status = this.isTracking ? 'tracking' : 'ready';
    const logoBase64 = this.getLogoBase64();
    
    return `<!DOCTYPE html>
<html>
<head>
  <title>Zytrack</title>
  <meta charset="utf-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #1a1a1a; color: #fff; height: 100vh; overflow: hidden;
    }
    .app { display: flex; flex-direction: column; height: 100vh; }
    .main { flex: 1; display: flex; justify-content: center; align-items: center; }
    .card {
      padding: 32px; max-width: 336px; width: 100%;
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
    .btn-large {
      padding: 16px 32px; font-size: 16px; font-weight: 600;
      min-width: 180px;
    }
    .btn-small {
      padding: 6px 8px; font-size: 12px; min-width: auto;
    }
    .controls { text-align: center; position: relative; }
    .controls h2 { margin-bottom: 24px; font-size: 20px; }
    .button-group { display: flex; gap: 16px; justify-content: center; margin: 20px 0; flex-direction: column; align-items: center; }
    .error { color: #ff6b6b; margin-top: 8px; font-size: 13px; }
    .info { display: flex; justify-content: space-between; margin: 16px 0; font-size: 14px; color: #ccc; }
    .footer-status {
      background: #2d2d30; 
      border-top: 1px solid #404040;
      padding: 8px 16px;
      font-size: 12px;
      color: #ccc;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .footer-left {
      flex: 1;
      text-align: left;
    }
    .footer-right {
      flex: 1;
      text-align: right;
    }
    .gallery-container {
      margin-top: 20px;
      padding: 16px;
      background: rgba(255, 255, 255, 0.05);
      border-radius: 8px;
      max-height: 400px;
      min-height: 250px; /* Prevent collapse during loading */
      overflow-y: auto;
      transition: height 0.3s ease; /* Smooth height transitions */
    }
    .gallery-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }
    .featured-screenshot {
      margin-bottom: 16px;
      position: relative;
      aspect-ratio: 16/9;
      min-height: 120px; /* Ensure minimum height to prevent collapse */
      background: rgba(255, 255, 255, 0.1);
      border-radius: 8px;
      overflow: hidden;
      cursor: pointer;
      transition: transform 0.2s ease;
    }
    .featured-screenshot:hover {
      transform: scale(1.02);
    }
    .featured-screenshot img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .featured-screenshot-placeholder {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      background: rgba(255, 255, 255, 0.1);
      color: rgba(255, 255, 255, 0.5);
      font-size: 14px;
    }
    .featured-screenshot-timestamp {
      position: absolute;
      bottom: 8px;
      left: 8px;
      right: 8px;
      background: rgba(0, 0, 0, 0.8);
      color: white;
      font-size: 12px;
      padding: 4px 8px;
      border-radius: 4px;
      text-align: center;
    }
    .gallery-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .gallery-item {
      position: relative;
      aspect-ratio: 16/9;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 4px;
      overflow: hidden;
      cursor: pointer;
      transition: transform 0.2s ease;
    }
    .gallery-item:hover {
      transform: scale(1.05);
    }
    .gallery-item img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .gallery-item-placeholder {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      background: rgba(255, 255, 255, 0.1);
      color: rgba(255, 255, 255, 0.5);
      font-size: 12px;
    }
    .gallery-item-timestamp {
      position: absolute;
      bottom: 2px;
      left: 2px;
      right: 2px;
      background: rgba(0, 0, 0, 0.7);
      color: white;
      font-size: 10px;
      padding: 2px 4px;
      border-radius: 2px;
      text-align: center;
    }
    .refresh-btn {
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.2);
      color: white;
      padding: 4px 8px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .refresh-btn:hover {
      background: rgba(255, 255, 255, 0.2);
    }
    .loading-message {
      text-align: center;
      color: rgba(255, 255, 255, 0.7);
      font-size: 14px;
      padding: 20px;
    }
    
    /* Modal styles for image expansion */
    .image-modal {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.9);
      display: none;
      z-index: 1000;
      cursor: pointer;
    }
    .image-modal.show {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .image-modal img {
      max-width: 90%;
      max-height: 90%;
      object-fit: contain;
      border-radius: 8px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
    }
    .image-modal-close {
      position: absolute;
      top: 20px;
      right: 20px;
      color: white;
      font-size: 24px;
      cursor: pointer;
      background: rgba(0, 0, 0, 0.5);
      border: none;
      border-radius: 50%;
      width: 40px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .image-modal-close:hover {
      background: rgba(0, 0, 0, 0.7);
    }
    .image-modal-info {
      position: absolute;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.7);
      color: white;
      padding: 8px 16px;
      border-radius: 4px;
      font-size: 14px;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="app">
    <main class="main">
      <div class="card" id="mainCard">
        <div class="controls">
          <h2>Loading...</h2>
          <p>Checking authentication status...</p>
        </div>
      </div>
    </main>
    
    <footer class="footer-status" id="footerStatus">
      <div class="footer-left" id="footerLeft">Checking status...</div>
      <div class="footer-right" id="footerRight">Queue: 0</div>
    </footer>
  </div>
  
  <!-- Image expansion modal -->
  <div class="image-modal" id="imageModal">
    <button class="image-modal-close" onclick="closeImageModal()">×</button>
    <img id="modalImage" src="" alt="">
    <div class="image-modal-info" id="modalInfo"></div>
  </div>

  <script>
    const { ipcRenderer } = require('electron');
    let currentEmail = '';
    const logoBase64 = '${logoBase64}';

    // Make functions global so they can be called from dynamically generated HTML
    window.requestOTP = async function() {
      const emailInput = document.getElementById('email');
      if (!emailInput) {
        console.error('Email input not found!');
        return;
      }
      
      const email = emailInput.value.trim(); // Trim whitespace
      const errorDiv = document.getElementById('emailError');
      
      console.log('Email input value:', JSON.stringify(email)); // Debug log
      
      if (!email) {
        errorDiv.textContent = 'Please enter your email';
        return;
      }

      // More permissive email validation - RFC 5322 compliant
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(email)) {
        console.log('Email validation failed for:', JSON.stringify(email)); // Debug log
        errorDiv.textContent = 'Please enter a valid email address';
        return;
      }

      try {
        errorDiv.textContent = '';
        const result = await ipcRenderer.invoke('request-otp', { email });
        if (result.success) {
          currentEmail = email;
          document.getElementById('loginStep1').style.display = 'none';
          document.getElementById('loginStep2').style.display = 'block';
          document.getElementById('otp').focus();
          
          // Display the current email in the "not you?" section
          const emailDisplay = document.getElementById('currentEmailDisplay');
          if (emailDisplay) {
            emailDisplay.textContent = email;
          }
        } else {
          errorDiv.textContent = result.error || 'Failed to send OTP';
        }
      } catch (error) {
        console.error('OTP request error:', error);
        errorDiv.textContent = 'Network error';
      }
    };

    window.verifyOTP = async function() {
      const otp = document.getElementById('otp').value;
      const errorDiv = document.getElementById('otpError');
      
      if (!otp) {
        errorDiv.textContent = 'Please enter the OTP';
        return;
      }

      if (otp.length !== 6) {
        errorDiv.textContent = 'OTP must be 6 digits';
        return;
      }

      try {
        errorDiv.textContent = '';
        errorDiv.style.color = '#ff6b6b'; // Reset to error color
        
        console.log('Verifying OTP for:', currentEmail, 'OTP:', otp);
        const result = await ipcRenderer.invoke('verify-otp', { email: currentEmail, otp });
        console.log('OTP verification result:', result);
        
        if (result.success) {
          console.log('OTP verification successful, updating UI...');
          // Wait a moment for backend processing, then refresh the auth state
          setTimeout(async () => {
            try {
              // Re-check auth status and update UI accordingly
              const authStatus = await ipcRenderer.invoke('get-auth-status');
              console.log('Updated auth status:', authStatus);
              
              if (authStatus.isAuthenticated) {
                // Update UI to authenticated state
                updateUIForAuthState(true);
                // Also update footer status
                const footerLeft = document.getElementById('footerLeft');
                const footerRight = document.getElementById('footerRight');
                if (footerLeft) footerLeft.textContent = 'Authenticated';
                if (footerRight) {
                  footerRight.textContent = 'Queue: 0';
                  footerRight.style.display = 'block';
                }
                console.log('UI updated to authenticated state');
              } else {
                console.log('Auth status still false, reloading page...');
                location.reload();
              }
            } catch (error) {
              console.error('Error updating UI after OTP verification:', error);
              location.reload();
            }
          }, 500); // Wait 500ms for backend processing
        } else {
          console.log('OTP verification failed:', result.error);
          errorDiv.textContent = result.error || 'Invalid OTP';
        }
      } catch (error) {
        console.error('OTP verification error:', error);
        errorDiv.textContent = 'Network error';
      }
    };

    window.backToEmail = function() {
      document.getElementById('loginStep2').style.display = 'none';
      document.getElementById('loginStep1').style.display = 'block';
      document.getElementById('otp').value = '';
      document.getElementById('otpError').textContent = '';
      currentEmail = '';
    };

    window.startTracking = async function() {
      await ipcRenderer.invoke('start-tracking');
      const startBtn = document.getElementById('startBtn');
      const stopBtn = document.getElementById('stopBtn');
      
      if (startBtn) startBtn.style.display = 'none';
      if (stopBtn) stopBtn.style.display = 'inline-block';
      
      updateStatus();
    };

    window.stopTracking = async function() {
      await ipcRenderer.invoke('stop-tracking');
      const startBtn = document.getElementById('startBtn');
      const stopBtn = document.getElementById('stopBtn');
      
      if (startBtn) startBtn.style.display = 'inline-block';
      if (stopBtn) stopBtn.style.display = 'none';
      
      updateStatus();
    };

    // Thumbnail cache to avoid re-downloading
    window.thumbnailCache = window.thumbnailCache || {};

    // Utility function to clear cache for specific URLs or all
    window.clearThumbnailCache = function(urlsToRemove = null) {
      if (urlsToRemove === null) {
        // Clear entire cache
        window.thumbnailCache = {};
        console.log('🗑️ Cleared entire thumbnail cache');
      } else if (Array.isArray(urlsToRemove)) {
        // Clear specific URLs
        urlsToRemove.forEach(url => {
          delete window.thumbnailCache[url];
        });
        console.log(\`🗑️ Cleared \${urlsToRemove.length} thumbnails from cache\`);
      }
    };

    // Utility function to clean old cache entries (older than 1 hour)
    window.cleanOldThumbnails = function() {
      const oneHourAgo = Date.now() - (60 * 60 * 1000);
      const urlsToRemove = [];
      
      Object.keys(window.thumbnailCache).forEach(url => {
        const cacheEntry = window.thumbnailCache[url];
        if (cacheEntry.timestamp && cacheEntry.timestamp < oneHourAgo) {
          urlsToRemove.push(url);
        }
      });
      
      if (urlsToRemove.length > 0) {
        window.clearThumbnailCache(urlsToRemove);
        console.log(\`🧹 Cleaned \${urlsToRemove.length} old thumbnails from cache\`);
      }
    };

    window.logout = async function() {
      await ipcRenderer.invoke('logout');
      location.reload();
    };

    window.refreshGallery = async function(forceClearCache = false) {
      const galleryContainer = document.getElementById('galleryGrid');
      const featuredContainer = document.getElementById('featuredScreenshot');
      const galleryContainerParent = galleryContainer?.parentElement;
      
      if (!galleryContainer) return;
      
      // Store original dimensions to prevent resizing
      let originalGalleryHeight = null;
      if (galleryContainerParent) {
        const computedStyle = window.getComputedStyle(galleryContainerParent);
        originalGalleryHeight = galleryContainerParent.offsetHeight;
        galleryContainerParent.style.minHeight = originalGalleryHeight + 'px';
      }
      
      // Clean old thumbnails from cache
      window.cleanOldThumbnails();
      
      // Clear cache if requested
      if (forceClearCache) {
        window.clearThumbnailCache();
      }
      
      // Show loading without changing layout
      galleryContainer.innerHTML = '<div class="loading-message">Loading recent screenshots...</div>';
      if (featuredContainer) {
        featuredContainer.innerHTML = '<div class="featured-screenshot-placeholder">Loading latest screenshot...</div>';
        featuredContainer.style.display = 'block';
      }
      
      try {
        const result = await ipcRenderer.invoke('get-recent-screenshots');
        if (result.success && result.data.screenshots.length > 0) {
          await displayScreenshots(result.data.screenshots);
        } else {
          galleryContainer.innerHTML = '<div class="loading-message">No recent screenshots found</div>';
          if (featuredContainer) {
            featuredContainer.innerHTML = '<div class="featured-screenshot-placeholder">No screenshots available</div>';
            featuredContainer.style.display = 'block';
          }
        }
      } catch (error) {
        console.error('Error refreshing gallery:', error);
        galleryContainer.innerHTML = '<div class="loading-message">Error loading screenshots</div>';
        if (featuredContainer) {
          featuredContainer.innerHTML = '<div class="featured-screenshot-placeholder">Error loading screenshots</div>';
          featuredContainer.style.display = 'block';
        }
      } finally {
        // Reset min-height after loading is complete
        setTimeout(() => {
          if (galleryContainerParent) {
            galleryContainerParent.style.minHeight = '';
          }
        }, 1000);
      }
    };

    // Incremental gallery update - adds new screenshots without full refresh
    window.updateGalleryWithNewScreenshot = async function() {
      try {
        console.log('🔄 Updating gallery with potential new screenshot...');
        const result = await ipcRenderer.invoke('get-recent-screenshots');
        
        if (!result.success || result.data.screenshots.length === 0) {
          console.log('No screenshots to update');
          return;
        }
        
        const newScreenshots = result.data.screenshots;
        const featuredContainer = document.getElementById('featuredScreenshot');
        const galleryContainer = document.getElementById('galleryGrid');
        
        if (!featuredContainer || !galleryContainer) {
          console.log('Gallery containers not found, doing full refresh');
          return refreshGallery();
        }
        
        // Get current featured screenshot ID if exists
        const currentFeaturedId = featuredContainer.dataset.screenshotId;
        const newLatestScreenshot = newScreenshots[0];
        
        // Only update if we have a new screenshot (different ID from current featured)
        if (currentFeaturedId && currentFeaturedId === newLatestScreenshot.id.toString()) {
          console.log('No new screenshots, gallery is up to date');
          return;
        }
        
        console.log('📸 New screenshot detected, updating gallery incrementally');
        
        // Download thumbnail for the new screenshot only
        let newThumbnailData = null;
        if (newLatestScreenshot.thumbnail_url) {
          // Check cache first
          if (window.thumbnailCache[newLatestScreenshot.thumbnail_url]) {
            const cacheEntry = window.thumbnailCache[newLatestScreenshot.thumbnail_url];
            newThumbnailData = cacheEntry.dataUrl || cacheEntry;
          } else {
            // Download if not in cache
            const thumbnailResult = await ipcRenderer.invoke('download-thumbnail-image', newLatestScreenshot.thumbnail_url);
            if (thumbnailResult.success) {
              newThumbnailData = thumbnailResult.dataUrl;
              // Add to cache
              window.thumbnailCache[newLatestScreenshot.thumbnail_url] = {
                dataUrl: newThumbnailData,
                timestamp: Date.now()
              };
            }
          }
        }
        
        // Store gallery container dimensions to prevent layout shifts
        const galleryParent = galleryContainer.parentElement;
        const originalHeight = galleryParent ? galleryParent.offsetHeight : null;
        if (galleryParent && originalHeight) {
          galleryParent.style.minHeight = originalHeight + 'px';
        }
        
        try {
          // Move current featured to grid and update featured with new screenshot
          await moveCurrentFeaturedToGrid(featuredContainer, galleryContainer);
          await updateFeaturedScreenshot(newLatestScreenshot, featuredContainer, newThumbnailData);
          
          // Remove the last item from grid if we have more than 9 items
          removeOldestGridItem(galleryContainer);
        } finally {
          // Reset min-height after updates
          setTimeout(() => {
            if (galleryParent) {
              galleryParent.style.minHeight = '';
            }
          }, 500);
        }
        
      } catch (error) {
        console.error('Error updating gallery incrementally:', error);
        // Fallback to full refresh on error
        refreshGallery();
      }
    };

    // Helper function to move current featured screenshot to grid
    async function moveCurrentFeaturedToGrid(featuredContainer, galleryContainer) {
      if (!featuredContainer.dataset.screenshotId) return;
      
      const currentFeaturedImg = featuredContainer.querySelector('img');
      if (!currentFeaturedImg) return;
      
      // Get screenshot data from the featured container
      const screenshotData = {
        id: featuredContainer.dataset.screenshotId,
        original_filename: featuredContainer.dataset.filename,
        timestamp: featuredContainer.dataset.timestamp,
        file_url: featuredContainer.dataset.fileUrl,
        thumbnail_url: featuredContainer.dataset.thumbnailUrl
      };
      
      // Create a new grid item from the current featured screenshot
      const gridItem = document.createElement('div');
      gridItem.className = 'gallery-item';
      gridItem.dataset.screenshotId = screenshotData.id;
      
      // Clone the image
      const img = currentFeaturedImg.cloneNode(true);
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = 'cover';
      
      // Add timestamp
      const timestamp = document.createElement('div');
      timestamp.className = 'gallery-item-timestamp';
      const date = new Date(screenshotData.timestamp);
      timestamp.textContent = date.toLocaleTimeString();
      
      // Add click handlers
      const clickHandler = function() {
        openImageModal(img.src, screenshotData.original_filename, screenshotData.timestamp, screenshotData.file_url);
      };
      img.addEventListener('click', function(e) {
        e.stopPropagation();
        clickHandler();
      });
      gridItem.addEventListener('click', clickHandler);
      
      gridItem.appendChild(img);
      gridItem.appendChild(timestamp);
      
      // Insert at the beginning of the grid
      galleryContainer.insertBefore(gridItem, galleryContainer.firstChild);
    }
    
    // Helper function to update featured screenshot
    async function updateFeaturedScreenshot(screenshot, container, thumbnailData) {
      container.innerHTML = '';
      container.style.display = 'block';
      
      // Store screenshot data in dataset
      container.dataset.screenshotId = screenshot.id.toString();
      container.dataset.filename = screenshot.original_filename;
      container.dataset.timestamp = screenshot.timestamp;
      container.dataset.fileUrl = screenshot.file_url;
      container.dataset.thumbnailUrl = screenshot.thumbnail_url || '';
      
      const timestamp = document.createElement('div');
      timestamp.className = 'featured-screenshot-timestamp';
      const date = new Date(screenshot.timestamp);
      timestamp.textContent = \`Latest: \${screenshot.original_filename} - \${date.toLocaleString()}\`;
      container.appendChild(timestamp);
      
      if (thumbnailData) {
        const img = document.createElement('img');
        img.src = thumbnailData;
        img.alt = screenshot.original_filename;
        img.title = \`\${screenshot.original_filename} - \${date.toLocaleString()}\`;
        
        // Add click handler
        const clickHandler = function() {
          openImageModal(thumbnailData, screenshot.original_filename, screenshot.timestamp, screenshot.file_url);
        };
        img.addEventListener('click', clickHandler);
        container.addEventListener('click', clickHandler);
        
        container.insertBefore(img, timestamp);
      } else {
        const placeholder = document.createElement('div');
        placeholder.className = 'featured-screenshot-placeholder';
        placeholder.textContent = 'Error loading image';
        container.insertBefore(placeholder, timestamp);
      }
    }
    
    // Helper function to remove the oldest grid item
    function removeOldestGridItem(galleryContainer) {
      const gridItems = galleryContainer.querySelectorAll('.gallery-item');
      if (gridItems.length > 9) {
        // Remove the last item (oldest)
        const lastItem = gridItems[gridItems.length - 1];
        galleryContainer.removeChild(lastItem);
        console.log('🗑️ Removed oldest grid item');
      }
    }

    // Image modal functions
    window.openImageModal = function(imageSrc, filename, timestamp, fileUrl = null) {
      const modal = document.getElementById('imageModal');
      const modalImage = document.getElementById('modalImage');
      const modalInfo = document.getElementById('modalInfo');
      
      modalImage.src = imageSrc;
      modalImage.alt = filename;
      
      const date = new Date(timestamp);
      modalInfo.textContent = \`\${filename} - \${date.toLocaleString()}\`;
      
      modal.classList.add('show');
      
      // Expand window for better screenshot viewing
      ipcRenderer.invoke('expand-window-for-screenshot').catch(error => {
        console.error('Error expanding window:', error);
      });
      
      // Optionally load full resolution version if fileUrl is provided
      if (fileUrl) {
        // Show loading indicator
        modalInfo.textContent = \`\${filename} - \${date.toLocaleString()} (Loading full resolution...)\`;
        
        ipcRenderer.invoke('download-full-resolution-image', fileUrl)
          .then(result => {
            if (result.success && modal.classList.contains('show')) {
              // Only update if modal is still open
              modalImage.src = result.dataUrl;
              modalInfo.textContent = \`\${filename} - \${date.toLocaleString()}\`;
            }
          })
          .catch(error => {
            console.error('Error loading full resolution image:', error);
            if (modal.classList.contains('show')) {
              modalInfo.textContent = \`\${filename} - \${date.toLocaleString()}\`;
            }
          });
      }
    };

    window.closeImageModal = function() {
      const modal = document.getElementById('imageModal');
      modal.classList.remove('show');
      
      // Restore original window size
      ipcRenderer.invoke('restore-window-size').catch(error => {
        console.error('Error restoring window size:', error);
      });
    };

    // Close modal when clicking outside the image
    document.addEventListener('click', function(e) {
      const modal = document.getElementById('imageModal');
      if (e.target === modal) {
        closeImageModal();
      }
    });

    // Close modal with Escape key
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        closeImageModal();
      }
    });

    async function displayScreenshots(screenshots) {
      const galleryContainer = document.getElementById('galleryGrid');
      const featuredContainer = document.getElementById('featuredScreenshot');
      
      if (!galleryContainer || !featuredContainer) return;
      
      // Store container dimensions to prevent layout shifts
      const galleryParent = galleryContainer.parentElement;
      const originalHeight = galleryParent ? galleryParent.offsetHeight : null;
      if (galleryParent && originalHeight) {
        galleryParent.style.minHeight = originalHeight + 'px';
      }
      
      try {
        galleryContainer.innerHTML = '';
        featuredContainer.innerHTML = '';
        
        if (screenshots.length === 0) {
          galleryContainer.innerHTML = '<div class="loading-message">No screenshots found</div>';
          featuredContainer.innerHTML = '<div class="featured-screenshot-placeholder">No screenshots available</div>';
          featuredContainer.style.display = 'block';
          return;
        }
        
        // Identify which thumbnails need to be downloaded (not in cache)
        const thumbnailUrls = screenshots
          .map(screenshot => screenshot.thumbnail_url)
          .filter(url => url && !window.thumbnailCache[url]);
        
        let newThumbnails = {};
        if (thumbnailUrls.length > 0) {
          console.log(\`📥 Downloading \${thumbnailUrls.length} new thumbnails...\`);
          const screenshotsToDownload = screenshots.filter(s => s.thumbnail_url && !window.thumbnailCache[s.thumbnail_url]);
          const thumbnailResult = await ipcRenderer.invoke('download-all-thumbnails', screenshotsToDownload);
          newThumbnails = thumbnailResult.success ? thumbnailResult.thumbnails : {};
          
          // Add new thumbnails to cache with timestamp
          Object.keys(newThumbnails).forEach(url => {
            window.thumbnailCache[url] = {
              dataUrl: newThumbnails[url],
              timestamp: Date.now()
            };
          });
        } else {
          console.log('📋 All thumbnails already cached, no downloads needed');
        }
        
        // Extract data URLs from cache for display
        const allThumbnails = {};
        Object.keys(window.thumbnailCache).forEach(url => {
          const cacheEntry = window.thumbnailCache[url];
          allThumbnails[url] = cacheEntry.dataUrl || cacheEntry;
        });
        
        // Display the first (latest) screenshot as featured
        const latestScreenshot = screenshots[0];
        await displayFeaturedScreenshot(latestScreenshot, featuredContainer, allThumbnails);
        
        // Display the remaining screenshots in the 3x3 grid (max 9)
        const gridScreenshots = screenshots.slice(1, 10); // Take up to 9 more screenshots
        for (const screenshot of gridScreenshots) {
          await displayGridScreenshot(screenshot, galleryContainer, allThumbnails);
        }
      } finally {
        // Reset min-height after display is complete
        setTimeout(() => {
          if (galleryParent) {
            galleryParent.style.minHeight = '';
          }
        }, 1000);
      }
    }

    async function displayFeaturedScreenshot(screenshot, container, thumbnails = {}) {
      container.style.display = 'block';
      
      // Store screenshot data in dataset for incremental updates
      container.dataset.screenshotId = screenshot.id.toString();
      container.dataset.filename = screenshot.original_filename;
      container.dataset.timestamp = screenshot.timestamp;
      container.dataset.fileUrl = screenshot.file_url;
      container.dataset.thumbnailUrl = screenshot.thumbnail_url || '';
      
      const placeholder = document.createElement('div');
      placeholder.className = 'featured-screenshot-placeholder';
      placeholder.textContent = 'Loading...';
      container.appendChild(placeholder);
      
      const timestamp = document.createElement('div');
      timestamp.className = 'featured-screenshot-timestamp';
      const date = new Date(screenshot.timestamp);
      timestamp.textContent = \`Latest: \${screenshot.original_filename} - \${date.toLocaleString()}\`;
      container.appendChild(timestamp);
      
      try {
        let imageDataUrl;
        
        // Use pre-downloaded thumbnail if available
        if (screenshot.thumbnail_url && window.thumbnailCache[screenshot.thumbnail_url]) {
          console.log('Using pre-downloaded thumbnail for featured screenshot');
          const cacheEntry = window.thumbnailCache[screenshot.thumbnail_url];
          imageDataUrl = cacheEntry.dataUrl || cacheEntry; // Handle both old and new cache formats
        } else {
          // Fallback to individual download
          let imageResult;
          if (screenshot.thumbnail_url) {
            console.log('Downloading individual thumbnail for featured screenshot');
            imageResult = await ipcRenderer.invoke('download-thumbnail-image', screenshot.thumbnail_url);
          } else {
            console.log('No thumbnail URL, using full image for featured screenshot');
            imageResult = await ipcRenderer.invoke('download-screenshot-image', screenshot.file_url);
          }
          
          if (!imageResult.success) {
            throw new Error('Failed to download image');
          }
          imageDataUrl = imageResult.dataUrl;
        }
        
        const img = document.createElement('img');
        img.src = imageDataUrl;
        img.alt = screenshot.original_filename;
        img.title = \`\${screenshot.original_filename} - \${date.toLocaleString()}\`;
        
        // Add click handler for image expansion
        const clickHandler = function() {
          // Pass thumbnail data as initial image, modal will load full resolution
          openImageModal(imageDataUrl, screenshot.original_filename, screenshot.timestamp, screenshot.file_url);
        };
        
        img.addEventListener('click', clickHandler);
        container.addEventListener('click', clickHandler);
        
        // Replace placeholder with image
        container.removeChild(placeholder);
        container.insertBefore(img, timestamp);
      } catch (error) {
        console.error('Error loading featured screenshot:', error);
        placeholder.textContent = 'Error loading image';
      }
    }

    async function displayGridScreenshot(screenshot, container, thumbnails = {}) {
      const item = document.createElement('div');
      item.className = 'gallery-item';
      
      // Store screenshot data in dataset for incremental updates
      item.dataset.screenshotId = screenshot.id.toString();
      item.dataset.filename = screenshot.original_filename;
      item.dataset.timestamp = screenshot.timestamp;
      item.dataset.fileUrl = screenshot.file_url;
      item.dataset.thumbnailUrl = screenshot.thumbnail_url || '';
      
      const placeholder = document.createElement('div');
      placeholder.className = 'gallery-item-placeholder';
      placeholder.textContent = 'Loading...';
      item.appendChild(placeholder);
      
      const timestamp = document.createElement('div');
      timestamp.className = 'gallery-item-timestamp';
      const date = new Date(screenshot.timestamp);
      timestamp.textContent = date.toLocaleTimeString();
      item.appendChild(timestamp);
      
      container.appendChild(item);
      
      // Download and display the image
      try {
        let imageDataUrl;
        
        // Use pre-downloaded thumbnail if available
        if (screenshot.thumbnail_url && window.thumbnailCache[screenshot.thumbnail_url]) {
          console.log('Using pre-downloaded thumbnail for grid screenshot');
          const cacheEntry = window.thumbnailCache[screenshot.thumbnail_url];
          imageDataUrl = cacheEntry.dataUrl || cacheEntry; // Handle both old and new cache formats
        } else {
          // Fallback to individual download
          let imageResult;
          if (screenshot.thumbnail_url) {
            console.log('Downloading individual thumbnail for grid screenshot');
            imageResult = await ipcRenderer.invoke('download-thumbnail-image', screenshot.thumbnail_url);
          } else {
            console.log('No thumbnail URL, using full image for grid screenshot');
            imageResult = await ipcRenderer.invoke('download-screenshot-image', screenshot.file_url);
          }
          
          if (!imageResult.success) {
            throw new Error('Failed to download image');
          }
          imageDataUrl = imageResult.dataUrl;
        }
        
        const img = document.createElement('img');
        img.src = imageDataUrl;
        img.alt = screenshot.original_filename;
        img.title = \`\${screenshot.original_filename} - \${date.toLocaleString()}\`;
        
        // Add click handler for image expansion
        img.addEventListener('click', function(e) {
          e.stopPropagation();
          openImageModal(imageDataUrl, screenshot.original_filename, screenshot.timestamp, screenshot.file_url);
        });
        
        // Make the whole item clickable too
        item.addEventListener('click', function() {
          openImageModal(imageDataUrl, screenshot.original_filename, screenshot.timestamp, screenshot.file_url);
        });
        
        // Replace placeholder with image
        item.removeChild(placeholder);
        item.insertBefore(img, timestamp);
      } catch (error) {
        console.error('Error loading screenshot image:', error);
        placeholder.textContent = 'Error';
      }
    }

    async function updateStatus() {
      try {
        const status = await ipcRenderer.invoke('get-status');
        const footerLeft = document.getElementById('footerLeft');
        const footerRight = document.getElementById('footerRight');
        
        // Check authentication status
        const authStatus = await ipcRenderer.invoke('get-auth-status');
        
        // Update footer left with authentication/tracking status
        if (footerLeft) {
          if (status.isTracking) {
            footerLeft.textContent = '🟢 Tracking active';
          } else {
            footerLeft.textContent = authStatus.isAuthenticated ? '🟡 Ready to track' : 'Not logged in';
          }
        }
        
        // Update footer right with queue status (only if authenticated)
        if (footerRight) {
          if (authStatus.isAuthenticated) {
            const queueStatus = await ipcRenderer.invoke('get-queue-status');
            footerRight.textContent = \`Queue: \${queueStatus.count}\`;
            footerRight.style.display = 'block';
          } else {
            footerRight.style.display = 'none';
          }
        }
      } catch (error) {
        console.error('Status update failed:', error);
      }
    }

    // Handle Enter key
    document.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        const emailField = document.getElementById('email');
        const otpField = document.getElementById('otp');
        
        if (emailField && emailField.style.display !== 'none' && document.getElementById('loginStep1').style.display !== 'none') {
          requestOTP();
        } else if (otpField && document.getElementById('loginStep2').style.display !== 'none') {
          verifyOTP();
        }
      }
    });

    // Update status every 2 seconds
    setInterval(updateStatus, 2000);
    
    // Initial load of authentication state
    loadAuthState();
    
    async function loadAuthState() {
      try {
        // Update footer status immediately to show we're checking
        const footerLeft = document.getElementById('footerLeft');
        const footerRight = document.getElementById('footerRight');
        if (footerLeft) {
          footerLeft.textContent = 'Checking authentication...';
        }
        if (footerRight) {
          footerRight.style.display = 'none'; // Hide queue while checking
        }
        
        // Small delay to ensure backend state is updated
        await new Promise(resolve => setTimeout(resolve, 100));
        
        const authStatus = await ipcRenderer.invoke('get-auth-status');
        console.log('loadAuthState: Auth status received:', authStatus);
        updateUIForAuthState(authStatus.isAuthenticated);
        
        // Update footer status based on auth state
        if (footerLeft) {
          footerLeft.textContent = authStatus.isAuthenticated ? 'Authenticated' : 'Not logged in';
        }
        
        // Show/hide queue based on auth state
        if (footerRight) {
          if (authStatus.isAuthenticated) {
            footerRight.textContent = 'Queue: 0';
            footerRight.style.display = 'block';
          } else {
            footerRight.style.display = 'none';
          }
        }
      } catch (error) {
        console.error('Failed to load auth state:', error);
        const footerLeft = document.getElementById('footerLeft');
        const footerRight = document.getElementById('footerRight');
        if (footerLeft) {
          footerLeft.textContent = 'Connection error';
        }
        if (footerRight) {
          footerRight.style.display = 'none';
        }
      }
    }
    
    function updateUIForAuthState(isAuthenticated) {
      const mainCard = document.getElementById('mainCard');
      
      if (isAuthenticated) {
        // Show tracking interface with gallery
        mainCard.innerHTML = \`
          <div class="controls">
            <div class="button-group" style="margin-top: 20px;">
              <button class="btn btn-success btn-large" id="startBtn" onclick="startTracking()" ${this.isTracking ? 'style="display:none"' : ''}>
                ▶️ Start Tracking
              </button>
              <button class="btn btn-danger btn-large" id="stopBtn" onclick="stopTracking()" ${!this.isTracking ? 'style="display:none"' : ''}>
                ⏹️ Stop Tracking
              </button>
            </div>
            <div class="gallery-container">
              <div class="gallery-header">
                <h3 style="margin: 0; font-size: 16px; color: rgba(255, 255, 255, 0.9);">Recent Screenshots</h3>
                <button class="refresh-btn" onclick="refreshGallery()">🔄 Refresh</button>
              </div>
              <div class="featured-screenshot" id="featuredScreenshot" style="display: none;">
                <div class="featured-screenshot-placeholder">Loading latest screenshot...</div>
              </div>
              <div class="gallery-grid" id="galleryGrid">
                <div class="loading-message">Loading recent screenshots...</div>
              </div>
            </div>
          </div>
        \`;
        
        // Load gallery after UI is updated
        setTimeout(() => {
          console.log('🔄 Initializing gallery with forced refresh');
          refreshGallery(true); // Force clear cache on initial load
        }, 500);
      } else {
        // Show login interface
        mainCard.innerHTML = \`
          <div class="controls">
            <div style="text-align: center; margin-bottom: 32px;">
              \${logoBase64 ? \`<img src="\${logoBase64}" alt="Zytrack" style="height: 48px; width: auto;" />\` : '<div style="font-size: 48px;">🎯</div>'}
            </div>
            <div id="loginStep1" style="display: block;">
              <div class="form-group">
                <input type="email" id="email" placeholder="demo@zytrack.com" value="">
              </div>
              <button class="btn btn-primary" onclick="requestOTP()" style="width: 100%;">Login</button>
              <div id="emailError" class="error"></div>
            </div>
            <div id="loginStep2" style="display: none;">
              <div class="form-group">
                <label for="otp">Enter OTP</label>
                <input type="text" id="otp" placeholder="123456" maxlength="6">
                <div style="font-size: 12px; color: #ccc; margin-top: 4px;">
                  Check your email for the 6-digit code
                </div>
              </div>
              <div class="button-group">
                <button class="btn btn-primary" onclick="verifyOTP()" style="flex: 1;">Continue login</button>
              </div>
              <div style="text-align: center; margin-top: 16px; font-size: 12px; color: #aaa;">
                Logging in using <span id="currentEmailDisplay"></span><br>
                <a href="#" onclick="backToEmail()" style="color: #007acc; text-decoration: none;">Not you?</a>
              </div>
              <div id="otpError" class="error"></div>
            </div>
          </div>
        \`;
      }
    }
  </script>
</body>
</html>`;
  }

  private setupMainWindowIPC(): void {
    const { ipcMain } = require('electron');

    // OTP-based login handlers
    ipcMain.handle('request-otp', async (event: any, data: any) => {
      try {
        const result = await this.authService.requestLoginOTP(data.email);
        return result;
      } catch (error) {
        return { success: false, error: 'Failed to request OTP' };
      }
    });

    ipcMain.handle('verify-otp', async (event: any, data: any) => {
      try {
        console.log('Backend: Verifying OTP for', data.email);
        const result = await this.authService.verifyOTP(data.email, data.otp);
        console.log('Backend: OTP verification result', result);
        
        if (result.success) {
          console.log('Backend: OTP verification successful, updating tray menu');
          await this.updateTrayMenu();
          console.log('Backend: Tray menu updated');
          
          // Verify the token was actually saved
          const savedToken = await this.authService.getToken();
          const savedUserId = await this.authService.getUserId();
          const isAuthenticated = await this.authService.isAuthenticated();
          
          console.log('Backend: Token saved check:', {
            hasToken: !!savedToken,
            hasUserId: !!savedUserId,
            isAuthenticated: isAuthenticated,
            tokenLength: savedToken ? savedToken.length : 0
          });
        }
        return result;
      } catch (error) {
        console.error('Backend: OTP verification error:', error);
        return { success: false, error: 'OTP verification failed' };
      }
    });

    // Legacy login handler (kept for backward compatibility)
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

    ipcMain.handle('stop-tracking', async () => {
      this.stopTracking();
      await this.updateTrayMenu();
      return { success: true };
    });

    ipcMain.handle('logout', async () => {
      await this.logout();
      // Show main window with login interface after logout
      if (!this.mainWindow || this.mainWindow.isDestroyed()) {
        this.createMainWindow();
      } else {
        this.mainWindow.show();
        this.mainWindow.focus();
        // Refresh window content to show login interface
        const mainHTML = this.createMainWindowHTML();
        this.mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(mainHTML)}`);
      }
      return { success: true };
    });

    ipcMain.handle('show-debug', async () => {
      this.showDebugWindow();
      return { success: true };
    });

    // Screenshot gallery handlers
    ipcMain.handle('get-recent-screenshots', async () => {
      try {
        console.log('🖼️ Fetching recent screenshots...');
        const result = await this.screenshotGalleryService.getRecentScreenshots();
        console.log('🖼️ Screenshots fetched:', result.success ? `${result.data.count} screenshots` : result.error);
        return result;
      } catch (error: any) {
        console.error('❌ Error fetching recent screenshots:', error);
        return {
          success: false,
          message: 'Failed to fetch screenshots',
          data: { userId: '', screenshots: [], count: 0 },
          error: error.message
        };
      }
    });

    ipcMain.handle('download-screenshot-image', async (event: any, fileUrl: string) => {
      try {
        console.log('🖼️ Downloading screenshot image:', fileUrl);
        const imageBuffer = await this.screenshotGalleryService.downloadScreenshotImage(fileUrl);
        
        if (imageBuffer) {
          // Convert to base64 for transmission over IPC
          const dataUrl = this.screenshotGalleryService.arrayBufferToDataUrl(imageBuffer);
          console.log('✅ Screenshot image downloaded and converted to data URL');
          return { success: true, dataUrl };
        } else {
          return { success: false, error: 'Failed to download image' };
        }
      } catch (error: any) {
        console.error('❌ Error downloading screenshot image:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('download-thumbnail-image', async (event: any, thumbnailUrl: string) => {
      try {
        console.log('🖼️ Downloading thumbnail image:', thumbnailUrl);
        const imageBuffer = await this.screenshotGalleryService.downloadThumbnailImage(thumbnailUrl);
        
        if (imageBuffer) {
          // Convert to base64 for transmission over IPC
          const dataUrl = this.screenshotGalleryService.arrayBufferToDataUrl(imageBuffer);
          console.log('✅ Thumbnail image downloaded and converted to data URL');
          return { success: true, dataUrl };
        } else {
          return { success: false, error: 'Failed to download thumbnail' };
        }
      } catch (error: any) {
        console.error('❌ Error downloading thumbnail image:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('download-all-thumbnails', async (event: any, screenshots: any[]) => {
      try {
        console.log('🖼️ Downloading all thumbnails for', screenshots.length, 'screenshots');
        
        // Extract thumbnail URLs from screenshots
        const thumbnailUrls = screenshots
          .map(screenshot => screenshot.thumbnail_url)
          .filter(url => url); // Filter out null/undefined URLs
        
        if (thumbnailUrls.length === 0) {
          return { success: true, thumbnails: {} };
        }

        const thumbnailData = await this.screenshotGalleryService.downloadMultipleThumbnails(thumbnailUrls);
        
        // Convert all ArrayBuffers to data URLs
        const thumbnails: { [url: string]: string } = {};
        Object.entries(thumbnailData).forEach(([url, buffer]) => {
          if (buffer) {
            thumbnails[url] = this.screenshotGalleryService.arrayBufferToDataUrl(buffer);
          }
        });

        console.log('✅ All thumbnails downloaded and converted to data URLs');
        return { success: true, thumbnails };
      } catch (error: any) {
        console.error('❌ Error downloading all thumbnails:', error);
        return { success: false, error: error.message, thumbnails: {} };
      }
    });

    ipcMain.handle('clear-thumbnail-cache', async () => {
      console.log('🗑️ Clearing thumbnail cache');
      return { success: true };
    });

    ipcMain.handle('download-full-resolution-image', async (event: any, fileUrl: string) => {
      try {
        console.log('🖼️ Downloading full resolution image:', fileUrl);
        const imageBuffer = await this.screenshotGalleryService.downloadFullResolutionImage(fileUrl);
        
        if (imageBuffer) {
          // Convert to base64 for transmission over IPC
          const dataUrl = this.screenshotGalleryService.arrayBufferToDataUrl(imageBuffer);
          console.log('✅ Full resolution image downloaded and converted to data URL');
          return { success: true, dataUrl };
        } else {
          return { success: false, error: 'Failed to download full resolution image' };
        }
      } catch (error: any) {
        console.error('❌ Error downloading full resolution image:', error);
        return { success: false, error: error.message };
      }
    });

    ipcMain.handle('get-status', async () => {
      const isAuth = await this.authService.isAuthenticated();
      return {
        isAuthenticated: isAuth,
        isTracking: this.isTracking
      };
    });

    ipcMain.handle('get-auth-status', async () => {
      const isAuth = await this.authService.isAuthenticated();
      return {
        isAuthenticated: isAuth
      };
    });

    ipcMain.handle('get-current-user', async () => {
      try {
        const userInfo = await this.authService.getCurrentUser();
        return userInfo;
      } catch (error) {
        console.error('Error getting current user:', error);
        return null;
      }
    });

    ipcMain.handle('get-queue-status', async () => {
      return this.uploadService.getQueueStatus();
    });

    // Window resizing IPC handlers for screenshot modal
    ipcMain.handle('expand-window-for-screenshot', async () => {
      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        // Store original maximized state and size if not already stored
        if (!this.originalWindowSize) {
          this.wasMaximized = this.mainWindow.isMaximized();
          const bounds = this.mainWindow.getBounds();
          this.originalWindowSize = { width: bounds.width, height: bounds.height };
        }
        
        // Maximize the window for better screenshot viewing
        this.mainWindow.maximize();
        
        return { success: true };
      }
      return { success: false, error: 'No main window available' };
    });

    ipcMain.handle('restore-window-size', async () => {
      if (this.mainWindow && !this.mainWindow.isDestroyed() && this.originalWindowSize) {
        // Restore to previous maximized state or original size
        if (this.wasMaximized) {
          this.mainWindow.maximize();
        } else {
          this.mainWindow.unmaximize();
          this.mainWindow.setSize(this.originalWindowSize.width, this.originalWindowSize.height);
          this.mainWindow.center(); // Center the restored window
        }
        
        // Clear stored size and state
        this.originalWindowSize = null;
        this.wasMaximized = false;
        
        return { success: true };
      }
      return { success: false, error: 'No original size stored or window unavailable' };
    });

    // Debug IPC handlers (existing ones)
    ipcMain.handle('get-api-config', async () => {
      return {
        apiBaseUrl: process.env.API_BASE_URL || 'https://api.zytrack.com',
        nodeEnv: process.env.NODE_ENV,
        useRealApi: process.env.USE_REAL_API === 'true',
        isDev: process.env.NODE_ENV === 'development' || process.argv.includes('--dev')
      };
    });

    // Debug IPC handlers (existing ones)
    ipcMain.handle('test-token-validation', async () => {
      console.log('🧪 Testing token validation...');
      try {
        const isValid = await this.authService.checkToken();
        const token = await this.authService.getToken();
        const userId = await this.authService.getUserId();
        return { 
          success: true, 
          isValid, 
          hasToken: !!token,
          hasUserId: !!userId,
          tokenLength: token ? token.length : 0
        };
      } catch (error: any) {
        console.error('Token validation test failed:', error);
        return { success: false, error: error.message };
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

  private async updateTrayMenu(): Promise<void> {
    if (!this.tray) return;

    const isAuthenticated = await this.authService.isAuthenticated();
    
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Zytrack',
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
        label: this.isTracking ? 'Stop Tracking' : 'Start Tracking',
        click: () => {
          if (this.isTracking) {
            this.stopTracking();
          } else {
            this.startTracking();
          }
        },
        enabled: isAuthenticated
      },
      { type: 'separator' },
      {
        label: 'Show Debug Info',
        click: () => this.showDebugWindow()
      },
      {
        label: 'Logout',
        click: async () => {
          await this.logout();
        },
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
    this.tray.setToolTip(`Zytrack - ${this.isTracking ? 'Tracking' : 'Idle'}`);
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
      
      await this.updateTrayMenu();
      
    } catch (error) {
      console.error('❌ Error during auth check:', error);
      // Still create main window even if auth check fails
      if (!this.mainWindow || this.mainWindow.isDestroyed()) {
        this.createMainWindow();
      }
    }
  }

  private async startTracking(): Promise<void> {
    console.log('🚀 Starting screenshot tracking...');
    
    this.isTracking = true;
    this.screenshotInterval = setInterval(async () => {
      await this.captureAndUpload();
    }, 10000); // Fixed 10 second interval

    // Take first screenshot immediately
    await this.captureAndUpload();
    
    await this.updateTrayMenu();
    console.log('✅ Tracking started');
  }

  private stopTracking(): void {
    this.isTracking = false;
    if (this.screenshotInterval) {
      clearInterval(this.screenshotInterval);
      this.screenshotInterval = null;
    }
    console.log('Tracking stopped');
  }

  private async captureAndUpload(): Promise<void> {
    try {
      console.log('📸 Starting capture and upload...');
      const screenshotPath = await this.screenshotService.capture();
      console.log('📸 Screenshot captured:', screenshotPath);
      
      // Use a default user ID for testing when not authenticated
      let userId = await this.authService.getUserId();
      if (!userId) {
        userId = 'test-user-123'; // Default user ID for testing
        console.log('👤 Using default test user ID:', userId);
      } else {
        console.log('👤 User ID:', userId);
      }
      
      if (screenshotPath && userId) {
        console.log('⬆️ Starting upload...');
        const uploadResult = await this.uploadService.upload(screenshotPath, userId);
        console.log('⬆️ Upload result:', uploadResult);
        
        if (uploadResult) {
          console.log('✅ Screenshot captured and uploaded successfully');
          
          // Refresh gallery to show new screenshot
          this.refreshMainWindowGallery();
        } else {
          console.log('❌ Upload failed');
        }
      } else {
        console.log('❌ Missing screenshot path or user ID');
        console.log('Screenshot path:', screenshotPath);
        console.log('User ID:', userId);
      }
    } catch (error) {
      console.error('❌ Error capturing/uploading screenshot:', error);
    }
  }

  private async logout(): Promise<void> {
    this.stopTracking();
    await this.authService.logout();
    await this.updateTrayMenu();
    
    // Ensure main window is shown with login interface
    if (!this.mainWindow || this.mainWindow.isDestroyed()) {
      this.createMainWindow();
    } else {
      this.mainWindow.show();
      this.mainWindow.focus();
    }
  }

  private refreshMainWindowGallery(): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      console.log('🔄 Triggering incremental gallery update after upload');
      this.mainWindow.webContents.executeJavaScript(`
        if (typeof updateGalleryWithNewScreenshot === 'function') {
          updateGalleryWithNewScreenshot();
        }
      `).catch(error => {
        console.error('Error updating gallery incrementally:', error);
      });
    }
  }
}

// Initialize the app
console.log('🚀 Starting Zytrack application...');
const mainApp = new MainApp();
