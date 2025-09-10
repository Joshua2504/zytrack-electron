import { app, BrowserWindow } from 'electron';

console.log('🔍 Zytrack - Minimal Test Version');

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  console.log('📱 Creating window...');
  
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    title: 'Zytrack - Test Window',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    show: true
  });

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Zytrack</title>
      <style>
        body { 
          font-family: system-ui; 
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white; 
          margin: 0; 
          padding: 40px; 
          text-align: center; 
        }
        h1 { font-size: 3em; margin-bottom: 20px; }
        p { font-size: 1.2em; opacity: 0.9; }
        .status { 
          background: rgba(255,255,255,0.1); 
          padding: 20px; 
          border-radius: 10px; 
          margin: 20px 0; 
        }
      </style>
    </head>
    <body>
      <h1>🎯 Zytrack is Running!</h1>
      <div class="status">
        <p><strong>Status:</strong> Application loaded successfully</p>
        <p><strong>Platform:</strong> ${process.platform}</p>
        <p><strong>Version:</strong> 1.0.0</p>
      </div>
      <p>The main application window is now visible.</p>
      <p>This confirms that Electron and the UI are working correctly.</p>
    </body>
    </html>
  `;

  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  
  mainWindow.webContents.openDevTools(); // Open dev tools for debugging
  
  console.log('✅ Window created and loaded');
}

app.whenReady().then(() => {
  console.log('✅ App ready, creating window...');
  createWindow();
});

app.on('window-all-closed', () => {
  console.log('🪟 All windows closed');
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  console.log('🔄 App activated');
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

console.log('✅ Electron app setup complete');
