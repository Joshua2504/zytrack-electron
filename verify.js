#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('🔍 ZyTrack Electron - Project Verification\n');

// Check if all required files exist
const requiredFiles = [
  'package.json',
  'tsconfig.json',
  'src/index.ts',
  'src/main/index.ts',
  'src/services/auth.service.ts',
  'src/services/screenshot.service.ts',
  'src/services/upload.service.ts',
  'src/services/mock-api.service.ts'
];

let allFilesExist = true;

console.log('📁 Checking required files:');
requiredFiles.forEach(file => {
  const exists = fs.existsSync(file);
  console.log(`   ${exists ? '✅' : '❌'} ${file}`);
  if (!exists) allFilesExist = false;
});

// Check if build directory exists
const buildExists = fs.existsSync('dist');
console.log(`\n🏗️  Build status:`);
console.log(`   ${buildExists ? '✅' : '❌'} dist/ directory exists`);

if (buildExists) {
  const builtFiles = ['dist/index.js', 'dist/main/index.js'];
  builtFiles.forEach(file => {
    const exists = fs.existsSync(file);
    console.log(`   ${exists ? '✅' : '❌'} ${file}`);
  });
}

// Check package.json scripts
console.log(`\n📜 Available scripts:`);
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
Object.keys(pkg.scripts).forEach(script => {
  console.log(`   ✅ npm run ${script}`);
});

// Check dependencies
console.log(`\n📦 Key dependencies:`);
const keyDeps = ['electron', 'axios', 'keytar', 'screenshot-desktop', 'form-data', 'electron-updater'];
keyDeps.forEach(dep => {
  const hasReg = pkg.dependencies && pkg.dependencies[dep];
  const hasDev = pkg.devDependencies && pkg.devDependencies[dep];
  const exists = hasReg || hasDev;
  console.log(`   ${exists ? '✅' : '❌'} ${dep} ${exists ? '(' + (hasReg ? 'prod' : 'dev') + ')' : ''}`);
});

console.log(`\n🎯 Project Status:`);
if (allFilesExist && buildExists) {
  console.log('   ✅ Project is ready!');
  console.log('\n🚀 Quick Start:');
  console.log('   npm run dev    # Development mode with mock API');
  console.log('   npm start      # Production mode');
  console.log('\n🔑 Test Login:');
  console.log('   Email: demo@zytrack.com');
  console.log('   Password: demo123');
} else {
  console.log('   ❌ Project needs setup');
  console.log('\n🔧 Run these commands:');
  console.log('   npm install');
  console.log('   npm run build');
}

console.log('\n📖 See SETUP.md for detailed instructions');
