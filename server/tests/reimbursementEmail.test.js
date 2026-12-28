const { test } = require('node:test');
const assert = require('node:assert');

const { reimbursementRecipients, reimbursementEmail } = require('../utils/reimbursementEmail');

const request = {
    umoor: 'FMB',
    subcategory: 'Thaali',
    amount: 42.5,
    purchaseDate: '2026-01-31',
    memberName: 'Test <b>Member</b>',
    description: 'Rice & "spices"',
};

test('adds the lead only for the umoor that was requested', () => {
    const recipients = reimbursementRecipients('filer@example.com', 'Marafiq Burhaniyah');

    assert.strictEqual(recipients.length, 6);
    assert.ok(recipients.includes('ali.m.arastu@gmail.com'));
    assert.ok(!recipients.includes('hmalbari@gmail.com'));
});

test('sends to the filer and the officers once each', () => {
    assert.deepStrictEqual(reimbursementRecipients('filer@example.com', 'FMB'), [
        'filer@example.com',
        'mmalbari@gmail.com',
        'huzefa.sanjeliwala@gmail.com',
        'hskarachiwala@gmail.com',
        'shabbir.imran@gmail.com',
    ]);
    assert.strictEqual(reimbursementRecipients('MMalbari@gmail.com', 'FMB').length, 4);
});

test('builds the subject, escapes member input and links to the page', () => {
    const { subject, html } = reimbursementEmail(request);

    assert.strictEqual(subject, 'Reimbursement Requested for Umoor FMB');
    assert.match(html, /\$42\.50/);
    assert.match(html, /January 31, 2026/);
    assert.match(html, /Test &lt;b&gt;Member&lt;\/b&gt;/);
    assert.match(html, /Rice &amp; &quot;spices&quot;/);
    assert.match(html, /href="https:\/\/clearance\.austinjamaat\.org\/reimbursements"/);
});

test('ends with the receipt check result', () => {
    assert.match(reimbursementEmail({ ...request, receiptCheck: 'verified' }).html, /The receipt has been verified\./);
    assert.match(reimbursementEmail({ ...request, receiptCheck: 'invalid' }).html, /This receipt requires manual verification\./);
    assert.match(reimbursementEmail({ ...request, receiptCheck: 'failed' }).html, /This receipt requires manual verification\./);
    assert.match(reimbursementEmail(request).html, /This receipt requires manual verification\./);
});
