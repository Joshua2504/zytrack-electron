import { MainApp } from './main/index';

// Create and start the application
const app = new MainApp();

// Handle any uncaught exceptions
process.on('uncaughtException', (error: any) => {
  console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason: any, promise: any) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
