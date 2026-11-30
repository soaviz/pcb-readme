# Security

## What the project does with your files

pcb-readme is a static web page and a command-line tool. There is no server and no account.

- A board file you drop is read by your browser and never sent anywhere.
- A board opened from a GitHub URL is fetched by your browser directly from `raw.githubusercontent.com`. The licence lookup calls `api.github.com`. No other network request is made.
- Nothing is stored between visits. No cookies, no analytics.
- Text from a board file is inserted into the page as text or as escaped SVG, never as HTML.

## Supported versions

Only the latest release and the live site receive fixes.

## Report a vulnerability

Please do not open a public issue for a security problem. Use GitHub's private reporting: the **Security** tab of this repository, then **Report a vulnerability**. If that button is not available, open an issue that says only "security report" and a maintainer will arrange a private channel.

Useful reports include a board file or URL that triggers the problem and the browser version.
