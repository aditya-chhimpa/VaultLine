# Security

## Reporting a vulnerability
Please do not open a public issue. Email <your-email> with details and steps to reproduce.

## Data policy
- The extension requests no browser permissions and stores nothing.
- Mail bodies, subjects and personal identities are never stored or transmitted by Vaultline.
- The "Report spam" button only clicks Gmail's own Report spam button. What Gmail does with that report is governed by Google.
- When the planned backend exists, reports will contain only: sender domain, link domains, rule IDs, score, timestamp.
- Never commit real mail data (.mbox, .eml, .csv exports) to this repository.

## Known limitations
- Vaultline reads the visible From address in Gmail. It cannot see SPF, DKIM or DMARC results, so a spoofed
  address from your own domain or a trusted domain is treated as genuine. Gmail's own warnings still apply.
- The "Report spam" button finds Gmail's button by its English label. In other Gmail languages it may report
  that it could not find the button.
- Rules are tuned for fake internship, training and official-notice scams. They are not a general phishing detector.
