// Initialization script — runs after all modules are loaded
// Performs legacy data migration and renders the user selection screen,
// then resumes the last user (and any in-progress review session) saved
// before an OS-initiated reload, and arms the iOS white-screen workaround

migrateLegacy();
renderUserList();
resumeApp();
watchForWhiteScreen();
