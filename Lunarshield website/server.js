require("dotenv").config();

const express = require("express");
const nodemailer = require("nodemailer");
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "lunarshield.sqlite");
const BACKUP_PATH = path.join(DATA_DIR, "submissions.jsonl");
const PUBLIC_DIR = path.join(__dirname, "public");

fs.mkdirSync(DATA_DIR, { recursive: true });

app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true }));

// Serve the LunarShield website from this same Node server.
// This means the frontend can simply POST to /api/quote.
app.use(express.static(PUBLIC_DIR));

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    service TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  )
`);

const insertSubmission = db.prepare(`
  INSERT INTO submissions (name, email, service, message, created_at)
  VALUES (?, ?, ?, ?, ?)
`);

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_APP_PASSWORD
  }
});

function clean(value, max = 5000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    service: "LunarShield backend"
  });
});

app.post("/api/quote", async (req, res) => {
  try {
    const name = clean(req.body.name, 120);
    const email = clean(req.body.email, 254).toLowerCase();
    const service = clean(req.body.service, 120);
    const message = clean(req.body.message, 5000);

    if (!name || !email || !service || !message) {
      return res.status(400).json({
        success: false,
        message: "Please complete all required fields."
      });
    }

    if (!validEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address."
      });
    }

    const createdAt = new Date().toISOString();

    // Save to SQLite first so the request is retained even if email fails.
    const result = insertSubmission.run(
      name,
      email,
      service,
      message,
      createdAt
    );

    const submissionId = Number(result.lastInsertRowid);

    // Local backup file: one JSON object per line.
    const record = {
      id: submissionId,
      name,
      email,
      service,
      message,
      created_at: createdAt
    };

    fs.appendFileSync(
      BACKUP_PATH,
      JSON.stringify(record) + "\n",
      "utf8"
    );

    // Send notification to LunarShield.
    await transporter.sendMail({
      from: process.env.EMAIL_USER,
      to: "lunarshieldcybersec@gmail.com",
      replyTo: email,
      subject: `LunarShield Request #${submissionId} — ${service}`,
      text: [
        "New LunarShield service request",
        "",
        `Submission ID: ${submissionId}`,
        `Name: ${name}`,
        `Customer Email: ${email}`,
        `Service: ${service}`,
        `Submitted: ${createdAt}`,
        "",
        "Message:",
        message
      ].join("\n"),
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.5">
          <h2>New LunarShield Service Request</h2>
          <p><strong>Submission ID:</strong> ${submissionId}</p>
          <p><strong>Name:</strong> ${escapeHtml(name)}</p>
          <p><strong>Customer Email:</strong> ${escapeHtml(email)}</p>
          <p><strong>Service:</strong> ${escapeHtml(service)}</p>
          <p><strong>Submitted:</strong> ${escapeHtml(createdAt)}</p>
          <h3>Message</h3>
          <p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>
        </div>
      `
    });

    res.status(201).json({
      success: true,
      id: submissionId,
      message: "Your request has been sent successfully."
    });
  } catch (error) {
    console.error("Submission error:", error);

    // The SQL/local saves happen before email, so the customer's request
    // is not silently lost if Gmail has a temporary issue.
    res.status(500).json({
      success: false,
      message: "Your request was saved, but the email notification could not be sent. Please contact LunarShield directly."
    });
  }
});

// SPA-style fallback for the single-page site.
app.get("/", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.listen(PORT, HOST, () => {
  console.log("====================================");
  console.log(" LunarShield website is running");
  console.log("====================================");
  console.log(`Local:   http://localhost:${PORT}`);
  console.log(`Network: http://<LAPTOP-IP>:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
  console.log(`Backup:   ${BACKUP_PATH}`);
  console.log("====================================");
});
