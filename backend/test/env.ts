// Test environment. TEST_DATABASE_URL (environment or backend/.env) points at a database the tests may drop and
// recreate; without it, the login of DATABASE_URL in backend/.env with the database ieee_test.
import { testDatabaseUrl } from './test-db';

process.env.NODE_ENV = 'test';
process.env.ACCESS_LOG ??= 'false'; // quiet test output (the access log itself is tested in architecture.e2e-spec)
process.env.DATABASE_URL = testDatabaseUrl('TEST_DATABASE_URL', 'ieee_test', 'postgresql://postgres@localhost:5432/ieee_test');
process.env.JWT_ACCESS_SECRET = 'tst-acc-Q7vN2kLp9xR4wZ8mB3cF6hJ1sD5gT0yE';
process.env.JWT_SIGNUP_SECRET = 'tst-sgn-H4jK8nP2qW6eR9tY3uI7oA1sD5fG0zXc';
process.env.OTP_SECRET = 'tst-otp-M3bV7cX1zL5kJ9hG2fD6sA0pO4iU8yTr';
process.env.PII_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.OTP_RESEND_SEC = '1';
process.env.OTP_MAX_PER_HOUR = '50';
process.env.SMS_DRIVER = 'console';
process.env.MAIL_DRIVER = 'console';
process.env.STORAGE_DRIVER = 'local';
process.env.LOCAL_STORAGE_DIR = '/tmp/ieee-test-uploads';
process.env.PUBLIC_FILES_URL = 'http://localhost:3000/files';
process.env.IP_BLOCK_MAX_FAILURES = '100000'; // all tests come from 127.0.0.1; security.e2e-spec tests IP blocks with its own limits
process.env.OTP_MAX_PER_IP_HOUR = '0'; // every test request comes from 127.0.0.1; hardening.e2e-spec tests the limit with its own value
process.env.OTP_MAX_SMS_PER_DAY = '0';
process.env.PRIVATE_STORAGE_DIR = '/tmp/ieee-test-private';
// not the developer's own site from backend/.env: tests must not send revalidations to a running dev server
// (frontend.e2e-spec points it at a receiver of its own)
process.env.FRONTEND_REVALIDATE_URL = '';
process.env.FRONTEND_REVALIDATE_SECRET = 'tst-rv-K9mQ2xW7pL4nB8vC1zR5tY3hJ6gF0dSa';
