const { app, BrowserWindow } = require('electron');

console.log('🔍 Testing Zytrack main application...');

// Add error handling before importing
process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught Exception:', error);
  console.error('Stack:', error.stack);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled Rejection:', reason);
});

try {
  console.log('📦 Importing MainApp...');
  const { MainApp } = require('./dist/main/index');
  
  console.log('✅ MainApp imported successfully');
  console.log('🚀 Creating MainApp instance...');
  
  const mainApp = new MainApp();
  console.log('✅ MainApp instance created');
  
} catch (error) {
  console.error('❌ Error during import/creation:', error);
  console.error('Stack:', error.stack);
}
