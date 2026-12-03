'use strict';
// Browser-side contact form (JS/contact.js) with a mocked fetch.
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadPage, runScript, fireDOMContentLoaded } = require('./helpers/dom');

let window;
let document;
let requests;
let respond;

function fillForm(values) {
  for (const [name, value] of Object.entries(values)) {
    document.querySelector(`#contact-form-el [name="${name}"]`).value = value;
  }
}

async function submit() {
  const form = document.getElementById('contact-form-el');
  form.dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
  // Let the async handler (fetch + json) settle.
  await new Promise((resolve) => setTimeout(resolve, 0));
}

const status = () => document.getElementById('form-status');
const submitButton = () => document.querySelector('#contact-form-el button[type="submit"]');

beforeEach(() => {
  window = loadPage();
  document = window.document;
  requests = [];
  respond = async () => ({ json: async () => ({ success: true, message: 'Thanks!' }) });
  window.fetch = async (url, options) => {
    requests.push({ url, options });
    return respond();
  };
  window.syncContactFormHeight = () => {};
  runScript(window, 'JS/contact.js');
  fireDOMContentLoaded(window);
});

describe('contact form', () => {
  test('posts the form fields as JSON to /api/contact', async () => {
    fillForm({ name: 'Jane', email: 'jane@example.test', subject: 'Hi', message: 'Hello!' });
    await submit();

    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, '/api/contact');
    assert.equal(requests[0].options.method, 'POST');
    assert.equal(requests[0].options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(requests[0].options.body), {
      name: 'Jane', email: 'jane@example.test', subject: 'Hi', message: 'Hello!',
    });
  });

  test('shows the success message and clears the form', async () => {
    fillForm({ name: 'Jane', email: 'jane@example.test', message: 'Hello!' });
    await submit();

    assert.equal(status().textContent, 'Thanks!');
    assert.ok(status().classList.contains('success'));
    assert.equal(document.querySelector('[name="name"]').value, '');
    assert.equal(submitButton().disabled, false);
  });

  test('shows the server error and keeps what the user typed', async () => {
    respond = async () => ({ json: async () => ({ success: false, message: 'Please enter a valid email address.' }) });
    fillForm({ name: 'Jane', email: 'bad', message: 'Hello!' });
    await submit();

    assert.equal(status().textContent, 'Please enter a valid email address.');
    assert.ok(status().classList.contains('error'));
    assert.equal(document.querySelector('[name="name"]').value, 'Jane');
  });

  test('shows a network error when the request fails', async () => {
    respond = async () => { throw new TypeError('Failed to fetch'); };
    fillForm({ name: 'Jane', email: 'jane@example.test', message: 'Hello!' });
    await submit();

    assert.match(status().textContent, /Network error/);
    assert.ok(status().classList.contains('error'));
    assert.equal(submitButton().disabled, false);
  });

  test('disables the button and shows "Sending..." while the request is in flight', async () => {
    let finish;
    respond = () => new Promise((resolve) => {
      finish = () => resolve({ json: async () => ({ success: true, message: 'Thanks!' }) });
    });
    fillForm({ name: 'Jane', email: 'jane@example.test', message: 'Hello!' });
    await submit();

    assert.equal(submitButton().disabled, true);
    assert.equal(status().textContent, 'Sending...');

    finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(submitButton().disabled, false);
  });
});
