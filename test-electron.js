const { app, BrowserWindow } = require('electron');

console.log('🧪 Testing basic Electron functionality...');

app.whenReady().then(() => {
  console.log('✅ Electron app ready');
  
  const win = new BrowserWindow({
    width: 400,
    height: 300,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  win.loadURL('data:text/html,<h1>Electron Test - Working!</h1><p>If you see this, Electron is working correctly.</p>');
  
  console.log('✅ Test window created');
});

app.on('window-all-closed', () => {
  app.quit();
});

console.log('🧪 Electron test script loaded');
