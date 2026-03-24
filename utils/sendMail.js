const https = require("https");
const nodemailer = require("nodemailer");
const { loadEnv, getEnvValue } = require("./env");

loadEnv();

function getMailtrapConfig() {
    return {
        token: getEnvValue("MAILTRAP_TOKEN") || getEnvValue("tokenmailtrap"),
        inboxId: getEnvValue("MAILTRAP_INBOX_ID") || getEnvValue("mailtrapInboxId"),
        fromEmail:
            getEnvValue("MAIL_FROM_EMAIL") ||
            getEnvValue("frommailtrap") ||
            getEnvValue("MAILTRAP_FROM_EMAIL") ||
            "admin@example.com",
        fromName: getEnvValue("MAIL_FROM_NAME") || "NNPTUD",
        smtpHost: getEnvValue("MAILTRAP_SMTP_HOST") || getEnvValue("hostmailtrap"),
        smtpPort: Number(getEnvValue("MAILTRAP_SMTP_PORT") || getEnvValue("portmailtrap") || 2525),
        smtpUser:
            getEnvValue("MAILTRAP_SMTP_USER") ||
            getEnvValue("Username") ||
            getEnvValue("usernamemailtrap"),
        smtpPass: getEnvValue("MAILTRAP_SMTP_PASS") || getEnvValue("passwordmailtrap")
    };
}

function createSmtpTransport(config) {
    if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
        return null;
    }

    return nodemailer.createTransport({
        host: config.smtpHost,
        port: config.smtpPort,
        secure: false,
        auth: {
            user: config.smtpUser,
            pass: config.smtpPass
        }
    });
}

function sendByMailtrapSandbox(config, payload) {
    return new Promise((resolve, reject) => {
        if (!config.token || !config.inboxId) {
            reject(
                new Error(
                    "Thieu MAILTRAP_INBOX_ID hoac tokenmailtrap trong .env de gui mail len Mailtrap Sandbox"
                )
            );
            return;
        }

        const data = JSON.stringify(payload);
        const request = https.request(
            {
                hostname: "sandbox.api.mailtrap.io",
                path: `/api/send/${config.inboxId}`,
                method: "POST",
                headers: {
                    "Api-Token": config.token,
                    "Content-Type": "application/json",
                    "Content-Length": Buffer.byteLength(data)
                }
            },
            (response) => {
                let body = "";

                response.on("data", (chunk) => {
                    body += chunk;
                });

                response.on("end", () => {
                    if (response.statusCode >= 200 && response.statusCode < 300) {
                        try {
                            resolve(body ? JSON.parse(body) : {});
                        } catch (error) {
                            resolve({ raw: body });
                        }
                        return;
                    }

                    reject(
                        new Error(
                            `Gui mail that bai (${response.statusCode}): ${body || "khong co noi dung phan hoi"}`
                        )
                    );
                });
            }
        );

        request.on("error", reject);
        request.write(data);
        request.end();
    });
}

async function sendBySmtp(config, payload) {
    const transporter = createSmtpTransport(config);
    if (!transporter) {
        throw new Error(
            "Chua cau hinh Mailtrap. Can tokenmailtrap + MAILTRAP_INBOX_ID hoac SMTP credentials trong .env"
        );
    }

    return transporter.sendMail({
        from: `${config.fromName} <${config.fromEmail}>`,
        to: payload.to.map((item) => item.email).join(","),
        subject: payload.subject,
        text: payload.text,
        html: payload.html
    });
}

async function deliverMail({ to, subject, text, html }) {
    const config = getMailtrapConfig();
    const payload = {
        from: {
            email: config.fromEmail,
            name: config.fromName
        },
        to: [{ email: to }],
        subject,
        text,
        html
    };

    if (config.token && config.inboxId) {
        return sendByMailtrapSandbox(config, payload);
    }

    return sendBySmtp(config, payload);
}

function validateMailConfig() {
    const config = getMailtrapConfig();

    if (config.token && config.inboxId) {
        return true;
    }

    if (config.smtpHost && config.smtpUser && config.smtpPass) {
        return true;
    }

    throw new Error(
        "Chua cau hinh Mailtrap. Them MAILTRAP_INBOX_ID vao .env de gui vao Mailtrap Sandbox, hoac cau hinh SMTP credentials."
    );
}

function buildImportedUserTemplate(username, password) {
    return {
        subject: "Tai khoan cua ban da duoc tao",
        text:
            `Xin chao ${username},\n` +
            `Tai khoan cua ban da duoc tao thanh cong.\n` +
            `Username: ${username}\n` +
            `Password tam thoi: ${password}\n` +
            "Vui long dang nhap va doi mat khau sau khi nhan duoc email nay.",
        html:
            `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937;max-width:560px">` +
            `<h2 style="margin-bottom:12px">Tai khoan moi</h2>` +
            `<p>Xin chao <strong>${username}</strong>,</p>` +
            `<p>He thong da tao tai khoan cho ban.</p>` +
            `<div style="background:#f3f4f6;padding:16px;border-radius:8px">` +
            `<p style="margin:0 0 8px"><strong>Username:</strong> ${username}</p>` +
            `<p style="margin:0"><strong>Password tam thoi:</strong> ${password}</p>` +
            `</div>` +
            `<p style="margin-top:16px">Vui long dang nhap va doi mat khau ngay sau lan dau su dung.</p>` +
            `</div>`
    };
}

module.exports = {
    validateMailConfig,
    getMailtrapConfig,
    sendMail: async function (to, url) {
        return deliverMail({
            to,
            subject: "reset password email",
            text: "click vao day de doi pass",
            html: `click vao <a href="${url}">day</a> de doi pass`
        });
    },
    sendImportedUserPasswordMail: async function (to, username, password) {
        const template = buildImportedUserTemplate(username, password);
        return deliverMail({
            to,
            subject: template.subject,
            text: template.text,
            html: template.html
        });
    }
};
