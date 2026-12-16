<p align="center"><img src="assets/logo.png" width="160" alt="Vaultline logo"></p>

# Vaultline

Scam and phishing mail detection for Gmail, with plain-language explanations. Works for any
inbox: personal, company or institute.

Fake internship, training and official-notice mails pass spam filters because they come from
real domains and link to ordinary Google Forms. Vaultline scores each opened mail in the browser
and explains why it looks risky.

## How it works
- **Extension** scores mails locally in the browser. No mail content leaves the device, and it asks for no browser permissions.
- **Report button** clicks Gmail's own "Report spam" button, so Gmail handles the report.
- **Rules and tenants** are YAML files. A new organisation changes config, not code. On a work or school
  Google account the extension detects the domain and treats it as "internal".

## Status
Early development.
- [x] Scoring engine and rules (`core/`, `rules/`)
- [x] Chrome extension for Gmail (`extension/`)
- [ ] Go backend
- [ ] Admin dashboard
- [ ] Docker packaging and handover docs

## Run the tests
    cd core
    npm install
    npm test

## Build and load the extension
    cd extension
    npm install
    npm run build

Then open `chrome://extensions`, enable Developer mode, choose "Load unpacked" and select `extension/dist`.

## Privacy
Mail bodies and personal data are never sent anywhere by Vaultline. See `SECURITY.md`.

## Built by
Aditya Chhimpa ([@n0b1suk3](https://github.com/n0b1suk3)).
