// Every test starts with empty browser storage: settings and learned corrections stored by one
// test (through Capacitor Preferences, i.e. localStorage) must not change the next one.
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
