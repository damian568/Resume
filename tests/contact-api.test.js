'use strict';
// Tests for the Vercel serverless function in api/contact.js.
// nodemailer is mocked, so no email is ever sent.
const { test, describe, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');
const handler = require('../api/contact');

const SMTP_ENV = {
  SMTP_HOST: 'smtp.example.test',
  SMTP_PORT: '587',
  SMTP_USER: 'sender@example.test',
  SMTP_PASS: 'secret',
  CONTACT_RECIPIENT: 'owner@example.test',
};

const VALID_BODY = {
  name: 'Jane Doe',
  email: 'jane@example.test',
  subject: 'Job offer',
  message: 'Hi Damyan, let us talk.',
};

function createRes() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

async function call(req) {
  const res = createRes();
  await handler({ method: 'POST', ...req }, res);
  return res;
}

let savedEnv;
let sentMail;
let transportOptions;

beforeEach(() => {
  savedEnv = { ...process.env };
  Object.assign(process.env, SMTP_ENV);
  sentMail = [];
  transportOptions = null;
  mock.method(nodemailer, 'createTransport', (options) => {
    transportOptions = options;
    return {
      sendMail: async (mail) => {
        sentMail.push(mail);
        return { messageId: 'test' };
      },
    };
  });
});

afterEach(() => {
  process.env = savedEnv;
  mock.restoreAll();
});

describe('POST /api/contact', () => {
  test('rejects methods other than POST with 405', async () => {
    const res = await call({ method: 'GET' });
    assert.equal(res.statusCode, 405);
    assert.equal(res.body.success, false);
  });

  for (const field of ['name', 'email', 'message']) {
    test(`requires the ${field} field`, async () => {
      const res = await call({ body: { ...VALID_BODY, [field]: '   ' } });
      assert.equal(res.statusCode, 422);
      assert.equal(res.body.message, 'Please fill in all fields.');
    });
  }

  test('treats a missing body as empty input', async () => {
    const res = await call({ body: undefined });
    assert.equal(res.statusCode, 422);
  });

  test('ignores non-string values', async () => {
    const res = await call({ body: { ...VALID_BODY, name: { $ne: '' } } });
    assert.equal(res.statusCode, 422);
  });

  for (const field of ['name', 'email', 'subject']) {
    test(`blocks header injection via newlines in ${field}`, async () => {
      const value = field === 'email' ? 'a@b.test\r\nBcc: victim@x.test' : 'Line\nBcc: victim@x.test';
      const res = await call({ body: { ...VALID_BODY, [field]: value } });
      assert.equal(res.statusCode, 422);
      assert.equal(res.body.message, 'Invalid input.');
      assert.equal(sentMail.length, 0);
    });
  }

  for (const email of ['not-an-email', 'a@b', 'a b@c.test', '@example.test']) {
    test(`rejects invalid email "${email}"`, async () => {
      const res = await call({ body: { ...VALID_BODY, email } });
      assert.equal(res.statusCode, 422);
      assert.equal(res.body.message, 'Please enter a valid email address.');
    });
  }

  test('rejects messages over 5000 characters', async () => {
    const res = await call({ body: { ...VALID_BODY, message: 'x'.repeat(5001) } });
    assert.equal(res.statusCode, 422);
    assert.equal(res.body.message, 'Message is too long.');
  });

  test('accepts a message of exactly 5000 characters', async () => {
    const res = await call({ body: { ...VALID_BODY, message: 'x'.repeat(5000) } });
    assert.equal(res.statusCode, 200);
  });

  test('rejects subjects over 150 characters', async () => {
    const res = await call({ body: { ...VALID_BODY, subject: 's'.repeat(151) } });
    assert.equal(res.statusCode, 422);
    assert.equal(res.body.message, 'Subject is too long.');
  });

  test('returns 500 when SMTP is not configured', async () => {
    delete process.env.SMTP_PASS;
    const res = await call({ body: VALID_BODY });
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, 'Mail is not configured yet on this server.');
    assert.equal(sentMail.length, 0);
  });

  test('sends the email and returns 200 on success', async () => {
    const res = await call({ body: VALID_BODY });

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { success: true, message: 'Thanks, Jane Doe! Your message has been sent.' });

    assert.equal(sentMail.length, 1);
    const mail = sentMail[0];
    assert.equal(mail.to, SMTP_ENV.CONTACT_RECIPIENT);
    assert.equal(mail.replyTo, VALID_BODY.email);
    assert.equal(mail.from, `"Portfolio Contact Form" <${SMTP_ENV.SMTP_USER}>`);
    assert.equal(mail.subject, 'Portfolio contact form: Job offer');
    assert.match(mail.text, /Name: Jane Doe\n/);
    assert.match(mail.text, /Email: jane@example\.test\n/);
    assert.match(mail.text, /Subject: Job offer\n/);
    assert.match(mail.text, /Message:\nHi Damyan, let us talk\.\n$/);
  });

  test('trims surrounding whitespace before sending', async () => {
    await call({ body: { ...VALID_BODY, name: '  Jane Doe  ', email: ' jane@example.test ' } });
    assert.equal(sentMail[0].replyTo, 'jane@example.test');
    assert.match(sentMail[0].text, /Name: Jane Doe\n/);
  });

  test('uses a fallback subject when none is given', async () => {
    await call({ body: { ...VALID_BODY, subject: '' } });
    assert.equal(sentMail[0].subject, 'Portfolio contact form - message from Jane Doe');
    assert.doesNotMatch(sentMail[0].text, /Subject:/);
  });

  test('uses STARTTLS on port 587 and implicit TLS on port 465', async () => {
    await call({ body: VALID_BODY });
    assert.equal(transportOptions.port, 587);
    assert.equal(transportOptions.secure, false);

    process.env.SMTP_PORT = '465';
    await call({ body: VALID_BODY });
    assert.equal(transportOptions.port, 465);
    assert.equal(transportOptions.secure, true);
    assert.deepEqual(transportOptions.auth, { user: SMTP_ENV.SMTP_USER, pass: SMTP_ENV.SMTP_PASS });
  });

  test('returns 500 with a friendly message when SMTP fails', async (t) => {
    nodemailer.createTransport.mock.mockImplementation(() => ({
      sendMail: async () => { throw new Error('connection refused'); },
    }));
    t.mock.method(console, 'error', () => {});

    const res = await call({ body: VALID_BODY });

    assert.equal(res.statusCode, 500);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /something went wrong/);
    assert.equal(console.error.mock.callCount(), 1);
  });
});
