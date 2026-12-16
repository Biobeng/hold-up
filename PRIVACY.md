# Hold Up Privacy Policy

Last updated: December 16, 2026

Hold Up is an Atlassian Forge app built for Codegeist 2026. It tracks assumptions written in Confluence pages and flags Jira issues that conflict with them.

## What it reads
- The text of Confluence pages saved on the site where it is installed.
- The summary and description of Jira issues created or edited on that site.

## How it is processed
The text above is analysed with Forge's built-in LLM service to find assumptions and to judge whether an issue conflicts with them. Hold Up makes no calls to servers outside the Atlassian platform and has no external database.

## What it stores
- The extracted assumptions, their status and short explanations are saved as a content property on the Confluence page they came from.
- A short fingerprint of each Jira issue's text is kept in Forge storage so unchanged issues are not checked twice. The issue text itself is not stored.

## What it writes
Hold Up adds comments to Jira issues and adds a label to Confluence pages it tracks.

## Your control
Uninstalling the app stops all processing. Assumption data saved on Confluence pages stays on those pages until you remove it or delete the page. To ask me to help remove data, email gbengaabiola75@gmail.com.

## Contact
Biobeng, gbengaabiola75@gmail.com
