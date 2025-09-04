const { app, BrowserWindow } = require('electron');

console.log('🧪 Testing service imports individually...');

async function testServices() {
  console.log('1️⃣ Testing basic imports...');
  
  try {
    console.log('Testing axios import...');
    const axios = require('axios');
    console.log('✅ axios imported successfully');
  } catch (error) {
    console.error('❌ axios import failed:', error.message);
  }

  try {
    console.log('Testing keytar import...');
    const keytar = require('keytar');
    console.log('✅ keytar imported successfully');
  } catch (error) {
    console.error('❌ keytar import failed:', error.message);
  }

  try {
    console.log('Testing screenshot-desktop import...');
    const screenshot = require('screenshot-desktop');
    console.log('✅ screenshot-desktop imported successfully');
  } catch (error) {
    console.error('❌ screenshot-desktop import failed:', error.message);
  }

  try {
    console.log('Testing form-data import...');
    const FormData = require('form-data');
    console.log('✅ form-data imported successfully');
  } catch (error) {
    console.error('❌ form-data import failed:', error.message);
  }

  console.log('2️⃣ Testing service class imports...');
  
  try {
    console.log('Testing AuthService import...');
    const { AuthService } = require('./dist/services/auth.service');
    console.log('✅ AuthService imported successfully');
    
    console.log('Creating AuthService instance...');
    const authService = new AuthService();
    console.log('✅ AuthService instance created successfully');
  } catch (error) {
    console.error('❌ AuthService failed:', error.message);
    console.error('Stack:', error.stack);
  }

  try {
    console.log('Testing ScreenshotService import...');
    const { ScreenshotService } = require('./dist/services/screenshot.service');
    console.log('✅ ScreenshotService imported successfully');
    
    console.log('Creating ScreenshotService instance...');
    const screenshotService = new ScreenshotService();
    console.log('✅ ScreenshotService instance created successfully');
  } catch (error) {
    console.error('❌ ScreenshotService failed:', error.message);
    console.error('Stack:', error.stack);
  }

  try {
    console.log('Testing UploadService import...');
    const { UploadService } = require('./dist/services/upload.service');
    console.log('✅ UploadService imported successfully');
    
    console.log('Creating UploadService instance...');
    const uploadService = new UploadService();
    console.log('✅ UploadService instance created successfully');
  } catch (error) {
    console.error('❌ UploadService failed:', error.message);
    console.error('Stack:', error.stack);
  }

  console.log('3️⃣ Testing MainApp import...');
  
  try {
    console.log('Testing MainApp import...');
    const { MainApp } = require('./dist/main/index');
    console.log('✅ MainApp imported successfully');
    
    console.log('Creating MainApp instance...');
    const mainApp = new MainApp();
    console.log('✅ MainApp instance created successfully');
  } catch (error) {
    console.error('❌ MainApp failed:', error.message);
    console.error('Stack:', error.stack);
  }
}

app.whenReady().then(async () => {
  console.log('🚀 Electron ready, running service tests...');
  await testServices();
  
  // Create a simple window to show results
  const win = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  win.loadURL('data:text/html,<h1>Service Test Complete</h1><p>Check the console for results.</p>');
  win.webContents.openDevTools();
});

console.log('✅ Service test script loaded');
