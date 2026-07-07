// Check process type and available globals
console.log('process.type:', process.type);
console.log('process.versions.electron:', process.versions.electron);

// Try different ways to get electron
try {
  // Method 1: Check if electron is already available as internal module
  const electron = process.type === 'browser' 
    ? require('electron') 
    : null;
  console.log('Method 1 - electron:', typeof electron);
} catch(e) {
  console.log('Method 1 error:', e.message);
}

// Method 2: Try to access via process binding
console.log('process.electronBinding available:', typeof process.electronBinding);

// If we're in main process, app should be available
if (process.type === 'browser') {
  // We're in main process - use internal electron
  const { app, BrowserWindow } = require('electron');
  console.log('In main process, app:', app);
  
  app.whenReady().then(() => {
    console.log('App ready!');
    app.quit();
  });
} else {
  console.log('Not in browser/main process, type:', process.type);
}
