const { SendHtmlEmail } = require('./email');

const REIMBURSEMENTS_URL = 'https://clearance.austinjamaat.org/reimbursements';

const OFFICER_EMAILS = [
    'mmalbari@gmail.com',
    'huzefa.sanjeliwala@gmail.com',
    'hskarachiwala@gmail.com',
    'shabbir.imran@gmail.com',
];

const UMOOR_LEAD_EMAILS = {
    Dakhiliyah: 'ali.amijee@gmail.com',
    Kharejiyah: 'jamaliammar7@gmail.com',
    Iqtesadiyah: 'mustafa.yahya@gmail.com',
    'Marafiq Burhaniyah': 'ali.m.arastu@gmail.com',
    Sehat: 'hmalbari@gmail.com',
    Amlaak: 'murtazac@gmail.com',
    'Mawarid Bashariyah': 'murtaza.rawat@gmail.com',
};

const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function reimbursementRecipients(filerEmail, umoor) {
    const all = [filerEmail, UMOOR_LEAD_EMAILS[umoor], ...OFFICER_EMAILS].filter(Boolean);
    return [...new Map(all.map((email) => [email.toLowerCase(), email])).values()];
}

const formatDate = (date) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function detailRow(label, value) {
    return `
        <tr>
            <td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:11px;font-weight:bold;color:#CE9C01;text-transform:uppercase;letter-spacing:1px;vertical-align:top;width:38%;">${label}</td>
            <td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:15px;color:#00203D;vertical-align:top;white-space:pre-wrap;word-break:break-word;">${escapeHtml(value)}</td>
        </tr>`;
}

function reimbursementEmail(request) {
    const subject = `Reimbursement Requested for Umoor ${request.umoor}`;
    const amount = `$${request.amount.toFixed(2)}`;
    const receiptNote = request.receiptCheck === 'verified'
        ? 'The receipt has been verified.'
        : 'This receipt requires manual verification.';

    const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f5f5f5;font-family:'PT Sans',Arial,sans-serif;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f5f5;padding:32px 16px;">
        <tr>
            <td align="center">
                <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
                    <tr>
                        <td style="background-color:#00203D;border-radius:12px 12px 0 0;padding:24px 32px;text-align:center;">
                            <h1 style="margin:0;font-family:Georgia,serif;font-size:22px;color:#CE9C01;letter-spacing:1px;">Anjuman-e-Burhani</h1>
                            <p style="margin:6px 0 0;font-size:13px;color:#ffffff;">${escapeHtml(subject)}</p>
                        </td>
                    </tr>
                    <tr>
                        <td style="background-color:#ffffff;padding:32px;border-radius:0 0 12px 12px;">
                            <p style="margin:0 0 20px;text-align:center;font-size:32px;font-weight:bold;color:#00203D;">${amount}</p>
                            <table width="100%" cellpadding="0" cellspacing="0">${[
                                detailRow('Requested by', request.memberName),
                                detailRow('Umoor', request.umoor),
                                detailRow('Category', request.subcategory),
                                detailRow('Purchase date', formatDate(request.purchaseDate)),
                                detailRow('Description', request.description),
                            ].join('')}
                            </table>
                            <p style="margin:28px 0 0;text-align:center;">
                                <a href="${REIMBURSEMENTS_URL}" style="display:inline-block;background-color:#00203D;color:#CE9C01;font-size:15px;font-weight:bold;text-decoration:none;padding:14px 28px;border-radius:8px;">View Reimbursements</a>
                            </p>
                            <p style="margin:24px 0 0;text-align:center;font-size:13px;color:#00203D;">${receiptNote}</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;

    return { subject, html };
}

async function sendReimbursementEmail(request, filerEmail) {
    const { EMAIL_SENDER, EMAIL_APP_PASSWORD } = process.env;
    if (!EMAIL_SENDER || !EMAIL_APP_PASSWORD) return;

    const { subject, html } = reimbursementEmail(request);
    const recipients = reimbursementRecipients(filerEmail, request.umoor);
    await SendHtmlEmail(EMAIL_SENDER, EMAIL_APP_PASSWORD, recipients, subject, html);
}

module.exports = {
    reimbursementRecipients,
    reimbursementEmail,
    sendReimbursementEmail,
};
