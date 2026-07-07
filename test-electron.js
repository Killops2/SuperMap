const electron = require('electron');
console.log('electron module:', electron);
console.log('electron.app:', electron.app);
console.log('typeof electron:', typeof electron);
console.log('keys:', Object.keys(electron));

if (electron.app) {
  electron.app.whenReady().then(() => {
    console.log('App is ready!');
    electron.app.quit();
  });
} else {
  console.log('app is undefined - this script must be run with electron, not node');
  process.exit(1);
}
