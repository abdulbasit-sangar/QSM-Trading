// Test-only environment. These values are never used outside automated tests
// and the database is an in-memory instance created by the test suite.
process.env.NODE_ENV = "test";
process.env.MONGODB_URI =
  process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/qsm_trading_test";
process.env.CSRF_SECRET =
  process.env.CSRF_SECRET ?? "test-only-csrf-secret-at-least-32-characters";
process.env.CORS_ORIGINS = process.env.CORS_ORIGINS ?? "http://localhost:5173";
process.env.BCRYPT_ROUNDS = process.env.BCRYPT_ROUNDS ?? "10";
process.env.LOGIN_RATE_LIMIT_MAX = process.env.LOGIN_RATE_LIMIT_MAX ?? "1000";
